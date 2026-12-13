'use client';
import { useState, useEffect } from 'react';
import {PageHeader,Pager,DeliveryStatus,Empty,LoadError} from './Workspace';
import {compose} from './Sidebar';
import Skeleton from './Skeleton';
import {ask,notify} from './Feedback';
import Link from 'next/link';
import { useSearchParams, usePathname } from 'next/navigation';
import { Search, Star, Trash2 } from 'lucide-react';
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
    i % 2 ? <mark key={i}>{part}</mark> : part);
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

  return <section className="page">
    <PageHeader title={archive?'Archive':scheduled?'Scheduled':'Sent'} count={data?.total} refresh={refresh}
      description={archive?'Archived emails are hidden from their folders. Scheduled delivery continues.':scheduled?'Upcoming deliveries in your local time.':'Sent and failed messages, ordered by scheduled time.'}>
      {!archive && !query && !!data?.total && <button disabled={deleting} className="text-btn danger" onClick={clear}>
        <Trash2 size={16}/>Clear all
      </button>}
    </PageHeader>
    <div className="search-bar">
      <label className="field">
        <Search size={17}/>
        <input type="search" aria-label="Search emails" maxLength={200} placeholder="Search email" title="Search recipients, subjects or messages" value={query}
          onChange={e => update({query:e.target.value})}/>
      </label>
      <select className="field" aria-label="Sort by scheduled time" value={sort} onChange={e=>update({sort:e.target.value})}>
        <option value="asc">{scheduled?'Soonest first':'Oldest first'}</option>
        <option value="desc">{scheduled?'Latest first':'Newest first'}</option>
      </select>
    </div>
    {!!data?.items.length && <div className="bulk">
      <label><input type="checkbox" checked={selected.length===data.items.length}
        ref={el=>{if(el)el.indeterminate=selected.length>0&&selected.length<data.items.length;}}
        onChange={e=>choose(e.target.checked?data.items.map(row=>row.id):[])}/> Select page</label>
      {!!selected.length && <>
        <span className="muted">{selected.length} selected</span>
        <div className="flex flex-wrap gap-1">
          {['star','unstar',archive?'restore':'archive','delete'].map(action=><button key={action}
            className={'text-btn capitalize '+(action==='delete'?'danger':'')}
            disabled={deleting} onClick={()=>bulk(action)}>{action}</button>)}
        </div>
      </>}
    </div>}
    {error && <p role="alert" className="notice">{error}</p>}
    <div aria-live="polite" aria-busy={!current}>
      {!current ? <Skeleton/>
        : !data ? <LoadError name="emails" retry={refresh}/>
        : !data.items.length ? <Empty title={page>1?'No more messages':query?'No matches':archive?'Archive is empty':scheduled?'No scheduled emails':'No delivery history yet'}>
          {query||page>1?<button onClick={()=>update({query:''})} className="btn">Show all emails</button>
            : archive?<p>Archive a message from Scheduled or Sent.</p>:<button onClick={compose} className="btn">Compose an email</button>}
        </Empty>
        : data.items.map(item=><div key={item.id} className="mail-row">
          <input type="checkbox" aria-label={'Select '+item.subject+' for '+item.recipient} checked={selected.includes(item.id)}
            onChange={e=>choose(e.target.checked?[...selected,item.id]:selected.filter(id=>id!==item.id))}/>
          <Link href={'/email/'+item.id} prefetch={false}>
            <div className="min-w-0">
              <p className="truncate font-semibold">{item.starred && <Star className="inline mr-2 text-pine" fill="currentColor" size={14}/>}{highlight(item.subject,query)}</p>
              <p className="truncate muted">{highlight(item.recipient,query)}</p>
            </div>
            <DeliveryStatus status={item.status}/>
            <time dateTime={item.scheduledAt}>{new Date(item.scheduledAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</time>
          </Link>
        </div>)}
    </div>
    <Pager page={page} pages={pages} change={n=>update({page:String(n)})}/>
  </section>;
}
