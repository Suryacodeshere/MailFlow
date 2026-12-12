const test = require('node:test');
const assert = require('node:assert/strict');

// Load the compiled controllers against in-memory adapters. No live Redis, SMTP or database.
function stub(path, exports) {
  const id = require.resolve(path);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
const emailJob = {};
const emailQueue = {};
const campaign = { findUnique: async () => null, create: () => {} };
stub('../dist/config/prisma', {emailJob, campaign, $transaction: promises => Promise.all(promises)});
stub('../dist/workers/emailQueue', {emailQueue});
stub('../dist/config/elasticsearch', {});
const {scheduleEmails} = require('../dist/controllers/scheduleController');
const {getEmails, getEmailById} = require('../dist/controllers/emailController');
const {requireServer} = require('../dist/routes/requireServer');

function response() {
  return {
    locals: {userId:'owner'}, code:200,
    status(code) { this.code = code; return this; },
    sendStatus(code) { this.code = code; },
    json(value) { this.value = value; },
  };
}

test('rejects requests without server credentials', () => {
  const res = response();
  requireServer({get: () => undefined}, res, () => assert.fail('unexpected access'));
  assert.equal(res.code, 401);
});

test('batch deduplicates addresses, uses authenticated owner and spaces jobs', async () => {
  const res = response();
  let records, jobs;
  emailJob.createMany = ({data}) => { records = data; };
  emailQueue.addBulk = batch => { jobs = batch; };
  await scheduleEmails({body:{
    userEmail: 'other@example.org', subject:'Hello', body:'Example',
    recipients:['a@example.org','a@example.org','b@example.org'], delayBetween:15,
  }},res);
  assert.equal(res.code,200);
  assert.equal(records.length,2);
  assert.equal(records[0].userId,'owner');
  assert.equal(records[1].scheduledAt - records[0].scheduledAt,15000);
  assert.deepEqual(jobs.map(job => job.data), records.map(record => ({emailJobId:record.id})));
  assert.equal(jobs[0].opts.jobId, records[0].id);
});

test('invalid dates, addresses and limits fail before persistence', async () => {
  emailJob.createMany = () => assert.fail('unexpected write');
  for (const fields of [{scheduledAt:'invalid'}, {scheduledAt:'2000-01-01'}, {recipients:['invalid']}, {hourlyLimit:-1}]) {
    const res = response();
    await scheduleEmails({body:{subject:'Test',body:'Hello',recipients:['a@example.org'],...fields}},res);
    assert.equal(res.code,400);
  }
});

test('sent mailbox includes failures, scopes by owner and excludes HTML payload', async () => {
  const res = response();
  let input;
  emailJob.count = () => 31;
  emailJob.findMany = options => { input=options; return []; };
  await getEmails({query:{status:'SENT',page:'2',userId:'other',query:'['}},res);
  assert.equal(input.where.userId,'owner');
  assert.deepEqual(input.where.status.in,['SENT','FAILED']);
  assert.equal(input.skip,30);
  assert.equal(input.select.body,undefined);
  assert.equal(res.value.total,31);
});

test('detail query requires both the job ID and the current user', async () => {
  const res = response();
  let filter;
  emailJob.findUnique = ({where}) => { filter=where; return null; };
  await getEmailById({params:{id:'example'}},res);
  assert.deepEqual(filter,{id:'example',userId:'owner'});
  assert.equal(res.code,404);
});

test('merge fields escape HTML, preserve literal values and enforce valid subjects', () => {
  const {makeRenderer} = require('../dist/services/personalize');
  const email = 'reader@example.org';
  const fields = {[email]:{name:'A & <B>', company:'{{email}}'}};
  const result = makeRenderer('For {{name}}', '<b>{{ NAME }}</b> {{company}} {{email}}', fields)(email);
  assert.equal(result.subject,'For A & <B>');
  assert.equal(result.body,'<b>A &amp; &lt;B&gt;</b> {{email}} reader@example.org');
  assert.throws(()=>makeRenderer('Hello', '<a href="{{name}}">link</a>', fields)(email),/message text/);
  assert.throws(()=>makeRenderer('Hello {{missing}}', 'Hello', fields)(email),/Missing/);
  assert.throws(()=>makeRenderer('Hello {{name}}', 'Hello', {[email]:{name:'A\r\nB'}})(email),/single-line/);
});

test('one missing value rejects the entire batch before creation', async () => {
  let writes = 0;
  emailJob.createMany = () => { writes++; };
  const res = response();
  await scheduleEmails({body:{subject:'Hi {{name}}',body:'Test',recipients:['a@example.org','b@example.org'],
    variables:{'a@example.org':{name:'Alex'}}}},res);
  assert.equal(res.code,400);
  assert.match(res.value.error,/b@example.org/);
  assert.equal(writes,0);
});
