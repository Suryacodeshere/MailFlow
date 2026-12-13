'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import type {EmailJob} from '@/types';
import {PageHeader,LoadError} from '@/components/Workspace';
import {compose} from '@/components/Sidebar';
import Skeleton from '@/components/Skeleton';

type Counts = Partial<Record<EmailJob['status'],number>>;
type Overview = {
  totals: Counts;
  days: {day:string;counts:Counts}[];
  upcoming: Pick<EmailJob,'id'|'subject'|'recipient'|'scheduledAt'>[];
};
const series = [
  {key:'SENT',label:'Sent',color:'bar-sent'},
  {key:'FAILED',label:'Failed',color:'bar-failed'},
  {key:'SCHEDULED',label:'Scheduled',color:'bar-scheduled'},
] as const;
function dateLabel(day:string) {
  return new Date(day+'T00:00:00Z').toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'});
}

function Trend({days}:Pick<Overview,'days'>) {
  const [active,setActive]=useState(days.length-1);
  const [visible,setVisible]=useState<string[]>(series.map(item=>item.key));
  const shown=series.filter(item=>visible.includes(item.key));
  const max=Math.max(1,...days.map(({counts})=>shown.reduce((n,item)=>n+(counts[item.key]||0),0)));
  const peak=max+max%2;
  const compact=new Intl.NumberFormat(undefined,{notation:'compact',maximumFractionDigits:1});
  return <>
    <div className="legend">
      {series.map(({key,label,color})=><button key={key} aria-pressed={visible.includes(key)}
        onClick={()=>setVisible(keys=>keys.includes(key)?keys.length===1?keys:keys.filter(k=>k!==key):[...keys,key])}>
        <span className={color}/>{label}
      </button>)}
    </div>
    <div className="chart">
      {[0,0.5,1].map(n=><div key={n} style={{bottom:n*100+'%'}} className="axis">
        <span>{compact.format(peak*n)}</span>
      </div>)}
      {days.map(({day,counts},index)=><button key={day} onFocus={()=>setActive(index)} onMouseEnter={()=>setActive(index)} onClick={()=>setActive(index)}
        aria-label={dateLabel(day)+' '+shown.map(({key,label})=>label+' '+(counts[key]||0)).join(', ')}
        aria-current={active===index}>
        {shown.map(({key,color})=><span key={key} className={color} style={{height:(counts[key]||0)*100/peak+'%'}}/>)}
      </button>)}
    </div>
    <div className="x-labels">{[0,Math.floor(days.length/2),days.length-1].map(i=><span key={i}>{dateLabel(days[i].day)}</span>)}</div>
    <div aria-live="polite" className="chart-detail">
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
  return <section className="page">
    <PageHeader title="Overview" description="All retained messages · Updates every minute" refresh={refresh}/>
    {!result ? <Skeleton/> : !data ? <LoadError name="overview" retry={refresh}/> : <>
      <div className="totals">
        {series.map(({key,label})=><Link key={key} href={key==='SCHEDULED'?'/dashboard/scheduled':'/dashboard/sent'}>
          <span>{label} <ArrowUpRight size={15}/></span>
          <strong>{(data.totals[key]||0).toLocaleString()}</strong>
        </Link>)}
      </div>
      {!!data.totals.UNKNOWN && <Link href="/dashboard/campaigns" className="notice">Review {data.totals.UNKNOWN} unconfirmed messages <ArrowRight size={15}/></Link>}
      <div className="overview-grid">
        <section>
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h2>Delivery activity</h2>
            <select aria-label="Chart range" className="field" value={days} onChange={e=>setDays(Number(e.target.value))}>
              {[7,14,30].map(n=><option key={n} value={n}>Last {n} days</option>)}
            </select>
          </div>
          <p className="muted mt-1">Current status by scheduled date · UTC</p>
          {result.days!==days?<Skeleton/>:data.days.some(d=>series.some(s=>d.counts[s.key]))?<Trend key={days} days={data.days}/>:
            <p className="muted py-12">No delivery activity in this period.</p>}
        </section>
        <section className="upcoming">
          <h2><Link href="/dashboard/scheduled">Up next <ArrowRight size={18}/></Link></h2>
          {!data.upcoming.length && <div className="py-7">
            <p className="muted mb-3">Your schedule is clear.</p>
            <button className="btn" onClick={compose}>Schedule an email</button>
          </div>}
          {data.upcoming.map(row=><Link key={row.id} href={'/email/'+row.id} className="upcoming-item">
            <div className="min-w-0"><p className="truncate font-semibold">{row.subject}</p>
              <p className="truncate muted">{row.recipient}</p></div>
            <time dateTime={row.scheduledAt}>{new Date(row.scheduledAt).toLocaleDateString(undefined,{month:'short',day:'numeric'})}<br/>{new Date(row.scheduledAt).toLocaleTimeString(undefined,{timeStyle:'short'})}</time>
          </Link>)}
        </section>
      </div>
    </>}
  </section>;
}
