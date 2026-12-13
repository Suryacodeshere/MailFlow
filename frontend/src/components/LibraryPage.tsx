'use client';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { type Draft,type Template,library } from './composerStorage';
import { ask,notify } from './Feedback';
import { compose } from './Sidebar';
import {PageHeader,Empty} from './Workspace';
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
  if(error)return <p className="notice" role="alert">Browser storage is unavailable.</p>;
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
  return <section className="page">
    <PageHeader title={templates?'Templates':'Drafts'} count={templates?items.length:undefined}
      description={templates?'Reuse subjects and messages saved in this browser.':'Your latest unsent message is saved on this device.'}/>
    {templates?items.map(item=><article key={item.name} className="library-row">
      <div><h2>{item.name}</h2><p>{item.subject}</p></div>
      <button className="btn" onClick={()=>change(item,true)}>Use template</button>
      <button className="text-btn danger" onClick={()=>change(item)}>Delete</button>
    </article>):draft && <article className="library-row">
      <div><h2>{draft.subject||'Untitled email'}</h2>
        <p>{[...draft.to,draft.inputValue].filter(Boolean).join(', ')||'No recipients yet'}</p>
      </div>
      <button className="btn primary" onClick={compose}>Continue editing</button>
      <button className="text-btn danger" onClick={()=>change()}>Discard draft</button>
    </article>}
    {(templates?!items.length:!draft)&&<Empty title={templates?'No templates yet':'No saved draft'}>
      <p>{templates?'Open Templates in the composer to save a message for later.':'Start writing and your draft will appear here.'}</p>
      <button onClick={compose} className="btn">Compose an email</button>
    </Empty>}
  </section>;
}
