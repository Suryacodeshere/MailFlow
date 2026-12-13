'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, X } from 'lucide-react';

type Question = { message:string; action:string; resolve:(result:boolean)=>void };
type Notice = { message:string; error:boolean };

export function ask(message:string, action='Confirm') {
  return new Promise<boolean>(resolve=>{
    window.dispatchEvent(new CustomEvent('mail-question',{detail:{message,action,resolve}}));
  });
}

export function notify(message:string,error=false) {
  window.dispatchEvent(new CustomEvent('mail-notice',{detail:{message,error}}));
}

export default function Feedback() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [question,setQuestion] = useState<Question>();
  const [notice,setNotice] = useState<Notice>();
  useEffect(()=>{
    const question = (e:Event)=>setQuestion((e as CustomEvent<Question>).detail);
    const notice = (e:Event)=>setNotice((e as CustomEvent<Notice>).detail);
    window.addEventListener('mail-question',question);
    window.addEventListener('mail-notice',notice);
    return ()=>{
      window.removeEventListener('mail-question',question);
      window.removeEventListener('mail-notice',notice);
    };
  },[]);
  useEffect(()=>{
    if (!notice) return;
    const timeout = setTimeout(()=>setNotice(undefined),5000);
    return ()=>clearTimeout(timeout);
  },[notice]);
  useEffect(()=>{ if(question) dialog.current?.showModal(); },[question]);
  function finish(result:boolean) {
    dialog.current?.close();
    question?.resolve(result);
    setQuestion(undefined);
  }
  return <>
    <dialog ref={dialog} aria-labelledby="question-label" onCancel={e=>{e.preventDefault();finish(false);}}>
      <h2 id="question-label" className="text-lg font-semibold">{question?.action}</h2>
      <p className="mt-3 break-words text-sm leading-6 text-slate-600">{question?.message}</p>
      <div className="dialog-actions">
        <button onClick={()=>finish(false)} className="btn">Go back</button>
        <button onClick={()=>finish(true)} className={/delete|cancel|discard|clear/i.test(question?.action||"")?"btn destructive":"btn primary"}>{question?.action}</button>
      </div>
    </dialog>
    {notice && <div role={notice.error?'alert':'status'} className="toast">
      {notice.error?<CircleAlert size={18}/>:<CheckCircle2 size={18}/>}
      <span className="flex-1">{notice.message}</span>
      <button aria-label="Dismiss notification" className="icon-btn" onClick={()=>setNotice(undefined)}><X size={16}/></button>
    </div>}
  </>;
}
