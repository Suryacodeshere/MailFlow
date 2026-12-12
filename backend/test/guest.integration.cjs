const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const url=new URL(process.env.TEST_DATABASE_URL);
if(url.hostname!=='127.0.0.1'||url.protocol!=='postgresql:')throw Error('Use isolated local PostgreSQL');
process.env.DATABASE_URL=url.href;
process.env.ETHEREAL_DEMO='true';
function stub(path,exports){
  const id=require.resolve(path);
  require.cache[id]={id,filename:id,loaded:true,exports};
}
const queued=[],sent=[],cache=new Map();
stub('../dist/config/redis',{default:{status:'ready',eval:async()=>1,get:async k=>cache.get(k),set:async(k,v)=>cache.set(k,v)},__esModule:true});
stub('../dist/workers/emailQueue',{emailQueue:{addBulk:async jobs=>queued.push(...jobs)}});
stub('../dist/services/mailer',{sendEmail:async(...args)=>{sent.push(args);return {preview:'https://ethereal.email/message/fixture'}}});
const db=require('../dist/config/prisma').default;
const {guest}=require('../dist/controllers/guestController');
const {deliver}=require('../dist/workers/delivery');
const {cleanGuests,guestLifetime}=require('../dist/services/guest');

test('guest limits, isolation, delivery and cleanup',async t=>{
  const guestId=randomUUID();
  const userId='guest:'+guestId;
  const account={guestId,bucket:'a'.repeat(64),issuedAt:Date.now()};
  const normal=randomUUID();
  await db.user.create({data:{id:normal,name:'Regular',email:normal+'@example.invalid',createdAt:new Date(0)}});
  t.after(async()=>{
    await db.emailJob.deleteMany({where:{userId}});
    await db.campaign.deleteMany({where:{userId}});
    await db.user.deleteMany({where:{id:{in:[normal,userId]}}});
    await db.$disconnect();
  });
  async function call(body,who=account){
    const response={locals:{account:who},code:200,status(code){this.code=code;return this},json(data){this.data=data}};
    await guest({method:body?'POST':'GET',body},response);
    return response;
  }
  const payload={subject:'Sample',body:'<b>Hi</b>',delay:30,requestId:randomUUID(),recipient:'unused@example.org'};
  assert.equal((await call({...payload,delay:1})).code,400);
  assert.equal((await call(payload,{...account,issuedAt:Date.now()-guestLifetime})).code,401);
  assert.equal((await call(payload,{...account,guestId:normal+'!'})).code,401);
  process.env.ETHEREAL_DEMO='false';
  assert.equal((await call(payload)).code,503);
  process.env.ETHEREAL_DEMO='true';
  await Promise.all([call(payload),call(payload)]);
  assert.equal(queued.length,1);
  assert.equal((await call({...payload,subject:'Changed'})).code,409);
  const results=await Promise.all(Array.from({length:6},()=>call({...payload,delay:60,requestId:randomUUID()})));
  assert.equal(results.filter(r=>r.code===429).length,2);
  assert.equal((await call()).data.items.length,5);
  assert.equal((await call(null,{...account,guestId:randomUUID()})).data.items.length,0);
  const id=queued[0].data.emailJobId;
  const reserve=async()=>null;
  await deliver(id,reserve);
  assert.equal(sent.length,0);
  await db.emailJob.update({where:{id},data:{scheduledAt:new Date(Date.now()-1000)}});
  await Promise.all([deliver(id,reserve),deliver(id,reserve)]);
  assert.equal(sent.length,1);
  assert.equal(sent[0][0],'inbox@example.invalid');
  assert.equal(sent[0][2],'<p>&lt;b&gt;Hi&lt;/b&gt;</p>');
  assert.equal(sent[0][4],true);
  const item=(await call()).data.items.find(m=>m.id===id);
  assert.equal(item.status,'SENT');
  assert.equal(item.preview,'https://ethereal.email/message/fixture');
  await db.user.update({where:{id:userId},data:{createdAt:new Date(0)}});
  await cleanGuests();
  assert.equal(await db.emailJob.count({where:{userId}}),0);
  assert.equal(await db.campaign.count({where:{userId}}),0);
  assert.equal(await db.user.count({where:{id:userId}}),0);
  assert.equal(await db.user.count({where:{id:normal}}),1);
});
