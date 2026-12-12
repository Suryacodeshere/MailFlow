import prisma from '../config/prisma';

export const guestLifetime = 30 * 60_000;
export const guestPrefix = 'guest:';
export const guestLimit = 5;
export const guestAddress = 'inbox@example.invalid';
export const receiptKey = (id:string) => 'mailflow:capture:' + id;

// Guest primary keys have a reserved prefix that normal UUIDs can never match.
// Expiry is measured from cookie creation, including the time before the first send.
export async function cleanGuests(now = new Date()) {
  const expired = await prisma.user.findMany({
    where: { id: {startsWith:guestPrefix}, createdAt: {lte:new Date(+now-guestLifetime)} },
    select: {id:true}, take:100, orderBy:{createdAt:'asc'},
  });
  if (!expired.length) return;
  const ids = expired.map(row=>row.id);
  const where = {userId:{in:ids}};
  await prisma.$transaction([
    prisma.emailJob.deleteMany({where}),
    prisma.campaign.deleteMany({where}),
    prisma.user.deleteMany({where:{id:{in:ids}}}),
  ]);
}
