import {createHmac, randomUUID, timingSafeEqual} from 'node:crypto';
import {NextRequest, NextResponse} from 'next/server';

export const maxDuration = 90;
const ttl = 1800;
const name = 'mailflow-guest';

function sign(secret:string, value:string){
  return createHmac('sha256',secret).update('mailflow-guest-v1:'+value).digest('hex');
}
function readSession(secret:string, token=''){
  const [id,issued,mac,extra]=token.split('.');
  if (extra!==undefined || !/^[a-f0-9-]{36}$/.test(id) || !/^\d{13}$/.test(issued) ||
      !/^[a-f0-9]{64}$/.test(mac) || Date.now()>=Number(issued)+ttl*1000 ||
      !timingSafeEqual(Buffer.from(mac),Buffer.from(sign(secret,id+'.'+issued)))) return;
  return {id,issuedAt:Number(issued)};
}

async function handle(req:NextRequest){
  const secret=process.env.MAILFLOW_API_SECRET;
  const endpoint=process.env.BACKEND_URL;
  if (!secret || !endpoint || process.env.NEXT_PUBLIC_ETHEREAL_DEMO!=='true') {
    return NextResponse.json({error:'The live demo is currently offline.'},{status:503});
  }
  let session=readSession(secret,req.cookies.get(name)?.value);
  let body:string|undefined;
  if(req.method==='POST'){
    if(req.headers.get('origin')!==new URL(process.env.NEXTAUTH_URL || req.url).origin) {
      return new NextResponse(null,{status:403});
    }
    if(!req.headers.get('content-type')?.startsWith('application/json'))return new NextResponse(null,{status:415});
    if(Number(req.headers.get('content-length'))>8192)return new NextResponse(null,{status:413});
    const raw=await req.text();
    if(raw.length>8192)return new NextResponse(null,{status:413});
    let data;
    try {data=JSON.parse(raw);} catch {return new NextResponse(null,{status:400});}
    if(data?.action==='open'){
      const response=NextResponse.json({ok:true},{headers:{'Cache-Control':'private, no-store'}});
      if(!session){
        session={id:randomUUID(),issuedAt:Date.now()};
        const value=session.id+'.'+session.issuedAt;
        response.cookies.set(name,value+'.'+sign(secret,value),{
          httpOnly:true,secure:!!process.env.VERCEL || req.nextUrl.protocol==='https:',sameSite:'strict',maxAge:ttl,path:'/api/guest',
        });
      }
      return response;
    }
    if(data?.action!=='schedule')return new NextResponse(null,{status:400});
    const {requestId,subject,body:message,delay}=data;
    body=JSON.stringify({requestId,subject,body:message,delay});
  }
  if(!session)return NextResponse.json({error:'Guest session expired.'},{status:401});
  const ip=process.env.VERCEL ? req.headers.get('x-vercel-forwarded-for')?.split(',')[0] : undefined;
  const account={
    email:session.id+'@guest.invalid',googleId:'guest:'+session.id,
    guestId:session.id,issuedAt:session.issuedAt,bucket:sign(secret,'network:'+(ip||'shared')),
  };
  try {
    const upstream=await fetch(new URL('/api/guest',endpoint),{
      method:req.method,body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(75000),
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+secret,
        'X-Mailflow-Account':Buffer.from(JSON.stringify(account)).toString('base64')},
    });
    if(!upstream.headers.get('content-type')?.includes('application/json'))throw Error();
    return new NextResponse(upstream.body,{status:upstream.status,
      headers:{'Content-Type':'application/json','Cache-Control':'private, no-store'}});
  }catch{
    return NextResponse.json({error:'The demo service is waking up. Please retry.'},{status:503});
  }
}

export {handle as GET,handle as POST};
