import { futureTime, reschedule } from '../services/reschedule';
import { Request, Response } from 'express';
import { esClient } from '../config/elasticsearch';
import prisma from '../config/prisma';

import type { JobStatus, Prisma } from '@prisma/client';

function mailbox(status: unknown): JobStatus[] | undefined {
  if (status === 'SCHEDULED') return ['SCHEDULED'];
  if (status === 'SENT') return ['SENT', 'FAILED'];
}

export const getEmails = async (req: Request, res: Response): Promise<void> => {
  const archived = req.query.status === 'ARCHIVE';
  const statuses = archived ? undefined : mailbox(req.query.status);
  const page = Number(req.query.page || 1);
  const query = req.query.query || '';
  if ((!archived && !statuses) || !Number.isSafeInteger(page) || page < 1 || page > 1000000 ||
      typeof query !== 'string' || query.length > 200) {
    res.status(400).json({ error: 'Invalid mailbox filters' });
    return;
  }
  // The search index only contains sent messages. Read all folders from the source of truth.
  const contains = query.replace(/[\\%_]/g, '\\$&');
  const where: Prisma.EmailJobWhereInput = {
    userId: res.locals.userId,
    archived,
    ...(statuses && {status: { in: statuses }}),
    ...(query && { OR: [
      { subject: { contains, mode: 'insensitive' } },
      { recipient: { contains, mode: 'insensitive' } },
      { body: { contains, mode: 'insensitive' } },
    ] }),
  };
  const pageSize = 30;
  const [total, items] = await prisma.$transaction([
    prisma.emailJob.count({ where }),
    prisma.emailJob.findMany({
      where, skip: (page - 1) * pageSize, take: pageSize,
      orderBy: [{ scheduledAt: req.query.sort === 'asc' ? 'asc' : 'desc' }, { id: 'asc' }],
      select: { id: true, subject: true, recipient: true, status: true, scheduledAt: true, starred: true },
    }),
  ]);
  res.json({ total, items, pageSize });
};

export const getEmailById = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  if (!id) {
    res.status(400).json({ error: 'Email ID is required' });
    return;
  }

  const email = await prisma.emailJob.findUnique({
    where: { id: id as string, userId: res.locals.userId }
  });

  if (!email) {
    res.status(404).json({ error: 'Email not found' });
    return;
  }

  res.json(email);
};

export const deleteEmail = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  if (!id) {
    res.status(400).json({ error: 'Email ID is required' });
    return;
  }

  const deleted = await prisma.emailJob.deleteMany({
    where: { id: id as string, userId: res.locals.userId, status: { not: 'PROCESSING' } }
  });
  if (!deleted.count) {
    res.status(409).json({error: 'Email already processing or unavailable.'});
    return;
  }

  try {
    await esClient.delete({
      index: 'emails',
      id: id as string
    });
  } catch (esError) {
    // Ignore ES delete errors if it wasn't indexed
  }

  res.json({ success: true });
};

export const updateEmail = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  if (req.body.action === 'reschedule') {
    const when = futureTime(req.body.scheduledAt);
    if (!when) return void res.status(400).json({ error: 'Choose a future date and time.' });
    const count = await reschedule(res.locals.userId, when, { id: String(id) });
    if (!count) return void res.status(409).json({ error: 'No pending messages remain.' });
    res.json({ count });
    return;
  }
  const { starred, archived } = req.body;
  if ([starred, archived].some(value => value !== undefined && typeof value !== 'boolean')) {
    res.sendStatus(400);
    return;
  }

  if (!id) {
    res.status(400).json({ error: 'Email ID is required' });
    return;
  }

  const email = await prisma.emailJob.update({
    where: { id: id as string, userId: res.locals.userId },
    data: {
      ...(starred !== undefined && { starred }),
      ...(archived !== undefined && { archived })
    }
  });

  res.json(email);
};

export const deleteAllEmails = async (req: Request, res: Response): Promise<void> => {
  const statuses = mailbox(req.query.status);
  if (!statuses) {
    res.status(400).json({ error: 'Invalid mailbox' });
    return;
  }
  const jobsToDelete = await prisma.emailJob.findMany({
    where: { userId: res.locals.userId, archived:false, status: { in: statuses } },
    select: { id: true }
  });

  if (jobsToDelete.length > 0) {
    await prisma.emailJob.deleteMany({
      where: { userId: res.locals.userId, archived:false, status: { in: statuses } }
    });

    try {
      const operations = jobsToDelete.flatMap(job => [
        { delete: { _index: 'emails', _id: job.id } }
      ]);
      await esClient.bulk({ refresh: true, operations });
    } catch (e) {
      console.warn('Bulk index cleanup pending');
    }
  }

  res.json({ success: true, deletedCount: jobsToDelete.length });
};

export async function bulkEmails(req: Request, res: Response) {
  const {ids, action, folder} = req.body;
  const statuses = mailbox(folder);
  if ((!statuses && folder !== 'ARCHIVE') || !Array.isArray(ids) || !ids.length || ids.length > 30 ||
      ids.some(id=>typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) ||
      !['archive','restore','star','unstar','delete'].includes(action)) {
    res.status(400).json({error:'Invalid selection.'});
    return;
  }
  const where = {userId:res.locals.userId, id:{in:ids}, archived:folder === 'ARCHIVE',
    ...(statuses && {status:{in:statuses}})};
  if (action === 'delete') {
    const eligible = {...where,NOT:{status:'PROCESSING' as const}};
    const owned = await prisma.emailJob.findMany({where:eligible,select:{id:true}});
    const result = await prisma.emailJob.deleteMany({where:{...eligible,id:{in:owned.map(row=>row.id)}}});
    if (result.count) {
      void esClient.bulk({operations:owned.map(({id})=>({delete:{_index:'emails',_id:id}}))})
        .catch(()=>console.warn('Search cleanup failed'));
    }
    res.json(result);
    return;
  }
  const data = action === 'archive' || action === 'restore'
    ? {archived:action === 'archive'} : {starred:action === 'star'};
  res.json(await prisma.emailJob.updateMany({where,data}));
}

export async function analytics(req: Request, res: Response) {
  const days = Number(req.query.days);
  if (![7,14,30].includes(days)) return void res.sendStatus(400);
  const end = new Date();
  end.setUTCHours(24,0,0,0);
  const start = new Date(+end - days*86400000);
  const userId = res.locals.userId;
  const [stats, trend, upcoming] = await Promise.all([
    prisma.emailJob.groupBy({by:['status'],where:{userId},_count:true}),
    prisma.$queryRaw<{day:string;status:JobStatus;count:number}[]>`
      SELECT to_char("scheduledAt",'YYYY-MM-DD') AS day, status, count(*)::int AS count
      FROM "EmailJob" WHERE "userId"=${userId} AND "scheduledAt">=${start} AND "scheduledAt"<${end}
      GROUP BY day,status ORDER BY day`,
    prisma.emailJob.findMany({where:{userId,status:'SCHEDULED'},orderBy:{scheduledAt:'asc'},take:5,
      select:{id:true,subject:true,recipient:true,scheduledAt:true}}),
  ]);
  res.json({totals:Object.fromEntries(stats.map(row=>[row.status,row._count])), upcoming,
    days:Array.from({length:days},(_,i)=>{
      const day = new Date(+start+i*86400000).toISOString().slice(0,10);
      const counts = Object.fromEntries(trend.filter(r=>r.day===day).map(r=>[r.status,r.count]));
      return {day,counts};
    })});
}
