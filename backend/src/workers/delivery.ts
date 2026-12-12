import {guestPrefix, guestLifetime, receiptKey, guestAddress} from '../services/guest';
import prisma from '../config/prisma';
import { sendEmail } from '../services/mailer';
import { esClient } from '../config/elasticsearch';

type Reserve = (userId: string, limit: number) => Promise<Date | null>;

export async function deliver(id: string, reserve: Reserve) {
  const job = await prisma.emailJob.findUnique({ where: { id } });
  if (!job || job.status !== 'SCHEDULED' || job.scheduledAt.getTime() > Date.now()) return;

  const { userId, subject, body, recipient, scheduledAt, hourlyLimit } = job;
  const guest=userId.startsWith(guestPrefix);
  let expiresAt=0;
  if(guest){
    const user=await prisma.user.findUnique({where:{id:userId},select:{createdAt:true}});
    if(!user || recipient!==guestAddress)return;
    expiresAt=+user.createdAt+guestLifetime;
    if(Date.now()>=expiresAt)return;
  }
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
    const html=guest?'<p>'+body.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/\r?\n/g,'<br>')+'</p>':body;
    const receipt=await sendEmail(recipient,subject,html,id,guest);
    if(guest && receipt && 'preview' in receipt && typeof receipt.preview==='string'
        && receipt.preview.startsWith('https://ethereal.email/message/')){
      try {
        const {default:redis}=await import('../config/redis');
        if(redis.status==='ready' && expiresAt>Date.now()) await redis.set(receiptKey(id),receipt.preview,'PXAT',expiresAt);
      } catch { console.warn('Guest preview link unavailable'); }
    }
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
  if (!saved.count || guest) return;
  try {
    await esClient.index({
      index: 'emails', id,
      document: { emailJobId: id, userId, recipient, subject, body, status: 'SENT', sentAt },
    });
  } catch { console.warn('Sent message indexing failed', { id }); }
}
