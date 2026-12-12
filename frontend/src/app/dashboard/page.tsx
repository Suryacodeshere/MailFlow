'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowUpRight, CircleAlert, Clock3, Send, RefreshCw } from 'lucide-react';
import type {EmailJob} from '@/types';
import Skeleton from '@/components/Skeleton';

type Counts = Partial<Record<EmailJob['status'],number>>;
type Overview = {
  totals: Counts;
  days: {day:string;counts:Counts}[];
  upcoming: Pick<EmailJob,'id'|'subject'|'recipient'|'scheduledAt'>[];
};
const series = [
  {key:'SENT',label:'Sent',color:'bg-pine'},
  {key:'FAILED',label:'Failed',color:'bg-rose-400'},
  {key:'SCHEDULED',label:'Scheduled',color:'bg-amber-400'},
] as const;
function dateLabel(day:string) {
  return new Date(day+'T00:00:00Z').toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'});
}

function Trend({days}:Pick<Overview,'days'>) {
  const [active,setActive]=useState(days.length-1);
  const [visible,setVisible]=useState<string[]>(series.map(item=>item.key));
  const shown=series.filter(item=>visible.includes(item.key));
  const peak=Math.max(1,...days.map(({counts})=>shown.reduce((n,item)=>n+(counts[item.key]||0),0)));
  return <>
    <div className="my-4 flex flex-wrap gap-2">
      {series.map(({key,label,color})=><button key={key} aria-pressed={visible.includes(key)}
        className="flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-xs aria-[pressed=false]:opacity-50"
        onClick={()=>setVisible(keys=>keys.includes(key)?keys.length===1?keys:keys.filter(k=>k!==key):[...keys,key])}>
        <span className={'size-2 rounded-full '+color}/>{label}
      </button>)}
    </div>
    <div className="relative flex h-48 items-end gap-0.5 border-b border-slate-200 pl-7 sm:gap-2">
      {[0,0.5,1].map(n=><div key={n} style={{bottom:n*100+'%'}} className="pointer-events-none absolute inset-x-0 flex items-center gap-2 text-[10px] text-slate-500">
        <span className="w-5">{new Intl.NumberFormat(undefined,{notation:'compact'}).format(peak*n)}</span>
        <span className="flex-1 border-t border-dashed border-slate-200"/>
      </div>)}
      {days.map(({day,counts},index)=><button key={day} onFocus={()=>setActive(index)} onMouseEnter={()=>setActive(index)} onClick={()=>setActive(index)}
        aria-label={dateLabel(day)+' '+shown.map(({key,label})=>label+' '+(counts[key]||0)).join(', ')}
        className={'relative flex h-full min-w-0 flex-1 flex-col-reverse items-center rounded-t-md '+(active===index?'bg-mist':'')}>
        {shown.map(({key,color})=><span key={key} className={'w-3/4 max-w-10 rounded-sm '+color} style={{height:(counts[key]||0)*100/peak+'%'}}/>)}
      </button>)}
    </div>
    <div className="mt-2 flex justify-between pl-7 text-xs text-slate-500">{[0,Math.floor(days.length/2),days.length-1].map(i=><span key={i}>{dateLabel(days[i].day)}</span>)}</div>
    <div aria-live="polite" className="mt-4 flex flex-wrap gap-x-5 gap-y-2 rounded-xl bg-slate-50 p-3 text-sm">
      <strong>{dateLabel(days[active].day)}</strong>
      {shown.map(({key,label})=><span key={key}>{label} {days[active].counts[key]||0}</span>)}
    </div>
  </>;
}

export default function Dashboard() {
  const [days,setDays]=useState(7);
  const [version,setVersion]=useState(0);
  const [result,setResult]=useState<{days:number;data?:Overview}>();
  const refresh=()=>setVersion(v=>v+1);
  useEffect(()=>{
    window.addEventListener('mail-refresh',refresh);
    const timer=setInterval(()=>{if(!document.hidden)refresh();},60000);
    return ()=>{window.removeEventListener('mail-refresh',refresh);clearInterval(timer);};
  },[]);
  useEffect(()=>{
    const ctrl=new AbortController();
    fetch('/api/mail/analytics?days='+days,{signal:ctrl.signal})
      .then(async r=>{if(!r.ok)throw new Error();const data=await r.json();if(!ctrl.signal.aborted)setResult({days,data});})
      .catch(()=>{if(!ctrl.signal.aborted)setResult({days});});
    return ()=>ctrl.abort();
  },[days,version]);
  const data=result?.data;
  return <section className="mx-auto max-w-6xl">
    <div className="mb-7 flex items-center justify-between">
      <h1 className="text-3xl font-semibold tracking-tight">Overview</h1>
      <button className="rounded-xl border border-slate-200 bg-white p-3" aria-label="Refresh overview" onClick={refresh}><RefreshCw size={17}/></button>
    </div>
    {!result ? <Skeleton/> : !data ? <p role="alert">Couldn’t load the dashboard. <button className="underline" onClick={refresh}>Retry</button></p> : <>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {series.map(({key,label},i)=>{
          const Icon=[Send,CircleAlert,Clock3][i];
          return <Link key={key} href={key==='SCHEDULED'?'/dashboard/scheduled':'/dashboard/sent'}
            className={'rounded-2xl border border-slate-200 p-3 sm:p-5 '+(i===0?'bg-ink text-white':'bg-white hover:bg-mist')}>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs sm:text-sm"><Icon size={16}/>{label}</div>
            <span className="text-xl font-semibold tracking-tight sm:text-3xl">{(data.totals[key]||0).toLocaleString()}</span>
          </Link>;
        })}
      </div>
      {!!data.totals.UNKNOWN && <Link href="/dashboard/campaigns" className="mt-4 block rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Review {data.totals.UNKNOWN} unconfirmed messages →</Link>}
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.65fr_1fr]">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Delivery activity</h2>
            <select aria-label="Chart range" className="rounded-lg border border-slate-200 bg-white p-2 text-sm" value={days} onChange={e=>setDays(Number(e.target.value))}>
              {[7,14,30].map(n=><option key={n} value={n}>Last {n} days</option>)}
            </select>
          </div>
          <p className="mt-2 text-xs text-slate-500">Current status by scheduled date · UTC</p>
          {result.days===days?<Trend key={days} days={data.days}/>:<Skeleton/>}
        </section>
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
          <Link className="flex items-center justify-between text-lg font-semibold" href="/dashboard/scheduled">Up next <ArrowUpRight size={18}/></Link>
          {!data.upcoming.length && <p className="mt-5 text-sm text-slate-500">No scheduled deliveries. Select Compose to plan your next email.</p>}
          {data.upcoming.map(row=><Link key={row.id} href={'/email/'+row.id} className="mt-3 block border-t border-slate-100 pt-3 text-sm hover:text-pine">
            <p className="truncate font-semibold">{row.subject}</p>
            <p className="truncate text-xs text-slate-500">{row.recipient}</p>
            <time className="text-xs text-pine">{new Date(row.scheduledAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</time>
          </Link>)}
        </section>
      </div>
    </>}
  </section>;
}
