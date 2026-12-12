import type { ErrorRequestHandler, RequestHandler } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import prisma from './config/prisma';
import connection from './config/redis';

export function log(event: string, fields: Record<string,unknown> = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...fields }));
}

export const trace: RequestHandler = (req,res,next) => {
  const start = Date.now();
  const id = randomUUID();
  res.locals.requestId = id;
  res.set({'X-Request-ID':id, 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'});
  res.on('finish', () => {
    if (req.path !== '/health' || res.statusCode >= 400) {
      log('http', {id, method:req.method, route:req.route?.path || 'other', status:res.statusCode, ms:Date.now()-start});
    }
  });
  next();
};

export const errors: ErrorRequestHandler = (err,_req,res,next) => {
  if (res.headersSent) return next(err);
  const code = err?.code === 'P2025' ? 404 : [400,413,415].includes(err?.status) ? err.status : 500;
  const message = code === 404 ? 'Record unavailable.' : code === 413 ? 'Request exceeds 4 MB.' :
    code === 500 ? 'Internal server error.' : 'Invalid request.';
  log('request_error',{id:res.locals.requestId, status:code, type:err?.name});
  res.status(code).json({error:message, requestId:res.locals.requestId});
};

const fallback = new Map<string,number>();
let lastMinute = 0;
function localCount(key:string,minute:number,weight:number) {
  if (minute !== lastMinute) { fallback.clear(); lastMinute=minute; }
  if (fallback.size >= 10000 && !fallback.has(key)) return Infinity;
  const value = (fallback.get(key) || 0) + weight;
  fallback.set(key,value);
  return value;
}

export const limit: RequestHandler = async (req,res,next) => {
  const minute = Math.floor(Date.now()/60000);
  const sender = String(res.locals.account.googleId);
  const scope = req.method === 'GET' ? 'read' : req.path === '/schedule' ? 'schedule' : 'write';
  const hash = createHash('sha256').update(sender).digest('hex');
  const counters: [string,number,number][] = [[scope,1,scope === 'read' ? 120 : scope === 'schedule' ? 10 : 40]];
  if (scope === 'schedule' && Array.isArray(req.body?.recipients)) {
    counters.push(['recipients',req.body.recipients.length,1000]);
  }
  for (const [bucket,weight,max] of counters) {
    const key = 'mailflow:api:' + hash + ':' + bucket + ':' + minute;
    // Keep a local floor during outages so the database outbox remains usable.
    let count = localCount(key,minute,weight);
    if (connection.status === 'ready' && count <= max) {
      try {
        count = Number(await connection.eval(
          "local n=redis.call('incrby',KEYS[1],ARGV[1]); redis.call('expire',KEYS[1],120); return n",
          1,key,weight));
      } catch { log('rate_limit_fallback'); }
    }
    if (count > max) {
      const seconds = 60 - Math.floor(Date.now()/1000)%60;
      res.set('Retry-After',String(seconds)).status(429).json({error:'Rate limit reached. Retry in ' + seconds + ' seconds.'});
      return;
    }
  }
  next();
};

async function probe(check:()=>Promise<unknown>) {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([check(),new Promise((_,reject)=>{ timer=setTimeout(reject,3000); })]);
    return true;
  } catch { return false; }
  finally { clearTimeout(timer); }
}

let pending: ReturnType<typeof checkDependencies> | undefined;
let expires = 0;
async function checkDependencies() {
  const [database,redis] = await Promise.all([
    probe(()=>prisma.$queryRaw`SELECT "sentAt","campaignId",attempts FROM "EmailJob" LIMIT 0`),
    connection.status === 'ready' && probe(()=>connection.ping()),
  ]);
  return {database,redis};
}
export function readiness() {
  if (!pending || Date.now() >= expires) {
    expires = Date.now()+5000;
    pending = checkDependencies();
  }
  return pending;
}

export function monitor() {
  let previous = '';
  const check = async () => {
    const state = await readiness();
    const current = JSON.stringify(state);
    if (current !== previous) log('dependencies',state);
    previous = current;
  };
  void check();
  setInterval(check,60000).unref();
}
