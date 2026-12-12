'use client';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { type Draft,type Template,library } from './composerStorage';
import { ask,notify } from './Feedback';
import { compose } from './Sidebar';
import Skeleton from './Skeleton';

export default function LibraryPage({templates=false}:{templates?:boolean}) {
  const {data}=useSession();
  const email=data?.user?.email;
  const [state,setState]=useState<{email:string;draft?:Draft;items:Template[]}>();
  const [error,setError]=useState(false);
  useEffect(()=>{
    if(!email)return;
    const store=library(email);
    let active=true;
    async function read() {
      try {
        const [draft,items]=await Promise.all([store.read('draft'),store.read('templates')]);
        if(active){setState({email:email!,draft,items:items||[]});setError(false);}
      } catch {if(active)setError(true);}
    }
    void read();
    window.addEventListener('mail-refresh',read);
    window.addEventListener('focus',read);
    return ()=>{active=false;window.removeEventListener('mail-refresh',read);window.removeEventListener('focus',read);};
  },[email]);
  if(error)return <p role="alert">Browser storage is unavailable.</p>;
  if(!email||!state||state.email!==email)return <Skeleton/>;
  const store=library(email);
  const {draft,items}=state;
  async function change(item?:Template,use=false) {
    try {
      if(use&&item){
        const latest=await store.read('draft');
        if(latest && !await ask('Replace the draft subject and message? Recipients and delivery settings will stay the same.','Use template'))return;
        await store.save('draft',{campaignName:'',to:[],inputValue:'',delayBetween:'',hourlyLimit:'',scheduledAt:null,imagePreview:null,variables:{},...latest,subject:item.subject,body:item.body,submission:null});
        compose();
        return;
      }
      if(!await ask(item?'Remove this saved template?':'Discard the draft and recipient list?',item?'Delete template':'Discard draft'))return;
      if(item)await store.save('templates',items.filter(t=>t.name!==item.name));
      else await store.save('draft',null);
      window.dispatchEvent(new Event('mail-refresh'));
      notify(item?'Template deleted.':'Draft discarded.');
    }catch{notify('Could not update local storage.',true);}
  }
  return <section className="mx-auto max-w-5xl">
    <h1 className="text-3xl font-semibold tracking-tight">{templates?'Templates':'Drafts'}</h1>
    <p className="my-4 text-sm text-slate-600">{templates?'Reuse a saved subject and message. Save new templates in Compose.':'Your latest unsent message is saved on this device.'}</p>
    {templates?items.map(item=><article key={item.name} className="mb-3 flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm">
      <div className="min-w-0 flex-1"><h2 className="truncate font-semibold">{item.name}</h2><p className="truncate text-slate-600">{item.subject}</p></div>
      <button className="font-semibold text-pine" onClick={()=>change(item,true)}>Use template</button>
      <button className="text-red-700" onClick={()=>change(item)}>Delete</button>
    </article>):draft && <article className="rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="break-words text-lg font-semibold">{draft.subject||'Untitled email'}</h2>
      <p className="my-3 truncate text-sm text-slate-600">{[...draft.to,draft.inputValue].filter(Boolean).join(', ')||'No recipients yet'}</p>
      <button className="mr-5 rounded-lg bg-pine px-4 py-2 text-sm text-white" onClick={compose}>Continue editing</button>
      <button className="text-sm text-red-700" onClick={()=>change()}>Discard draft</button>
    </article>}
    {(templates?!items.length:!draft)&&<div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
      <p>{templates?'No templates saved':'No saved draft'}</p>
      <button onClick={compose} className="mt-4 font-semibold text-pine">Compose an email</button>
    </div>}
  </section>;
}
