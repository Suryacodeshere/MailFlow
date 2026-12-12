import { makeRenderer, MergeError } from '../services/personalize';
import { createHash, randomUUID } from 'node:crypto';
import { Request, Response } from 'express';
import prisma from '../config/prisma';
import { enqueue } from '../workers/recovery';

export const previewEmail = (req: Request, res: Response) => {
  const { subject, body, recipient, variables } = req.body;
  if (typeof recipient !== 'string' || typeof subject !== 'string' || typeof body !== 'string') {
    res.sendStatus(400);
    return;
  }
  try {
    res.json(makeRenderer(subject, body, variables)(recipient));
  } catch (error) {
    if (!(error instanceof MergeError)) throw error;
    res.status(400).json({ error: error.message });
  }
};

export const scheduleEmails = async (req: Request, res: Response): Promise<void> => {
  try {
    const { subject, body, recipients, scheduledAt, delayBetween = 0, hourlyLimit = 0 } = req.body;
    const userId = res.locals.userId;
    const { requestId = randomUUID(), campaignName = '' } = req.body;
    if (typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(requestId) ||
        typeof campaignName !== 'string' || campaignName.length > 100) {
      res.status(400).json({ error: 'Invalid campaign name or request ID.' });
      return;
    }
    const startTime = scheduledAt === undefined ? Date.now() : Date.parse(scheduledAt);
    if (typeof subject !== 'string' || !subject.trim() || subject.length > 500 ||
        typeof body !== 'string' || !body.trim() || !Array.isArray(recipients) ||
        !recipients.length || recipients.length > 1000 ||
        recipients.some(email => typeof email !== 'string' || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) ||
        !Number.isFinite(startTime) ||
        !Number.isInteger(delayBetween) || delayBetween < 0 || delayBetween > 86400 ||
        !Number.isInteger(hourlyLimit) || hourlyLimit < 0 || hourlyLimit > 100000) {
      res.status(400).json({ error: 'Check recipients (1–1000), subject, message, limits and future delivery time.' });
      return;
    }

    const addresses = [...new Set<string>(recipients)];
    const render = makeRenderer(subject, body, req.body.variables);
    let bytes = 0;
    const messages = addresses.map(recipient => {
      const message = render(recipient);
      bytes += Buffer.byteLength(message.body);
      if (bytes > 32 * 1024 * 1024) throw new MergeError('Batch exceeds 32 MB. Reduce image size or split the recipient list.');
      return message;
    });
    const fingerprint = createHash('sha256').update(JSON.stringify([
      subject, body, addresses, scheduledAt, delayBetween, hourlyLimit, campaignName, ...(req.body.variables ? [req.body.variables] : []),
    ])).digest('hex');
    const where = { userId_requestId: { userId, requestId } };
    function replay(existing: { id: string; fingerprint: string }) {
      if (existing.fingerprint !== fingerprint) {
        res.status(409).json({ error: 'This request ID is already associated with a different message.' });
      } else {
        res.json({ success: true, campaignId: existing.id, replayed: true });
      }
    }
    const existing = await prisma.campaign.findUnique({ where });
    if (existing) return replay(existing);
    if (scheduledAt !== undefined && startTime <= Date.now()) {
      res.status(400).json({ error: 'Choose a future delivery time.' });
      return;
    }

    const campaignId = randomUUID();
    const records = addresses.map((recipient, index) => {
      const id = randomUUID();
      return {
        id, campaignId, bullmqJobId: id, userId, ...messages[index], recipient, delayBetween, hourlyLimit,
        scheduledAt: new Date(startTime + index * delayBetween * 1000),
      };
    });
    try {
      await prisma.$transaction([
        prisma.campaign.create({ data: {
          id: campaignId, name: campaignName.trim() || subject, fingerprint, requestId, userId,
        }}),
        prisma.emailJob.createMany({ data: records }),
      ]);
    } catch (error) {
      if ((error as {code?: string}).code !== 'P2002') throw error;
      const winner = await prisma.campaign.findUnique({ where });
      if (!winner) throw error;
      return replay(winner);
    }
    // A committed batch is accepted even if Redis is temporarily unavailable.
    void enqueue(records).catch(() => console.warn('Awaiting queue recovery', { campaignId }));
    res.json({ success: true, campaignId, message: `Scheduled ${addresses.length} emails` });
  } catch (error) {
    if (error instanceof MergeError) {
      res.status(400).json({error: error.message});
      return;
    }
    throw error;
  }
};
