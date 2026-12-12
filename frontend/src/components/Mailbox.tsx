'use client';
import { useState, useEffect } from 'react';
import Skeleton from './Skeleton';
import {ask,notify} from './Feedback';
import Link from 'next/link';
import { useSearchParams, usePathname } from 'next/navigation';
import { Search, RefreshCw, Inbox, Star, Trash2 } from 'lucide-react';
import type { EmailJob } from '@/types';

type Result = {
  items: Pick<EmailJob, 'id'|'recipient'|'subject'|'status'|'scheduledAt'|'starred'>[];
  total: number;
  pageSize: number;
};

function highlight(value: string, query: string) {
  if (!query) return value;
  const literal = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return value.split(new RegExp('(' + literal + ')', 'gi')).map((part, i) =>
    i % 2 ? <mark className="bg-amber-100" key={i}>{part}</mark> : part);
}

export default function Mailbox({ folder }: { folder: 'SCHEDULED'|'SENT'|'ARCHIVE' }) {
  const scheduled = folder === 'SCHEDULED';
  const archive = folder === 'ARCHIVE';
  const [selection,setSelection] = useState<{key:string;ids:string[]}>();
  const path = usePathname();
  const params = useSearchParams();
  const query = params.get('query') || '';
  const sort = params.get('sort') || (scheduled ? 'asc' : 'desc');
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [version, setVersion] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const key = new URLSearchParams({status: folder, query, sort, page: String(page)}).toString();
  const [result, setResult] = useState<{key: string; version: number; data?: Result}>();
  const current = result?.key === key && result.version === version;
  const data = current ? result.data : undefined;
  const pages = data ? Math.ceil(data.total / data.pageSize) : 0;

  function update(changes: Record<string,string>) {
    const next = new URLSearchParams(window.location.search);
    next.delete('page');
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    window.history.replaceState(null, '', path + '?' + next);
  }
  function refresh() { setSelection(undefined); setVersion(v => v + 1); }

  useEffect(() => {
    window.addEventListener('mail-refresh', refresh);
    return () => window.removeEventListener('mail-refresh', refresh);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/mail/emails?' + key, {signal: controller.signal});
        if (!response.ok) throw new Error();
        const data: Result = await response.json();
        if (!controller.signal.aborted) setResult({key, version, data});
      } catch {
        if (!controller.signal.aborted) setResult({key, version});
      }
    }, query ? 280 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [key, query, version]);

  const selected = selection?.key===key ? selection.ids : [];
  function choose(ids:string[]){setSelection({key,ids});}
  async function bulk(action:string) {
    if (action==='delete' && !await ask('Permanently delete the selected records? Any pending deliveries in this selection will be cancelled.', 'Delete selection')) return;
    setDeleting(true);
    try {
      const response=await fetch('/api/mail/bulk',{method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:selected,folder,action})});
      if(!response.ok)throw new Error();
      const {count}=await response.json();
      notify('Updated '+count+' of '+selected.length+' selected records.');
      choose([]);
      if(count===data?.items.length && page>1 && ['delete','archive','restore'].includes(action))update({page:String(page-1)});
      refresh();
    }catch{notify('Could not update the selection.',true);}
    finally{setDeleting(false);}
  }

  async function clear() {
    const scope = scheduled ? 'scheduled messages and cancel their delivery' : 'sent and failed records';
    if (!await ask('Delete all ' + scope + ' across every page? This cannot be undone.', 'Clear folder')) return;
    setDeleting(true);
    setError('');
    try {
      const response = await fetch('/api/mail/emails?status=' + folder, {method: 'DELETE'});
      if (!response.ok) throw new Error();
      if (window.location.pathname === path) update({});
      refresh();
    } catch { setError('Could not clear this folder. Please retry.'); }
    finally { setDeleting(false); }
  }

  return <section className="mx-auto max-w-6xl">
    <div className="flex items-center justify-between gap-3">
      <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
        {archive ? 'Archive' : scheduled ? 'Scheduled' : 'Sent'}
        {data && <span className="rounded-lg bg-emerald-100 px-2 py-1 text-sm text-pine">{data.total}</span>}
      </h1>
      {!archive && !query && !!data?.total && <button disabled={deleting} className="flex items-center gap-2 p-2 text-sm text-slate-600 hover:text-red-700" onClick={clear}>
        <Trash2 size={16}/>{deleting ? 'Clearing…' : 'Clear all'}
      </button>}
    </div>
    <p className="mt-2 text-sm text-slate-600">{archive ? 'Archiving hides messages from their folders. Scheduled delivery continues.' : scheduled ? 'Upcoming deliveries in your local time.' : 'Sent and failed emails by scheduled time.'}</p>
    <div className="my-6 flex flex-wrap gap-2 text-sm">
      <label className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 sm:w-auto sm:flex-1">
        <Search size={18} className="text-slate-500"/>
        <input type="search" aria-label="Search emails" maxLength={200} placeholder="Search recipients, subjects or messages" value={query}
          onChange={e => update({query:e.target.value})} className="min-w-0 flex-1 py-3"/>
      </label>
      <select aria-label="Sort by scheduled time" value={sort} onChange={e => update({sort:e.target.value})} className="rounded-xl border border-slate-200 bg-white px-3">
        <option value="asc">{scheduled ? 'Soonest first' : 'Oldest first'}</option>
        <option value="desc">{scheduled ? 'Latest first' : 'Newest first'}</option>
      </select>
      <button aria-label="Refresh emails" onClick={refresh} className="rounded-xl border border-slate-200 bg-white p-3 hover:bg-mist"><RefreshCw size={17}/></button>
    </div>
    {!!data?.items.length && <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-2"><input type="checkbox" checked={selected.length===data.items.length}
        onChange={e=>choose(e.target.checked?data.items.map(row=>row.id):[])}/> Select page</label>
      {!!selected.length && <>
        <span className="text-slate-600">{selected.length} selected</span>
        {['star','unstar',archive?'restore':'archive','delete'].map(action=><button key={action}
          className={'rounded-lg border border-slate-200 bg-white px-3 py-2 capitalize '+(action==='delete'?'text-red-700':'text-pine')}
          disabled={deleting} onClick={()=>bulk(action)}>{action}</button>)}
      </>}
    </div>}
    {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
    <div aria-live="polite" className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm">
      {!current ? <Skeleton/>
        : !data ? <div className="p-12 text-center">Couldn’t load emails. <button className="font-semibold text-pine underline" onClick={refresh}>Try again</button></div>
        : !data.items.length ? <div className="px-5 py-20 text-center">
          <Inbox className="mx-auto mb-5 text-pine" size={36}/>
          <h2 className="text-lg font-semibold">{page > 1 ? 'No more messages' : query ? 'No matches' : archive ? 'Archive is empty' : scheduled ? 'No scheduled emails' : 'No delivery history yet'}</h2>
          {query || page > 1 ? <button onClick={() => update({query:''})} className="mt-2 text-pine underline">Show all emails</button>
            : <p className="mt-2 text-sm text-slate-500">{archive ? 'Archive a message from Scheduled or Sent.' : scheduled ? 'Select Compose to schedule your first email.' : 'Sent and failed messages will appear here.'}</p>}
        </div>
        : data.items.map(item => <div key={item.id} className="flex items-center gap-3 pl-4 hover:bg-mist">
          <input type="checkbox" aria-label={'Select '+item.subject+' for '+item.recipient} checked={selected.includes(item.id)}
            onChange={e=>choose(e.target.checked?[...selected,item.id]:selected.filter(id=>id!==item.id))}/>
          <Link href={'/email/' + item.id} prefetch={false}
          className="grid min-w-0 flex-1 gap-3 pr-5 py-4 first:rounded-t-2xl last:rounded-b-2xl hover:bg-mist sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="min-w-0">
            <p className="truncate font-semibold">{item.starred && <Star className="mr-2 inline fill-amber-400 text-amber-500" size={15}/>}{highlight(item.subject, query)}</p>
            <p className="mt-1 truncate text-sm text-slate-600">{highlight(item.recipient, query)}</p>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className={'rounded-full px-3 py-1 text-xs font-medium ' + (item.status === 'FAILED' ? 'bg-red-50 text-red-800' : scheduled ? 'bg-amber-50 text-amber-800' : 'bg-mist text-pine')}>
              {item.status==='UNKNOWN'?'Needs review':item.status[0]+item.status.slice(1).toLowerCase()}
            </span>
            <time className="text-sm text-slate-600" dateTime={item.scheduledAt}>{new Date(item.scheduledAt).toLocaleString(undefined, {dateStyle:'medium', timeStyle:'short'})}</time>
          </div>
        </Link></div>)}
    </div>
    {pages > 1 && <div className="mt-5 flex justify-between text-sm">
      <button disabled={page <= 1} onClick={() => update({page:String(page-1)})}>Previous</button>
      Page {page} of {pages}
      <button disabled={page >= pages} onClick={() => update({page:String(page+1)})}>Next</button>
    </div>}
  </section>;
}
