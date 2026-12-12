import { futureTime, reschedule } from '../services/reschedule';
import { RequestHandler } from 'express';
import { JobStatus } from '@prisma/client';
import prisma from '../config/prisma';
import { enqueue } from '../workers/recovery';

const size = 20;
function parsePage(value: unknown) {
  const n = Number(value ?? 1);
  return Number.isSafeInteger(n) && n >= 1 && n <= 1000000 ? n : 0;
}

export const campaigns: RequestHandler = async (req, res) => {
  const userId = res.locals.userId;
  const page = parsePage(req.query.page);
  if (!page) return void res.sendStatus(400);
  const where = { userId, jobs: { some: { userId } } };
  const [stats, total, rows] = await Promise.all([
    prisma.emailJob.groupBy({ by: ['status'], where: { userId }, _count: true }),
    prisma.campaign.count({ where }),
    prisma.campaign.findMany({
      where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * size, take: size,
      select: { id: true, name: true, createdAt: true },
    }),
  ]);
  const counts = await prisma.emailJob.groupBy({
    by: ['campaignId','status'], _count: true,
    where: { userId, campaignId: { in: rows.map(row => row.id) } },
  });
  res.json({
    total, pageSize: size,
    stats: Object.fromEntries(stats.map(group => [group.status, group._count])),
    items: rows.map(row => ({
      ...row, counts: Object.fromEntries(counts.filter(group => group.campaignId === row.id)
        .map(group => [group.status, group._count])),
    })),
  });
};

export const recipients: RequestHandler = async (req, res) => {
  const userId = res.locals.userId;
  const campaignId = String(req.params.id);
  const page = parsePage(req.query.page);
  const status = req.query.status as JobStatus | undefined;
  if (!page || (status && !Object.values(JobStatus).includes(status))) return void res.sendStatus(400);
  const where = { userId, campaignId, status };
  const [total, items] = await prisma.$transaction([
    prisma.emailJob.count({ where }),
    prisma.emailJob.findMany({
      where, orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * size, take: size,
      select: { id: true, recipient: true, status: true, scheduledAt: true, sentAt: true, attempts: true },
    }),
  ]);
  res.json({ items, total, pageSize: size });
};

export const changeCampaign: RequestHandler = async (req, res) => {
  const userId = res.locals.userId;
  const campaignId = String(req.params.id);
  const { action } = req.body;
  if (req.body.action === 'reschedule') {
    const when = futureTime(req.body.scheduledAt);
    if (!when) return void res.status(400).json({ error: 'Choose a future date and time.' });
    const count = await reschedule(res.locals.userId, when, { campaignId });
    if (!count) return void res.status(409).json({ error: 'No pending messages remain.' });
    res.json({ count });
    return;
  }
  if (!['pause','resume','cancel'].includes(action)) return void res.sendStatus(400);
  const scope = { userId, campaignId };
  if (action === 'resume') {
    // Shift the whole paused timeline together so overdue recipients keep their spacing.
    const rows = await prisma.$queryRaw<{id: string; scheduledAt: Date}[]>`
      UPDATE "EmailJob" SET status = 'SCHEDULED', "updatedAt" = NOW() AT TIME ZONE 'UTC',
        "scheduledAt" = "scheduledAt" + GREATEST(interval '0', (NOW() AT TIME ZONE 'UTC') -
          (SELECT MIN("scheduledAt") FROM "EmailJob"
           WHERE "userId" = ${userId} AND "campaignId" = ${campaignId} AND status = 'PAUSED'))
      WHERE "userId" = ${userId} AND "campaignId" = ${campaignId} AND status = 'PAUSED'
      RETURNING id, "scheduledAt"`;
    void enqueue(rows, true).catch(() => console.warn('Resume awaiting recovery', { campaignId }));
    res.json({ count: rows.length });
    return;
  }
  const result = await prisma.emailJob.updateMany({
    where: { ...scope, status: action === 'pause' ? 'SCHEDULED' : { in: ['PAUSED','SCHEDULED'] } },
    data: { status: action === 'pause' ? 'PAUSED' : 'CANCELLED' },
  });
  res.json(result);
};
