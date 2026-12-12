// Exercise the local production build only. Never post messages or follow redirects.
import {performance} from 'node:perf_hooks';
const port=Number(process.env.PORT || 3000);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Use a local test port');
const base='http://127.0.0.1:'+port;
const samples=60;
const concurrency=6;
async function load(path){
  const start=performance.now();
  const response=await fetch(base+path,{redirect:'error',signal:AbortSignal.timeout(15000)});
  const html=await response.text();
  if(!response.ok||!html.includes('MailFlow')||!html.includes('rel="canonical"'))throw Error('Unexpected page at '+path);
  return performance.now()-start;
}
for(const page of ['/','/demo']){
  await load(page);
  const times=[];
  const start=performance.now();
  await Promise.all(Array.from({length:concurrency},async()=>{
    for(let i=0;i<samples/concurrency;i++)times.push(await load(page));
  }));
  times.sort((a,b)=>a-b);
  const percentile=p=>Math.round(times[Math.ceil(p*times.length)-1]);
  console.log({page,samples,concurrency,p50ms:percentile(.5),p95ms:percentile(.95),requestsPerSecond:Math.round(1000*samples/(performance.now()-start))});
}
