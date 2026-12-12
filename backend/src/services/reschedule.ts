import prisma from '../config/prisma';
import { enqueue } from '../workers/recovery';

export function futureTime(input: unknown) {
  if (typeof input !== 'string') return null;
  const date = new Date(input);
  return date.getTime() > Date.now() && date.getUTCFullYear() <= 9999 ? date : null;
}

export async function reschedule(userId: string, start: Date, target: {campaignId: string} | {id: string}) {
  const rows = 'id' in target
    ? await prisma.$queryRaw<{id: string; scheduledAt: Date}[]>`
      UPDATE "EmailJob" SET "scheduledAt" = ${start}::timestamptz AT TIME ZONE 'UTC',
        "updatedAt" = NOW() AT TIME ZONE 'UTC'
      WHERE "userId" = ${userId} AND id = ${target.id} AND status IN ('SCHEDULED', 'PAUSED')
      RETURNING id, "scheduledAt"`
    : await prisma.$queryRaw<{id: string; scheduledAt: Date}[]>`
      WITH pending AS (
        SELECT id, "scheduledAt" FROM "EmailJob"
        WHERE "userId" = ${userId} AND "campaignId" = ${target.campaignId}
          AND status IN ('SCHEDULED','PAUSED') ORDER BY id FOR UPDATE
      )
      UPDATE "EmailJob" AS job SET "updatedAt" = NOW() AT TIME ZONE 'UTC',
        "scheduledAt" = (${start}::timestamptz AT TIME ZONE 'UTC') +
          (pending."scheduledAt" - (SELECT MIN("scheduledAt") FROM pending))
      FROM pending WHERE job.id = pending.id
      RETURNING job.id, job."scheduledAt"`;
  void enqueue(rows, true).catch(() => console.warn('Reschedule awaiting recovery'));
  return rows.length;
}
