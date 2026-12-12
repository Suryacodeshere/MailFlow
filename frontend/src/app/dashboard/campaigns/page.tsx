'use client';

import {ask} from '@/components/Feedback';
import Skeleton from '@/components/Skeleton';
import Reschedule from '@/components/Reschedule';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw, Layers, Pause, Play, Ban } from 'lucide-react';
import type { EmailJob } from '@/types';

type Status = EmailJob['status'];
type Counts = Partial<Record<Status, number>>;
type Campaign = { id: string; createdAt: string; name: string; counts: Counts };
type Recipient = Pick<EmailJob, 'id'|'recipient'|'status'|'scheduledAt'> & { sentAt: string | null; attempts: number };
type Page<T> = { total: number; pageSize: number; items: T[] };

const labels: Record<Status, string> = {
  SENT: 'Sent', SCHEDULED: 'Scheduled', PROCESSING: 'Sending', PAUSED: 'Paused',
  FAILED: 'Failed', UNKNOWN: 'Needs review', CANCELLED: 'Cancelled',
};
const colors: Record<Status, string> = {
  SENT: 'bg-pine', SCHEDULED: 'bg-sky-500', PROCESSING: 'bg-indigo-500', PAUSED: 'bg-amber-400',
  FAILED: 'bg-red-500', UNKNOWN: 'bg-orange-600', CANCELLED: 'bg-slate-300',
};
const statuses = Object.keys(labels) as Status[];
const format = (date: string) => new Date(date).toLocaleString(undefined, {dateStyle:'medium', timeStyle:'short'});

function useReport<T>(url: string, version: number) {
  const [result, setResult] = useState<{url: string; data?: T; failed?: boolean}>();
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/mail/campaigns' + url, {signal: controller.signal, cache: 'no-store'})
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setResult({url, data});
      })
      .catch(() => { if (!controller.signal.aborted) setResult({url, failed: true}); });
    return () => controller.abort();
  }, [url, version]);
  return result?.url === url ? result : undefined;
}

function Pager({page, pages, change}: {page:number; pages:number; change:(n:number)=>void}) {
  if (pages <= 1 && page === 1) return null;
  return <div className="flex items-center justify-between py-4 text-sm">
    <button disabled={page === 1} onClick={() => change(page - 1)}>Previous</button>
    <span>Page {page} of {Math.max(page, pages)}</span>
    <button disabled={page >= pages} onClick={() => change(page + 1)}>Next</button>
  </div>;
}

function Progress({counts}: {counts: Counts}) {
  return <>
    <div className="flex h-2 overflow-hidden rounded-full" aria-hidden="true">
      {statuses.map(status => counts[status] ? <span key={status} style={{flex: counts[status]}} className={colors[status]}/> : null)}
    </div>
    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
      {statuses.map(status => counts[status] ? <span className="flex items-center gap-1.5" key={status}>
        <span className={'size-2 rounded-full ' + colors[status]}/>{counts[status]} {labels[status].toLowerCase()}
      </span> : null)}
    </div>
  </>;
}

function Details({campaign, version, refresh}: {campaign: Campaign; version: number; refresh: () => void}) {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  const {id, counts} = campaign;
  const result = useReport<Page<Recipient>>('/' + id + '?page=' + page + '&status=' + status, version);
  async function change(action: 'pause'|'resume'|'cancel') {
    if (action === 'cancel' && !await ask('Cancel all scheduled and paused recipients? Messages already sending will continue.', 'Cancel pending')) return;
    setBusy(true);
    setNotice('');
    try {
      const response = await fetch('/api/mail/campaigns/' + id, {
        method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({action}),
      });
      if (!response.ok) throw new Error();
      const {count} = await response.json();
      const verb = { cancel: 'Cancelled', pause: 'Paused', resume: 'Resumed' }[action];
      setNotice(count ? verb + ' ' + count + (count === 1 ? ' message.' : ' messages.') : 'No pending recipients changed.');
      setPage(1);
      setStatus('');
      refresh();
    } catch { setNotice('Update failed. Refresh before trying again.'); }
    finally { setBusy(false); }
  }

  return <div className="mt-5 border-t border-slate-100 pt-4 text-sm">
    {!!(counts.SCHEDULED || counts.PAUSED) && <div className="flex flex-wrap items-center gap-2">
      <span className="mr-auto w-full font-medium sm:w-auto">Campaign controls</span>
      {!!counts.SCHEDULED && <button disabled={busy} onClick={() => change('pause')} className="flex items-center gap-1 p-2 text-pine"><Pause size={15}/>Pause</button>}
      {!!counts.PAUSED && <button disabled={busy} onClick={() => change('resume')} className="flex items-center gap-1 p-2 text-pine"><Play size={15}/>Resume</button>}
      <Reschedule kind="campaigns" id={id} changed={()=>{setNotice('');refresh();}}/>
      {!!(counts.SCHEDULED || counts.PAUSED) && <button disabled={busy} onClick={() => change('cancel')} className="flex items-center gap-1 p-2 text-red-700"><Ban size={15}/>Cancel pending</button>}
    </div>}
    {notice && <p className="my-2 text-pine" role="status">{notice}</p>}
    <div className="my-3 flex items-center justify-between border-t border-slate-100 pt-3">
      <span className="font-medium">Recipients</span>
      <select className="rounded-lg border border-slate-200 bg-white p-2" aria-label="Filter recipients" value={status}
        onChange={event => { setStatus(event.target.value); setPage(1); }}>
        <option value="">All recipients</option>
        {statuses.map(key => <option value={key} key={key}>{labels[key]}</option>)}
      </select>
    </div>
    {result?.failed ? <p role="alert">Couldn’t load recipients. <button className="underline" onClick={refresh}>Retry</button></p>
      : !result?.data ? <Skeleton/>
      : <>
        {!result.data.items.length && <p className="py-4">No recipients in this view.</p>}
        {result.data.items.map(row => <Link key={row.id} href={'/email/' + row.id} prefetch={false}
          className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 hover:bg-mist">
          <div className="min-w-0">
            <p className="break-all font-medium">{row.recipient}</p>
            <p className="mt-1 text-xs text-slate-600">{row.sentAt ? 'Sent ' : 'Planned '}{format(row.sentAt || row.scheduledAt)} · Attempts {row.attempts}</p>
          </div>
          <span className="flex items-center gap-2"><span className={'size-2 rounded-full ' + colors[row.status]}/>{labels[row.status]}</span>
        </Link>)}
        <Pager page={page} pages={Math.ceil(result.data.total/result.data.pageSize)} change={setPage}/>
      </>}
  </div>;
}

export default function Campaigns() {
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState('');
  const [version, setVersion] = useState(0);
  function refresh() { setVersion(previous => previous + 1); }
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) refresh(); }, 30000);
    window.addEventListener('mail-refresh', refresh);
    return () => { clearInterval(timer); window.removeEventListener('mail-refresh', refresh); };
  }, []);
  const result = useReport<Page<Campaign> & {stats: Counts}>('?page=' + page, version);
  const data = result?.data;
  const stats = data?.stats || {};
  const sent = stats.SENT || 0;
  const completed = sent + (stats.FAILED || 0);
  return <section className="mx-auto max-w-6xl">
    <div className="flex items-center justify-between">
      <h1 className="text-3xl font-semibold tracking-tight">Campaigns</h1>
      <button aria-label="Refresh campaigns" onClick={refresh} className="rounded-xl border border-slate-200 bg-white p-3 hover:bg-mist"><RefreshCw size={17}/></button>
    </div>
    <p className="mt-2 mb-6 text-sm text-slate-600">All retained messages · Updates every 30 seconds</p>
    {result?.failed ? <p role="alert">Couldn’t load campaigns. <button className="underline" onClick={refresh}>Try again</button></p>
      : !data ? <Skeleton/>
      : <>
        <div className="mb-6 rounded-2xl bg-ink p-5 text-white sm:p-7">
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            {[['Sent', sent], ['Scheduled', stats.SCHEDULED || 0], ['Failed', stats.FAILED || 0],
              ['Send success', completed ? (100 * sent / completed).toFixed(1) + '%' : '—']].map(([label, value]) =>
              <div key={label}><p className="text-sm text-emerald-100">{label}</p><p className="mt-1 text-3xl font-semibold tracking-tight">{value.toLocaleString()}</p></div>)}
          </div>
          <p className="mt-5 border-t border-white/20 pt-4 text-xs text-emerald-100">Send success is the share of sent and failed messages accepted by the mail server. Inbox delivery is unconfirmed.</p>
        </div>
        {!!stats.UNKNOWN && <p className="mb-4 rounded-xl bg-orange-50 p-4 text-sm text-orange-900" role="alert">{stats.UNKNOWN} with unconfirmed status. Check your SMTP provider’s logs before sending again.</p>}
        <h2 className="mb-4 text-lg font-semibold">Campaigns ({data.total})</h2>
        {!data.items.length && <div className="rounded-2xl bg-white p-12 text-center"><Layers className="mx-auto mb-4 text-pine"/>Select Compose to create a campaign.</div>}
        {data.items.map(campaign => {
          const recipientCount = Object.values(campaign.counts).reduce((a,b) => a+b,0);
          const open = expanded === campaign.id;
          const Icon = open ? ChevronDown : ChevronRight;
          return <article key={campaign.id} className="mb-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <button className="mb-4 flex w-full items-center gap-3 text-left" aria-expanded={open}
              onClick={() => setExpanded(open ? '' : campaign.id)}>
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{campaign.name}</span>
                <span className="text-xs text-slate-600">{format(campaign.createdAt)} · {recipientCount} {recipientCount === 1 ? 'recipient' : 'recipients'}</span>
              </span>
              <Icon size={18}/>
            </button>
            <Progress counts={campaign.counts}/>
            {open && <Details campaign={campaign} version={version} refresh={refresh}/>}
          </article>;
        })}
        <Pager page={page} pages={Math.ceil(data.total/data.pageSize)} change={setPage}/>
      </>}
  </section>;
}
