'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Archive, ChartColumn, Clock, FilePenLine, Files, LayoutDashboard, LogOut, PenLine, Search, Send } from 'lucide-react';
import { useSession, signOut } from 'next-auth/react';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import Brand from './Brand';
import { ask, notify } from './Feedback';

const ComposeModal = dynamic(() => import('./ComposeModal'));
const links = [
  {path:'/dashboard', label:'Overview', Icon:LayoutDashboard},
  {path:'/dashboard/scheduled', label:'Scheduled', Icon:Clock},
  {path:'/dashboard/campaigns', label:'Campaigns', Icon:ChartColumn},
  {path:'/dashboard/sent', label:'Sent', Icon:Send},
  {path:'/dashboard/drafts', label:'Drafts', Icon:FilePenLine},
  {path:'/dashboard/templates', label:'Templates', Icon:Files},
  {path:'/dashboard/archive', label:'Archive', Icon:Archive},
];

export function compose() { window.dispatchEvent(new Event('mail-compose')); }

function appearance(theme:string){
  const dark = theme==='dark'||(theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark?'dark':'light';
  try {localStorage.setItem('mailflow-theme',theme);} catch {}
}

export default function Sidebar() {
  const {data}=useSession();
  const path=usePathname();
  const router=useRouter();
  const [open,setOpen]=useState(false);
  const [connected,setConnected]=useState<boolean>();
  const [query,setQuery]=useState('');
  const [active,setActive]=useState(0);
  const palette=useRef<HTMLDialogElement>(null);
  const theme=useRef<HTMLSelectElement>(null);
  const actions=[{label:'Compose',Icon:PenLine,run:compose},...links.map(link=>({...link,run:()=>router.push(link.path)}))]
    .filter(action=>action.label.toLowerCase().includes(query.trim().toLowerCase()));

  function show() {
    if(document.querySelector('dialog[open]')) return;
    setQuery('');setActive(0);
    palette.current?.showModal();
  }

  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    fetch('/api/mail/profile',{signal}).then(r=>r.json()).then(profile=>setConnected(profile.slackConnected)).catch(()=>{});
    const slack = new URLSearchParams(window.location.search).get('slack');
    if (slack) notify(slack==='success'?'Slack connected.':'Slack connection failed.',slack!=='success');
    window.addEventListener('mail-compose',()=>setOpen(true),{signal});
    window.addEventListener('keydown',event=>{
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
        event.preventDefault();
        if(palette.current?.open) palette.current.close(); else show();
      }
    },{signal});
    let initial='system';
    try {initial=localStorage.getItem('mailflow-theme')||initial;}catch{}
    if(theme.current) theme.current.value=initial;
    appearance(initial);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{
      if(theme.current?.value==='system') appearance('system');
    },{signal});
    return ()=>controller.abort();
  },[]);

  async function disconnect() {
    if (!await ask('Stop sending rate limit alerts to Slack?','Disconnect Slack')) return;
    try {
      const response = await fetch('/api/mail/slack/disconnect',{method:'POST'});
      if (!response.ok) throw new Error();
      setConnected(false);
      notify('Slack disconnected.');
    } catch { notify('Could not disconnect Slack.',true); }
  }
  return <aside className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white p-4 md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:flex-col md:flex-nowrap md:items-stretch md:justify-start md:overflow-auto md:border-r md:p-5">
    <Brand/>
    <button onClick={compose} className="flex items-center justify-center gap-2 rounded-xl bg-pine px-4 py-3 text-sm font-semibold text-white hover:bg-ink md:mt-4">
      <PenLine size={17}/>Compose
    </button>
    <button onClick={show} aria-label="Open commands" className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs text-slate-600 hover:bg-mist">
      <Search size={16}/><span className="hidden md:inline">Commands</span><kbd className="ml-auto hidden md:block">Ctrl K</kbd>
    </button>
    <nav className="grid w-full grid-cols-4 gap-1 text-[11px] sm:text-sm md:flex md:flex-col">
      {links.map(({path:href,label,Icon})=><Link key={href} href={href} aria-current={path===href?'page':undefined}
        className="flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 font-medium text-slate-600 hover:bg-slate-50 aria-[current=page]:bg-mist aria-[current=page]:text-pine md:flex-row md:justify-start md:gap-3 md:p-3">
        <Icon size={17}/>{label}</Link>)}
    </nav>
    <div className="flex w-full flex-wrap items-center gap-3 text-xs md:mt-auto md:flex-col md:items-start md:gap-4 md:border-t md:border-slate-200 md:pt-4 md:text-sm">
      <select aria-label="Theme" ref={theme} onChange={e=>appearance(e.target.value)} className="rounded-lg border border-slate-200 bg-white p-2">
        <option value="system">System theme</option><option value="light">Light</option><option value="dark">Dark</option>
      </select>
      <span className="hidden max-w-full truncate md:block">{data?.user?.email}</span>
      {connected !== undefined && (connected?<button className="text-pine" onClick={disconnect}>Disconnect Slack</button>:
        <form action="/api/mail/slack/auth" method="get"><button className="text-pine">Connect Slack</button></form>)}
      <button className="flex items-center gap-2 text-slate-600" onClick={()=>signOut({callbackUrl:'/'})}><LogOut size={16}/>Sign out</button>
    </div>
    <dialog ref={palette} aria-label="Commands" className="m-auto w-[min(92vw,480px)] rounded-2xl bg-white p-3 text-ink shadow-xl backdrop:bg-black/40"
      onKeyDown={e=>{
        if (!actions.length) return;
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
          e.preventDefault();setActive((active+(e.key==='ArrowDown'?1:-1)+actions.length)%actions.length);
        }else if(e.key==='Enter' && e.target instanceof HTMLInputElement){
          e.preventDefault();palette.current?.close();actions[active]?.run();
        }
      }}>
      <input type="search" aria-label="Find command" value={query} onChange={e=>{setQuery(e.target.value);setActive(0);}} placeholder="Find a page or action…" className="mb-2 w-full rounded-xl bg-slate-50 p-3"/>
      {actions.map(({Icon,label,run},index)=><button key={label} onClick={()=>{palette.current?.close();run();}} className={'flex w-full items-center gap-3 rounded-lg p-3 text-sm hover:bg-mist '+(active===index?'bg-mist text-pine':'')}><Icon size={16}/>{label}</button>)}
      {!actions.length && <p className="p-4 text-sm">No commands found.</p>}
      <button className="w-full p-2 text-right text-xs text-slate-500" onClick={()=>palette.current?.close()}>Close · Esc</button>
    </dialog>
    {open && <ComposeModal onClose={()=>{setOpen(false);window.dispatchEvent(new Event('mail-refresh'));}} onSent={warning=>notify(warning||'Email queued for delivery.',!!warning)}/>}
  </aside>;
}
