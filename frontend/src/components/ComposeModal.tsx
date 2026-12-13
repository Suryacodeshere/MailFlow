'use client';
import React, { useState, KeyboardEvent, useRef, useEffect, useMemo } from 'react';
import { X, Clock, ImagePlus, Trash2, Upload } from 'lucide-react';
import {format} from 'date-fns';
import Papa from 'papaparse';
import { useSession } from 'next-auth/react';
import axios from 'axios';

import { cleanMessage, library, readContacts, usedVariables, validEmail, type Draft, type Submission, type Template, type Variables } from './composerStorage';
import FormattingToolbar from './FormattingToolbar';
import {ask} from './Feedback';
import MessagePreview from './MessagePreview';
import TemplateMenu from './TemplateMenu';

type Props = { onClose: () => void; onSent: (warning?: string) => void };
type Restored = { draft?: Draft; templates: Template[]; unavailable?: boolean };

export default function ComposeModal(props: Props) {
  const {data} = useSession();
  const account = data?.user?.email;
  return account ? <LoadComposer key={account} account={account} {...props}/> : null;
}

function LoadComposer({account,...props}: Props & {account: string}) {
  const store = useMemo(() => library(account), [account]);
  const [initial,setInitial] = useState<Restored>();
  useEffect(() => {
    let active = true;
    Promise.all([store.read('draft'), store.read('templates')])
      .then(([draft,templates]) => { if (active) setInitial({draft,templates:templates || []}); })
      .catch(() => { if (active) setInitial({templates:[], unavailable:true}); });
    return () => { active = false; };
  }, [store]);
  if (!initial) return <p role="status">Opening draft…</p>;
  return <Editor {...props} {...initial} store={store} account={account}/>;
}

function Editor({ onClose, onSent, account, store, draft, templates, unavailable }: Props & Restored & {
  account: string; store: ReturnType<typeof library>;
}) {
  const [campaignName, setCampaignName] = useState(draft?.campaignName || '');
  const submission = useRef<Submission | null>(draft?.submission || null);
  const sending = useRef(false);
  const [subject, setSubject] = useState(draft?.subject || '');
  const [body, setBody] = useState(() => cleanMessage(draft?.body || ''));
  const [to, setTo] = useState<string[]>(draft?.to || []);
  const [inputValue, setInputValue] = useState(draft?.inputValue || '');
  const [delayBetween, setDelayBetween] = useState(draft?.delayBetween || '');
  const [hourlyLimit, setHourlyLimit] = useState(draft?.hourlyLimit || '');
  const [scheduledAt, setScheduledAt] = useState<Date | null>(draft?.scheduledAt || null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(draft?.imagePreview || null);
  const [error, setError] = useState<string | null>(null);
  const [csvCount, setCsvCount] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [variables,setVariables] = useState<Variables>(draft?.variables || {});
  const [preview,setPreview] = useState(false);
  const [expanded,setExpanded] = useState(false);
  const [closing,setClosing] = useState(false);
  const [saved,setSaved] = useState<{draft:Draft; label:string}>();
  const subjectInput = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<'subject'|'message'>('message');
  const editor = useRef<HTMLDivElement>(null);
  const finished = useRef(false);
  const current = useMemo<Draft>(() => ({
    subject, body, campaignName, to, inputValue, delayBetween, hourlyLimit, scheduledAt, imagePreview, variables,
  }),[subject, body, campaignName, to, inputValue, delayBetween, hourlyLimit, scheduledAt, imagePreview, variables]);
  const hasDraft = !!(subject || body || campaignName || to.length || inputValue || delayBetween || hourlyLimit || scheduledAt || imagePreview);

  useEffect(() => {
    if (unavailable) return;
    let active = true;
    const save = () => {
      if (finished.current || sending.current) return;
      store.save('draft',hasDraft ? {...current,submission:submission.current} : null)
        .then(()=>{ if (active) setSaved({draft:current,label:hasDraft ? 'Draft saved on this device' : 'Autosave on this device'}); })
        .catch(()=>{ if (active) setSaved({draft:current,label:'Draft could not be saved'}); });
    };
    const timer = setTimeout(save,450);
    window.addEventListener('pagehide',save);
    return () => { active = false; clearTimeout(timer); window.removeEventListener('pagehide',save); };
  },[current,hasDraft,store,unavailable]);

  async function close(discard = false) {
    if (sending.current || finished.current) return;
    if (discard && hasDraft && !await ask('Discard this draft and its recipient list?', 'Discard draft')) return;
    finished.current = true;
    setClosing(true);
    try {
      if (unavailable && !discard && hasDraft) throw new Error();
      if (!unavailable) await store.save('draft',discard || !hasDraft ? null : {...current, submission:submission.current});
      onClose();
    } catch {
      finished.current = false;
      setClosing(false);
      setError('Browser storage unavailable. Keep editing or discard your draft.');
    }
  }

  const addresses = useMemo(() => [...new Set([...to, inputValue.trim()].filter(Boolean))], [to,inputValue]);
  const fields = useMemo(() => [...new Set(['email', ...Object.values(variables).flatMap(row=>Object.keys(row))])], [variables]);
  const mergedBody = () => cleanMessage(body) + (imagePreview ? '<img alt="Inline image" style="max-width:100%" src="' + imagePreview + '">' : '');

  function insertField(field: string) {
    const token = '{{' + field + '}}';
    const input = subjectInput.current;
    if (target === 'subject' && input) {
      input.focus();
      const start = input.selectionStart ?? subject.length;
      const end = input.selectionEnd ?? start;
      if (subject.length - end + start + token.length > 500) return setError('The subject can have up to 500 characters.');
      input.setRangeText(token, start, end, 'end');
      setSubject(input.value);
    } else {
      editor.current?.focus();
      document.execCommand('insertText', false, token);
    }
  }

  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (editor.current) editor.current.innerHTML = cleanMessage(draft?.body || '');
    element?.showModal();
    element?.querySelector<HTMLInputElement>('#recipients')?.focus();
    return () => element?.close();
  }, [draft]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      e.target.value = '';
      if (file.size > 1000000) return setError('Choose a CSV up to 1 MB.');
      Papa.parse<string[]>(file, {
        skipEmptyLines: 'greedy',
        complete: ({data, errors}) => {
          try {
            if (errors.some(error => error.code !== 'UndetectableDelimiter')) throw new Error('Check the CSV formatting.');
            const imported = readContacts(data);
            const unique = [...new Set([...to, ...Object.keys(imported)])];
            if (unique.length > 1000) throw new Error('Use up to 1,000 recipients in a campaign.');
            setError(null);
            setVariables({...variables, ...imported});
            setCsvCount(unique.length - to.length);
            setTo(unique);
          } catch (error) { setError((error as Error).message); }
        },
        error: () => setError('Could not read this CSV.'),
      });
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2000000 || !/^image\/(png|jpeg|gif|webp)$/.test(file.type)) {
        setError('Choose a PNG, JPEG, GIF or WebP image up to 2 MB.');
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => setError('Could not read this image.');
      reader.onload = () => {
        setImagePreview(reader.result as string);

      };
      reader.readAsDataURL(file);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const val = inputValue.trim().replace(',', '');
      if (val && !validEmail.test(val)) return setError('Enter a valid email address.');
      if (val && to.includes(val)) { setInputValue(''); return; }
      if (val) {
        setError(null);
        setTo([...to, val]);
        setInputValue('');
      }
    }
  };

  const removeTag = (indexToRemove: number) => {
    const remaining = {...variables};
    delete remaining[to[indexToRemove]];
    setVariables(remaining);
    setTo(to.filter((_, index) => index !== indexToRemove));
  };

  const handleSend = async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      setIsScheduling(true);
      setError(null);

      const finalRecipients = addresses;
      if (inputValue.trim()) {
        setTo(finalRecipients);
        setInputValue('');
      }

      if (finalRecipients.length === 0) {
        setError('Please enter at least one recipient email address.');
        setIsScheduling(false);
        return;
      }

      if (finalRecipients.length > 1000 || finalRecipients.some(email => !validEmail.test(email))) {
        return setError('Enter up to 1,000 valid email addresses.');
      }
      if (!subject.trim() || (!body.replace(/<[^>]*>/g, '').trim() && !imagePreview)) {
        return setError('Add a subject and a message.');
      }
      if (![delayBetween, hourlyLimit].every(value => Number.isInteger(Number(value))) || Number(delayBetween) > 86400 || Number(hourlyLimit) > 100000) {
        return setError('Use whole numbers up to 86,400 seconds and 100,000 per hour.');
      }
      if (scheduledAt && !(scheduledAt.getTime() > Date.now())) return setError('Choose a future date and time.');
      const finalBody = mergedBody();
      const payload = {
        campaignName,
        subject,
        body: finalBody,
        recipients: finalRecipients,
        variables: usedVariables(variables,subject,body),
        delayBetween: Number(delayBetween),
        hourlyLimit: Number(hourlyLimit),
        scheduledAt: scheduledAt?.toISOString()
      };
      const bytes = new TextEncoder().encode(JSON.stringify(payload));
      if (bytes.length > 4 * 1024 * 1024 - 100) return setError('This batch exceeds 4 MB. Reduce the image or CSV size.');
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hash = Array.from(new Uint8Array(digest)).join('-');
      if (submission.current?.hash !== hash) submission.current = { hash, requestId: crypto.randomUUID() };
      if (!unavailable) {
        await store.save('draft',{...current, to:finalRecipients, inputValue:'', submission:submission.current})
          .catch(()=>setSaved({draft:current,label:'Draft could not be saved'}));
      }
      await axios.post('/api/mail/schedule', { ...payload, requestId: submission.current.requestId });
      finished.current = true;
      let warning: string | undefined;
      if (!unavailable) {
        try { await store.save('draft',null); }
        catch { warning = 'Email queued, but the saved draft could not be removed.'; }
      }
      onSent(warning);
      onClose();
    } catch (error) {
      setError((axios.isAxiosError(error) && error.response?.data?.error) || 'Could not confirm delivery. Check your mailbox before retrying.');
    } finally {
      sending.current = false;
      setIsScheduling(false);
    }
  };

  return <dialog ref={dialog} aria-label="Compose email" className="composer" onCancel={e=>{if(e.target===e.currentTarget){e.preventDefault();void close();}}}>
    <header>
      <div className="min-w-0">
        <h2>New email</h2>
        <p className="truncate muted text-xs">From {account}</p>
      </div>
      <span className="save-status" role="status">{unavailable?'Autosave unavailable':saved?.draft===current?saved.label:hasDraft?'Saving draft…':'Autosave on this device'}</span>
      <button className="icon-btn" aria-label="Close composer" disabled={isScheduling||closing} onClick={()=>close()}><X size={20}/></button>
    </header>
    {error && <div role="alert" className="notice"><span className="flex-1">{error}</span>
      <button className="icon-btn" aria-label="Dismiss error" onClick={()=>setError(null)}><X size={16}/></button>
    </div>}
    {scheduledAt && <p className="mobile-time">Scheduled for {scheduledAt.toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</p>}
    <div className="compose-scroll" inert={isScheduling||closing}>
      <div className="writing">
        <div className="address-line address-to">
          <label htmlFor="recipients">To</label>
          <div className="recipients">
            {(expanded?to:to.slice(0,3)).map((email,idx)=><span key={email}>{email}
              <button aria-label={'Remove '+email} onClick={()=>removeTag(idx)}><X size={14}/></button>
            </span>)}
            {to.length>3 && <button className="inline-link" onClick={()=>setExpanded(!expanded)}>{expanded?'Show fewer':'+'+(to.length-3)+' more'}</button>}
            <input id="recipients" aria-label="Recipients" inputMode="email" placeholder={to.length?'Add another':'Email address'}
              value={inputValue} onChange={e=>setInputValue(e.target.value)} onKeyDown={handleKeyDown}/>
          </div>
          <button className="text-btn" title="Import up to 1,000 addresses from a CSV (1 MB)" onClick={()=>fileInputRef.current?.click()}><Upload size={15}/>Import CSV</button>
          <input type="file" accept=".csv" hidden ref={fileInputRef} onChange={handleFileUpload}/>
        </div>
        {csvCount!==null && <p className="muted text-xs pt-2" role="status">{csvCount} new recipients imported</p>}
        <label className="address-line">Subject
          <input ref={subjectInput} onFocus={()=>setTarget('subject')} aria-label="Subject" maxLength={500}
            placeholder="Add a subject" value={subject} onChange={e=>setSubject(e.target.value)}/>
        </label>
        <FormattingToolbar editor={editor}/>
        <div ref={editor} className="message-editor" onFocus={()=>setTarget('message')} contentEditable
          onPaste={e=>{
            e.preventDefault();
            const html=e.clipboardData.getData('text/html');
            if(html)document.execCommand('insertHTML',false,cleanMessage(html));
            else document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));
          }}
          role="textbox" aria-label="Message" aria-multiline="true" data-placeholder="Write your message…"
          onInput={e=>setBody(e.currentTarget.innerHTML)}/>
        {imagePreview && <div className="attachment">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imagePreview} alt="Inline attachment"/>
          <button className="text-btn danger" onClick={()=>setImagePreview(null)}>Remove image</button>
        </div>}
        <div className="insert-fields">
          <button className="text-btn" onClick={()=>imageInputRef.current?.click()} aria-label="Add inline image"><ImagePlus size={17}/>Image</button>
          <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden ref={imageInputRef} onChange={handleImageUpload}/>
          <span>Insert into {target}</span>
          {fields.map(field=><button key={field} onMouseDown={e=>e.preventDefault()} onClick={()=>insertField(field)}
            className="merge-field">{'{{'+field+'}}'}</button>)}
        </div>
        {!unavailable && <TemplateMenu store={store} initial={templates} subject={subject} body={body}
          apply={item=>{
            const html=cleanMessage(item.body);
            setSubject(item.subject);setBody(html);
            if(editor.current)editor.current.innerHTML=html;
          }}/>}
      </div>
      <section className="delivery">
        <h3>Delivery</h3>
        <div className="timing">
          <button aria-pressed={!scheduledAt} onClick={()=>setScheduledAt(null)}>Now</button>
          <button aria-pressed={!!scheduledAt} aria-label="Choose delivery time" onClick={()=>setShowDatePicker(true)}>
            <Clock size={15}/>{scheduledAt?'Edit time':'Send later'}
          </button>
        </div>
        {scheduledAt && <div className="scheduled-summary">
          {scheduledAt.toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}
          <button className="inline-link ml-2" onClick={()=>setScheduledAt(null)}>Clear</button>
        </div>}
        <p className="muted text-xs">{Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
        <label>Campaign name
          <input className="field" placeholder="Use email subject" maxLength={100}
            value={campaignName} onChange={e=>setCampaignName(e.target.value)}/>
        </label>
        <div className="pace">
          <label>Spacing (sec)
            <input className="field" type="number" min="0" aria-label="Spacing in seconds" placeholder="0"
              value={delayBetween} onChange={e=>{if(Number(e.target.value)>=0)setDelayBetween(e.target.value);}}/>
          </label>
          <label>Hourly limit
            <input className="field" type="number" min="0" aria-label="Hourly limit" placeholder="Default"
              value={hourlyLimit} onChange={e=>{if(Number(e.target.value)>=0)setHourlyLimit(e.target.value);}}/>
          </label>
        </div>
        <p className="text-xs muted mt-4">CSV limit of 1,000 recipients. <a className="inline-link whitespace-nowrap" href="/mailflow-contacts.csv" download>Sample CSV</a></p>
        {process.env.NEXT_PUBLIC_ETHEREAL_DEMO==='true' && <p className="test-mode"><strong>Test mode</strong>Use sample data. Ethereal captures this email without delivering it.</p>}
      </section>
    </div>
    <footer>
      {hasDraft && <button className="text-btn danger" disabled={isScheduling||closing} aria-label="Discard draft" title="Discard draft" onClick={()=>close(true)}>
        <Trash2 size={16}/><span>Discard draft</span>
      </button>}
      <button className="icon-btn quick-schedule ml-auto" title="Schedule delivery" aria-label="Schedule delivery" disabled={isScheduling||closing} onClick={()=>setShowDatePicker(true)}><Clock size={18}/></button>
      <button className="btn preview-btn" disabled={!addresses.length||isScheduling||closing} onClick={()=>setPreview(true)}>Preview</button>
      <button className="btn primary" onClick={handleSend} disabled={isScheduling||closing||showDatePicker}>
        {isScheduling?'Queuing…':scheduledAt?'Schedule email':'Send now'}
      </button>
    </footer>
    {showDatePicker && <DeliveryTime current={scheduledAt} close={()=>setShowDatePicker(false)} choose={date=>{setScheduledAt(date);setShowDatePicker(false);}}/>}
    {preview && <MessagePreview recipients={addresses} variables={variables} subject={subject} body={mergedBody()} close={()=>setPreview(false)}/>}
  </dialog>;
}

function DeliveryTime({current,choose,close}:{current:Date|null;choose:(time:Date)=>void;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [time,setTime]=useState<Date|null>(current);
  const [error,setError]=useState(false);
  useEffect(()=>{
    const element=dialog.current;
    element?.showModal();
    return ()=>element?.close();
  },[]);
  const update=(date:Date|null)=>{setTime(date);setError(false);};
  return <dialog ref={dialog} aria-label="Choose delivery time" onCancel={close}>
    <h2>Send later</h2>
    <p className="muted mt-1">{Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
    <input aria-label="Delivery time" className="field w-full my-5" type="datetime-local"
      value={time?format(time,"yyyy-MM-dd'T'HH:mm"):''} onChange={e=>update(e.target.value?new Date(e.target.value):null)}/>
    <div className="quick-times">
      <button className="btn" onClick={()=>update(new Date(Date.now()+60000))}>In 1 minute</button>
      <button className="btn" onClick={()=>update(new Date(Date.now()+3600000))}>In 1 hour</button>
      {[null,10,11,15].map(hour=><button key={hour??'tomorrow'} className="btn" onClick={()=>{
        const date=new Date();date.setDate(date.getDate()+1);
        if(hour!==null)date.setHours(hour,0,0,0);
        update(date);
      }}>{hour===null?'Tomorrow':'Tomorrow, '+(hour===15?'3 PM':hour+' AM')}</button>)}
    </div>
    {error && <p className="notice mt-3" role="alert">Choose a future date and time.</p>}
    <div className="dialog-actions">
      <button className="btn" onClick={close}>Cancel</button>
      <button className="btn primary" onClick={()=>time&&time.getTime()>Date.now()?choose(time):setError(true)}>Set time</button>
    </div>
  </dialog>;
}
