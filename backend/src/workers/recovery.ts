import {cleanGuests} from '../services/guest';
import prisma from '../config/prisma';
import { emailQueue } from './emailQueue';

type Entry = { id: string; scheduledAt: Date };

export async function enqueue(entries: Entry[], recovery = false) {
  if (!entries.length) return;
  await emailQueue.addBulk(entries.map(({id, scheduledAt}) => ({
    name: 'send-email',
    data: { emailJobId: id },
    opts: {
      jobId: recovery ? 'recover-' + id + '-' + scheduledAt.getTime() : id,
      delay: Math.max(0, scheduledAt.getTime() - Date.now()),
      removeOnComplete: true,
      removeOnFail: true,
    },
  })));
}

// PostgreSQL is authoritative. Only revisit overdue jobs to avoid filling Redis
// with distant deliveries or repeatedly touching healthy delayed jobs.
export async function reconcile(userId?: string) {
  await prisma.emailJob.updateMany({
    where: { userId, status: 'PROCESSING', updatedAt: { lt: new Date(Date.now() - 15 * 60_000) } },
    data: { status: 'UNKNOWN' },
  });
  const due = await prisma.emailJob.findMany({
    where: { userId, status: 'SCHEDULED', scheduledAt: { lte: new Date(Date.now() - 5000) } },
    orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
    select: { id: true, scheduledAt: true },
    take: 500,
  });
  await enqueue(due, true);
}

export function startRecovery() {
  async function tick() {
    try { await reconcile(); }
    catch { console.error('Delivery recovery unavailable. Retrying in 15 seconds.'); }
    finally { setTimeout(tick, 15000).unref(); }
  }
  void tick();
  const cleanup=()=>cleanGuests().catch(()=>console.error('Guest cleanup will retry'));
  void cleanup();
  setInterval(cleanup,60000).unref();
}
