import type {RequestHandler} from 'express';
import {randomUUID, createHash} from 'node:crypto';
import prisma from '../config/prisma';
import connection from '../config/redis';
import {guestAddress,guestLifetime,guestLimit,guestPrefix,receiptKey} from '../services/guest';
import {enqueue} from '../workers/recovery';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const empty = {error:'Start a new guest session.'};

// Throttle across cookie resets as well as individual sessions. Only hashed
// network identifiers from the trusted Next.js proxy are used here.
async function withinBudget(bucket:string) {
  if (connection.status !== 'ready') return false;
  const hour = Math.floor(Date.now()/3600000);
  return Number(await connection.eval(`
    if tonumber(redis.call('GET',KEYS[1]) or '0') >= 15 or
       tonumber(redis.call('GET',KEYS[2]) or '0') >= 120 then return 0 end
    for i=1,2 do
      redis.call('INCR', KEYS[i])
      redis.call('EXPIRE', KEYS[i], 7200)
    end
    return 1
  `,2,'mailflow:demo:'+hour+':'+bucket,'mailflow:demo:'+hour))===1;
}

export const guest:RequestHandler = async (req,res) => {
  const {guestId, issuedAt, bucket} = res.locals.account;
  if (!uuid.test(guestId) || !Number.isSafeInteger(issuedAt) || issuedAt>Date.now()+5000 ||
      !/^[a-f0-9]{64}$/.test(bucket) || issuedAt+guestLifetime<=Date.now()) {
    return void res.status(401).json(empty);
  }
  if (process.env.ETHEREAL_DEMO!=='true') {
    return void res.status(503).json({error:'The test inbox is unavailable.'});
  }
  const userId=guestPrefix+guestId;
  if (req.method==='POST') {
    const {subject,body,delay,requestId}=req.body ?? {};
    if (typeof subject!=='string'||!subject.trim()||subject.length>100||/[\r\n\0]/.test(subject)||
        typeof body!=='string'||!body.trim()||body.length>800||body.includes('\0')||
        ![30,60].includes(delay)||typeof requestId!=='string'||!uuid.test(requestId)) {
      return void res.status(400).json({error:'Check the subject, message and delivery time.'});
    }
    if (issuedAt+guestLifetime-Date.now() < delay*1000+60000) {
      return void res.status(409).json({error:'This session is ending soon. Wait until it expires to schedule again.'});
    }
    const fingerprint=createHash('sha256').update(JSON.stringify([subject,body,delay])).digest('hex');
    // Serialize quota checks for parallel requests from a single guest. A
    // replay of an accepted request never consumes another email or slot.
    const result=await prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${userId}))`;
      const prior=await tx.campaign.findUnique({where:{userId_requestId:{userId,requestId}}});
      if(prior) return prior.fingerprint===fingerprint?'replay':'conflict';
      if(await tx.emailJob.count({where:{userId}})>=guestLimit) return 'full';
      if(!await withinBudget(bucket)) return 'busy';
      await tx.user.upsert({where:{id:userId},update:{},create:{
        id:userId,name:'MailFlow guest',email:guestId+'@guest.invalid',googleId:userId,createdAt:new Date(issuedAt),
      }});
      const campaign=await tx.campaign.create({data:{userId,requestId,fingerprint,name:subject}});
      const id=randomUUID();
      return tx.emailJob.create({data:{
        userId,id,bullmqJobId:id,campaignId:campaign.id,recipient:guestAddress,subject,body,
        scheduledAt:new Date(Date.now()+delay*1000),
      },select:{id:true,scheduledAt:true}});
    });
    if(result==='full')return void res.status(429).json({error:'This session has used all five emails.'});
    if(result==='busy')return void res.status(429).json({error:'The shared demo is busy. Try again later.'});
    if(result==='conflict')return void res.status(409).json({error:'This test was already scheduled with different content.'});
    if(result!=='replay')void enqueue([result]).catch(()=>console.warn('Guest delivery awaiting recovery'));
  }
  if(issuedAt+guestLifetime<=Date.now())return void res.status(401).json(empty);
  const messages=await prisma.emailJob.findMany({
    where:{userId},orderBy:{createdAt:'desc'},take:guestLimit,
    select:{id:true,subject:true,body:true,scheduledAt:true,status:true,sentAt:true},
  });
  const items=await Promise.all(messages.map(async m=>{
    if(m.status!=='SENT'||connection.status!=='ready')return m;
    const preview=await connection.get(receiptKey(m.id)).catch(()=>null);
    return {...m,preview};
  }));
  res.json({items,limit:guestLimit,expiresAt:issuedAt+guestLifetime,serverTime:Date.now()});
};
