import { Worker, Job } from 'bullmq';
import connection from '../config/redis';
import prisma from '../config/prisma';
import { deliver } from './delivery';
import { EMAIL_QUEUE_NAME } from './emailQueue';


export const startWorker = () => {
  const concurrency = Number(process.env.WORKER_CONCURRENCY) || 5;

  const worker = new Worker(EMAIL_QUEUE_NAME, async (job: Job) => {
    await deliver(job.data.emailJobId, reserve);
  }, { connection, concurrency });

  worker.on('error', error => console.error('Delivery worker unavailable', error.message));
  worker.on('failed', (job, err) => {
    if (err) {
      console.error(`Job ${job?.id} failed:`, err.message);
    }
  });

  return worker;
};

async function reserve(userId: string, hourlyLimit: number) {
  const hour = Math.floor(Date.now() / 3600000);
  const ceiling = Number(process.env.MAX_EMAILS_PER_HOUR_PER_SENDER) || 200;
  const limit = hourlyLimit > 0 ? Math.min(hourlyLimit, ceiling) : ceiling;
  const allowed = await connection.eval(`
    local used = tonumber(redis.call('GET', KEYS[1]) or '0')
    if used >= tonumber(ARGV[1]) then return 0 end
    redis.call('INCR', KEYS[1])
    redis.call('EXPIRE', KEYS[1], 7200)
    return 1
  `, 1, 'rate_limit:' + userId + ':' + hour, limit);
  if (allowed) return null;
  void sendSlackNotification(userId);
  return new Date((hour + 1) * 3600000);
}

async function sendSlackNotification(userId: string) {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.slackWebhook) return;
    
    // Only send notification once per hour per user
    const currentHour = Math.floor(Date.now() / (1000 * 60 * 60));
    const notifKey = `slack_notif:${userId}:${currentHour}`;
    const alreadySent = await connection.set(notifKey, '1', 'EX', 60 * 60, 'NX');
    
    if (alreadySent) {
      // Fire HTTP request to Slack webhook
      await fetch(user.slackWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: `🚨 Hourly email rate limit exceeded for your account. Future emails have been delayed to the next available hour.` })
      });
    }
  } catch (error) {
    console.error('Slack notification failed');
  }
}
