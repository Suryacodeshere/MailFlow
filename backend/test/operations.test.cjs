const { test } = require('node:test');
const assert = require('node:assert/strict');
function stub(name,exports) {
  const id=require.resolve(name);
  require.cache[id]={id,filename:id,loaded:true,exports};
}
stub('../dist/config/prisma',{$queryRaw: async()=>{throw new Error('private database error')}});
stub('../dist/config/redis',{status:'end'});
const {readiness,limit,errors}=require('../dist/operations');

test('readiness catches an unavailable database and disconnected queue',async()=>{
  assert.deepEqual(await readiness(),{database:false,redis:false});
});
test('sender quotas still apply during an outage and isolate accounts', async()=>{
  function response(googleId){
    return {locals:{account:{googleId}},set(key,value){this[key]=value;return this;},
      status(n){this.code=n;return this;},json(data){this.value=data;}};
  }
  const req={method:'POST',path:'/schedule',body:{recipients:Array(1000).fill('sample@example.org')}};
  let passed=0;
  const a=response('sender-a');
  const b=response('sender-b');
  for (const res of [a,a,b]) await limit(req,res,()=>passed++);
  assert.equal(passed,2);
  assert.equal(a.code,429);
  assert.ok(Number(a['Retry-After'])>0);
  assert.equal(b.code,undefined);
});
test('internal details never leak through the API error response',()=>{
  let data;
  const res={locals:{requestId:'id'},status(n){assert.equal(n,500);return this;},json(value){data=value;}};
  errors(new Error('secret'),{},res,()=>{});
  assert.deepEqual(data,{error:'Internal server error.',requestId:'id'});
});
