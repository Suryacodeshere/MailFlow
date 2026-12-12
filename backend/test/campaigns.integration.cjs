const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');

if (!process.env.TEST_DATABASE_URL?.startsWith('postgresql://') ||
    new URL(process.env.TEST_DATABASE_URL).hostname !== '127.0.0.1') {
  throw new Error('Provide TEST_DATABASE_URL for an isolated local PostgreSQL database.');
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

function stub(path, exports) {
  const id = require.resolve(path);
  require.cache[id] = {id, filename:id, loaded:true, exports};
}
const queued = [];
let smtp;
stub('../dist/workers/emailQueue', {emailQueue:{addBulk: async jobs => queued.push(...jobs)}});
stub('../dist/services/mailer', {sendEmail: (...args) => smtp(...args)});
stub('../dist/config/elasticsearch', {esClient:{index: async () => {}}});
const db = require('../dist/config/prisma').default;
const {scheduleEmails} = require('../dist/controllers/scheduleController');
const {campaigns, changeCampaign, recipients} = require('../dist/controllers/campaignController');
const {deliver} = require('../dist/workers/delivery');
const {reconcile} = require('../dist/workers/recovery');

test('campaign lifecycle against PostgreSQL', async t => {
  const userId = randomUUID();
  await db.user.create({data:{id:userId, name:'Fixture', email:userId+'@example.org'}});
  t.after(async () => {
    await db.emailJob.deleteMany({where:{userId}});
    await db.campaign.deleteMany({where:{userId}});
    await db.user.delete({where:{id:userId}});
    await db.$disconnect();
  });
  const call = async (handler, {body={}, query={}, id, owner=userId}={}) => {
    const response = {
      code:200, locals:{userId:owner}, status(code){this.code=code;return this;},
      json(data){this.data=data;}, sendStatus(code){this.code=code;},
    };
    await handler({body,query,params:{id}},response);
    return response;
  };
  const body = {requestId:randomUUID(),campaignName:'Test',subject:'Subject',body:'Hello',
    delayBetween:5,recipients:['one@example.org','two@example.org','three@example.org','four@example.org']};
  const [a,b] = await Promise.all([call(scheduleEmails,{body}),call(scheduleEmails,{body})]);
  assert.equal(a.data.campaignId,b.data.campaignId);
  const id = a.data.campaignId;
  assert.equal((await call(scheduleEmails,{body:{...body,subject:'Changed'}})).code,409);
  assert.equal(queued.length,4);
  const change = (action,owner) => call(changeCampaign,{id,body:{action},owner});
  assert.equal((await change('cancel',randomUUID())).data.count,0);
  assert.equal((await call(recipients,{id,owner:randomUUID()})).data.total,0);
  assert.equal((await change('pause')).data.count,4);
  assert.equal((await call(campaigns)).data.stats.PAUSED,4);
  let sends=0;
  smtp=async () => { sends++; };
  const reserve=async()=>null;
  await deliver(queued[0].data.emailJobId,reserve);
  assert.equal(sends,0);
  const {updateEmail} = require('../dist/controllers/emailController');
  const start = Date.now() + 3600000;
  const move = (time,owner=userId) => call(changeCampaign,{id,owner,body:{action:'reschedule',scheduledAt:new Date(time).toISOString()}});
  assert.equal((await move(100)).code,400);
  assert.equal((await move(start,randomUUID())).code,409);
  assert.equal((await move(start)).data.count,4);
  const moved=(await call(recipients,{id})).data.items;
  assert.equal(moved[0].status,'PAUSED');
  assert.equal(moved[0].scheduledAt.getTime(),start);
  assert.equal(moved[3].scheduledAt.getTime(),start+15000);
  assert.equal((await change('resume')).data.count,4);
  await deliver(moved[0].id,reserve);
  assert.equal(sends,0);
  const individual = jobId => call(updateEmail,{id:jobId,body:{action:'reschedule',scheduledAt:new Date(start+30000).toISOString()}});
  assert.equal((await individual(moved[3].id)).data.count,1);
  assert.equal((await db.emailJob.findUnique({where:{id:moved[3].id}})).scheduledAt.getTime(),start+30000);
  const rows=(await call(recipients,{id})).data.items;
  assert.equal(rows[1].scheduledAt - rows[0].scheduledAt,5000);
  const [one,two,three,four]=rows.map(r=>r.id);
  const {analytics,bulkEmails,getEmails}=require('../dist/controllers/emailController');
  const bulk=(action,folder,owner=userId)=>call(bulkEmails,{body:{ids:[one,two],action,folder},owner});
  assert.equal((await bulk('archive','SCHEDULED',randomUUID())).data.count,0);
  assert.equal((await bulk('archive','SCHEDULED')).data.count,2);
  assert.equal((await call(getEmails,{query:{status:'SCHEDULED'}})).data.total,2);
  assert.equal((await call(getEmails,{query:{status:'ARCHIVE'}})).data.total,2);
  assert.equal((await bulk('restore','ARCHIVE')).data.count,2);
  const overview=(await call(analytics,{query:{days:14}})).data;
  assert.equal(overview.totals.SCHEDULED,4);
  assert.equal(overview.days.length,14);
  assert.equal(overview.upcoming.length,4);
  const forceDue = async jobId => db.emailJob.update({where:{id:jobId},data:{scheduledAt:new Date(Date.now()-10000)}});
  await forceDue(one);
  await Promise.all([deliver(one,reserve),deliver(one,reserve)]);
  await deliver(one,reserve);
  assert.equal(sends,1);
  assert.equal((await individual(one)).code,409);
  assert.equal((await move(start+60000)).data.count,3);
  assert.equal((await call(campaigns)).data.stats.SENT,1);
  await forceDue(two);
  smtp=async()=>{sends++;throw new Error('timeout');};
  await deliver(two,reserve);
  await deliver(two,reserve);
  assert.equal(sends,2);
  assert.equal((await call(recipients,{id,query:{status:'UNKNOWN'}})).data.total,1);
  smtp=async()=>{throw Object.assign(new Error('temporary refusal'),{responseCode:451});};
  await forceDue(three);
  await deliver(three,reserve);
  const retry=await db.emailJob.findUnique({where:{id:three}});
  assert.equal(retry.status,'SCHEDULED');
  assert.ok(retry.scheduledAt > new Date());
  await forceDue(three);
  await db.emailJob.update({where:{id:four},data:{status:'PROCESSING',updatedAt:new Date(Date.now()-3600000)}});
  queued.length=0;
  await reconcile(userId);
  assert.ok(queued.some(j=>j.data.emailJobId===three));
  assert.equal((await call(campaigns)).data.stats.UNKNOWN,2);
  assert.equal((await change('cancel')).data.count,1);
  assert.equal((await call(campaigns)).data.stats.CANCELLED,1);
});
