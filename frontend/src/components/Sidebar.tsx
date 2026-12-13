'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Menu, Settings2, X, Archive, ChartColumn, Clock, FilePenLine, Files, LayoutDashboard, LogOut, PenLine, Search, Send } from 'lucide-react';
import { useSession, signOut } from 'next-auth/react';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import Appearance from './Appearance';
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

export default function Sidebar() {
  const {data}=useSession();
  const path=usePathname();
  const router=useRouter();
  const [open,setOpen]=useState(false);
  const [connected,setConnected]=useState<boolean>();
  const [query,setQuery]=useState('');
  const [active,setActive]=useState(0);
  const palette=useRef<HTMLDialogElement>(null);
  const drawer=useRef<HTMLDialogElement>(null);
  const settings=useRef<HTMLDialogElement>(null);
  const account=data?.user;
  const name=account?.name||account?.email||'Account';
  useEffect(()=>{
    if(palette.current?.open)palette.current.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
  },[active]);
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

  const navigation=<>
    <button onClick={()=>{drawer.current?.close();show();}} className="jump" aria-label="Open commands">
      <Search size={17}/>Jump to…<kbd>Ctrl K</kbd>
    </button>
    <nav aria-label="Workspace">
      {links.map(({path:href,label,Icon})=><Link key={href} href={href} aria-current={path===href?'page':undefined}
        onClick={()=>drawer.current?.close()}>
        <Icon size={18}/>{label}
      </Link>)}
    </nav>
    <button className="account" aria-label="Account settings" onClick={()=>{drawer.current?.close();settings.current?.showModal();}}>
      <span>{name[0].toUpperCase()}</span>
      <span className="min-w-0 flex-1 truncate">{name}</span><Settings2 size={18}/>
    </button>
  </>;
  return <>
    <aside className="sidebar">
      <button className="icon-btn mobile-nav" aria-label="Open navigation" onClick={()=>drawer.current?.showModal()}><Menu size={22}/></button>
      <Link href="/dashboard" className="home-link"><Brand/></Link>
      <button onClick={compose} className="btn primary compose-action"><PenLine size={17}/>Compose</button>
      <div className="rail">{navigation}</div>
    </aside>
    <dialog className="drawer" ref={drawer} aria-label="Navigation">
      <div className="flex items-center justify-between mb-5"><Brand/>
        <button className="icon-btn" onClick={()=>drawer.current?.close()} aria-label="Close navigation"><X size={19}/></button>
      </div>
      <div className="rail">{navigation}</div>
    </dialog>
    <dialog ref={settings} aria-label="Account settings">
      <div className="flex items-center justify-between mb-2">
        <h2>Account settings</h2>
        <button className="icon-btn" aria-label="Close settings" onClick={()=>settings.current?.close()}><X size={18}/></button>
      </div>
      <p className="muted break-all mb-5">{account?.email}</p>
      <Appearance/>
      {connected!==undefined && <div className="flex items-center justify-between gap-2 my-5">
        <span>Rate limit alerts</span>
        {connected?<button className="btn" onClick={()=>{settings.current?.close();void disconnect();}}>Disconnect Slack</button>:
          <form action="/api/mail/slack/auth" method="get"><button className="btn">Connect Slack</button></form>}
      </div>}
      <div className="border-t border-slate-200 mt-5 pt-4"><button className="text-btn danger" onClick={()=>signOut({callbackUrl:'/'})}><LogOut size={16}/>Sign out</button></div>
    </dialog>
    <dialog ref={palette} aria-label="Commands" className="palette"
      onKeyDown={e=>{
        if (!actions.length) return;
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){
          e.preventDefault();setActive((active+(e.key==='ArrowDown'?1:-1)+actions.length)%actions.length);
        }else if(e.key==='Enter' && e.target instanceof HTMLInputElement){
          e.preventDefault();palette.current?.close();actions[active]?.run();
        }
      }}>
      <div className="flex gap-3 items-center border-b border-slate-200 p-3 mb-1"><Search size={18}/>
        <input role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="command-results" aria-activedescendant={actions.length?'cmd-'+active:undefined} type="search" className="flex-1" aria-label="Find command" value={query} onChange={e=>{setQuery(e.target.value);setActive(0);}} placeholder="Find a page or action…"/>
        <button className="text-btn muted" onClick={()=>palette.current?.close()} aria-label="Close commands">Esc</button>
      </div>
      <div role="listbox" id="command-results" aria-label="Commands">
      {actions.map(({Icon,label,run},index)=><button role="option" aria-selected={active===index} id={'cmd-'+index} key={label} onClick={()=>{palette.current?.close();run();}}
        aria-current={active===index} onMouseMove={()=>setActive(index)} className="jump"><Icon size={17}/>{label}</button>)}
      </div>
      {!actions.length && <p className="muted p-5">No commands found.</p>}
    </dialog>
    {open && <ComposeModal onClose={()=>{setOpen(false);window.dispatchEvent(new Event('mail-refresh'));}} onSent={warning=>notify(warning||'Email queued for delivery.',!!warning)}/>}
  </>;
}
