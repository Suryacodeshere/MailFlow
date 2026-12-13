'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Clock3, Mail, RefreshCw, Send, X } from 'lucide-react';
import {pending, status, templates, type Session, type TestMail} from './demoModel';


async function api(payload?:object,signal?:AbortSignal){
  const response=await fetch('/api/guest',{
    method:payload?'POST':'GET',cache:'no-store',signal,
    headers:{'Content-Type':'application/json'},body:payload?JSON.stringify(payload):undefined,
  });
  const data=await response.json().catch(()=>null);
  if(!response.ok || !data)throw Error(data?.error || 'Couldn’t reach the test inbox. Try again.');
  return data;
}
const message=(error:unknown)=>error instanceof Error?error.message:'Please try again.';

export default function Demo(){
  const [session,setSession]=useState<Session>();
  const [now,setNow]=useState(0);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const [subject,setSubject]=useState(templates[0].subject);
  const [body,setBody]=useState(templates[0].body);
  const [selected,select]=useState<string>();
  const inbox=useRef<HTMLDivElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const request=useRef({key:'',id:''});
  const [slow,setSlow]=useState(false);
  const items=session?.items ?? [];
  const active=items.some(pending);
  const expired=!!session && now>=session.expiresAt;
  const remaining=session ? session.limit-items.length : 0;
  const preview=items.find(m=>m.id===selected);

  useEffect(()=>{
    const ctrl=new AbortController();
    const timeout=setTimeout(()=>setSlow(true),4500);
    async function connect(){
      try{
        await api({action:'open'},ctrl.signal);
        const data:Session=await api(undefined,ctrl.signal);
        if(!ctrl.signal.aborted){setSession(data);setNow(data.serverTime);setError('');}
      }catch(e){if(!ctrl.signal.aborted)setError(message(e));}
      finally{clearTimeout(timeout);if(!ctrl.signal.aborted){setLoading(false);setSlow(false);}}
    }
    void connect();
    return ()=>{ctrl.abort();clearTimeout(timeout);};
  },[refresh]);

  useEffect(()=>{
    if(!session || expired)return;
    const offset=session.serverTime-Date.now();
    const timer=setInterval(()=>setNow(Date.now()+offset),1000);
    return ()=>clearInterval(timer);
  },[session,expired]);

  useEffect(()=>{
    if(!active || saving || loading || expired)return;
    const ctrl=new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    async function poll(){
      try{
        const data:Session=await api(undefined,ctrl.signal);
        if(!ctrl.signal.aborted){
          setSession(data);setNow(data.serverTime);setError('');
          if(!data.items.some(pending))return;
        }
      }catch{if(!ctrl.signal.aborted)setError('Connection interrupted. Checking again…');}
      if(!ctrl.signal.aborted)timer=setTimeout(poll,3500);
    }
    timer=setTimeout(poll,2500);
    return ()=>{clearTimeout(timer);ctrl.abort();};
  },[active,saving,loading,expired]);

  function retry(){
    setLoading(true);setError('');setSession(undefined);setRefresh(n=>n+1);
  }
  async function schedule(delay:number){
    if(saving||remaining<1||expired)return;
    const key=JSON.stringify([subject,body,delay]);
    if(request.current.key!==key)request.current={key,id:crypto.randomUUID()};
    setSaving(true);setError('');
    try {
      const data:Session=await api({action:'schedule',requestId:request.current.id,subject,body,delay});
      request.current.key='';
      if(matchMedia('(max-width:720px)').matches)requestAnimationFrame(()=>inbox.current?.scrollIntoView({block:'nearest'}));
      setSession(data);setNow(data.serverTime);
    }catch(e){setError(message(e));}
    finally{setSaving(false);}
  }
  function inspect(m:TestMail){
    select(m.id);
    dialog.current?.showModal();
  }

  const disabled=!session||expired||!remaining||saving||loading||!subject.trim()||!body.trim();
  return <>
    <section className="guest-panel">
      <div className="guest-grid">
        <div className="compose-demo">
          <h2>New message</h2>
          <label>Template
            <select defaultValue="0" disabled={saving} onChange={e=>{
              const item=templates[Number(e.target.value)];
              setSubject(item.subject);setBody(item.body);
            }}>{templates.map((t,i)=><option value={i} key={t.subject}>{t.subject}</option>)}</select>
          </label>
          <label>Subject<input maxLength={100} value={subject} onChange={e=>setSubject(e.target.value)} disabled={saving}/></label>
          <label>Message<textarea rows={7} maxLength={800} value={body} onChange={e=>setBody(e.target.value)} disabled={saving}/></label>
          <div className="test-actions">
            <button className="btn primary" disabled={disabled} onClick={()=>schedule(30)}><Send size={15}/>Send in 30 sec</button>
            <button className="btn" disabled={disabled} onClick={()=>schedule(60)}><Clock3 size={15}/>Send in 1 min</button>
          </div>
        </div>
        <div className="test-inbox" ref={inbox}>
          <div className="guest-head"><h2>Test inbox</h2>
            <small>{expired?'Expired':session?remaining+' of '+session.limit+' tests left':'Guest session'}</small>
          </div>
          <div role="status" className="guest-status">
            {expired ? <>Your session has ended. <button onClick={retry}>Start a new demo</button></> :
              loading ? (slow?'Waking the free server. This can take about a minute.':'Connecting to the scheduler…') :
              saving ? 'Scheduling…' : error ? <>{error} <button onClick={retry}><RefreshCw size={13}/> Refresh</button></> :
              !remaining ? 'All five tests used. You can still view your messages.' :
              active ? 'Scheduled. This inbox updates automatically.' :
              items[0]?.status==='SENT' ? 'Ethereal captured your message. Open it below.' : ''}
          </div>
          {!expired && items.map(m=><button key={m.id} className="test-row" data-status={m.status} onClick={()=>inspect(m)}>
            {m.status==='SENT'?<CheckCircle2 size={19}/>:<Mail size={19}/>}
            <span><strong>{m.subject}</strong><small>{status(m,now)}</small></span>
            <ArrowUpRight size={17}/>
          </button>)}
          {!items.length && !expired && <div className="test-empty"><Mail size={28}/><p>Follow your countdown here, then open the captured email.</p></div>}
          <p className="privacy">Use fictional details. MailFlow removes guest records after 30 minutes while the service is running. Ethereal may retain its own copy.</p>
        </div>
      </div>
    </section>
    <dialog ref={dialog} className="test-dialog" aria-label="Test email preview">
      <button aria-label="Close preview" className="dismiss icon-btn" onClick={()=>dialog.current?.close()}><X size={20}/></button>
      {preview && !expired ? <>
        <strong>{status(preview,now)}</strong>
        <h2>{preview.subject}</h2>
        <small>To inbox@example.invalid · Ethereal test inbox</small>
        <p>{preview.body}</p>
        {preview.sentAt && <small>Captured at {new Date(preview.sentAt).toLocaleTimeString()}</small>}
        {preview.preview?.startsWith('https://ethereal.email/message/') &&
          <a href={preview.preview} target="_blank" rel="noopener noreferrer">Open original in Ethereal <ArrowUpRight size={15}/></a>}
      </> : 'This test is no longer available.'}
    </dialog>
  </>;
}
