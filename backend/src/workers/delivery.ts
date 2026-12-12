import prisma from '../config/prisma';
import { sendEmail } from '../services/mailer';
import { esClient } from '../config/elasticsearch';

type Reserve = (userId: string, limit: number) => Promise<Date | null>;

export async function deliver(id: string, reserve: Reserve) {
  const job = await prisma.emailJob.findUnique({ where: { id } });
  if (!job || job.status !== 'SCHEDULED' || job.scheduledAt.getTime() > Date.now()) return;

  const { userId, subject, body, recipient, scheduledAt, hourlyLimit } = job;
  const eligible = { id, status: 'SCHEDULED' as const, scheduledAt };
  const nextHour = await reserve(userId, hourlyLimit);
  if (nextHour) {
    await prisma.emailJob.updateMany({ where: eligible, data: { scheduledAt: nextHour } });
    return;
  }

  // A recovered, retried or stale queue job must win this compare-and-set before SMTP.
  const claim = await prisma.emailJob.updateMany({
    where: eligible, data: { status: 'PROCESSING', attempts: { increment: 1 } },
  });
  if (!claim.count) return;
  const attempt = job.attempts + 1;
  const active = { id, attempts: attempt, status: 'PROCESSING' as const };
  try {
    await sendEmail(recipient, subject, body, id);
  } catch (error) {
    const code = Number((error as {responseCode?: number})?.responseCode);
    // SMTP 4xx explicitly rejected this attempt. A timeout after DATA can mean
    // the server already accepted the message, so never replay an ambiguous send.
    const retry = code >= 400 && code < 500 && attempt < 3;
    await prisma.emailJob.updateMany({
      where: active,
      data: retry
        ? { status: 'SCHEDULED', scheduledAt: new Date(Date.now() + 30000 * 2 ** (attempt - 1)) }
        : { status: code >= 400 && code < 600 ? 'FAILED' : 'UNKNOWN' },
    });
    console.warn('SMTP attempt ended', { id, attempt, code: code || 'unknown', retry });
    return;
  }

  // A database failure here leaves PROCESSING for reconciliation, never a second send.
  const sentAt = new Date();
  const saved = await prisma.emailJob.updateMany({
    where: { ...active, status: { in: ['PROCESSING', 'UNKNOWN'] } },
    data: { status: 'SENT', sentAt },
  });
  if (!saved.count) return;
  try {
    await esClient.index({
      index: 'emails', id,
      document: { emailJobId: id, userId, recipient, subject, body, status: 'SENT', sentAt },
    });
  } catch { console.warn('Sent message indexing failed', { id }); }
}
