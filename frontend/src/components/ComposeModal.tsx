'use client';
import React, { useState, KeyboardEvent, useRef, useEffect, useMemo } from 'react';
import { X, Clock, Paperclip, ArrowLeft, Upload } from 'lucide-react';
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

  return (
    <dialog ref={dialog} aria-label="Compose email" onCancel={e => { e.preventDefault(); void close(); }} className="m-auto w-[min(95vw,860px)] max-w-none rounded-2xl backdrop:bg-ink/50">
      <div className="bg-white w-full max-w-[950px] h-[90dvh] max-h-[750px] rounded-2xl shadow-2xl flex flex-col relative overflow-hidden">
        {error && <div role="alert" className="bg-red-50 text-red-600 p-3 text-sm font-medium border-b border-red-100 flex justify-between items-center"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError(null)}><X size={16}/></button></div>}

        {/* Header */}
        <div className="flex justify-between flex-wrap gap-2 items-center px-3 sm:px-8 py-5 border-b border-gray-100">
          <div className="flex items-center space-x-4">
            <button aria-label="Close composer" disabled={isScheduling || closing} onClick={() => close()} className="text-gray-500 hover:bg-gray-100 p-2 rounded-full transition-colors">
              <ArrowLeft size={20} strokeWidth={1.5} />
            </button>
            <h2 className="text-xl text-gray-800">New email</h2>
          </div>
          <div className="flex items-center">
            <button
              aria-label="Add inline image" onClick={() => imageInputRef.current?.click()}
              className="text-pine hover:text-ink transition-colors mr-4 relative"
            >
              <Paperclip size={18} strokeWidth={1.5} />
              {imagePreview && (
                <span className="absolute -bottom-1 -right-1 bg-gray-100 text-pine text-[10px] w-3.5 h-3.5 flex items-center justify-center rounded-full font-medium border border-white">1</span>
              )}
            </button>
            <input type="file" accept="image/*" className="hidden" ref={imageInputRef} onChange={handleImageUpload} />
            <button className="text-pine hover:text-ink transition-colors mr-6" aria-label="Choose delivery time" onClick={() => setShowDatePicker(!showDatePicker)}>
              <Clock size={18} strokeWidth={1.5} />
            </button>
            <button
              onClick={handleSend}
              disabled={isScheduling || closing || showDatePicker}
              className="bg-pine text-white border border-pine px-5 py-1.5 text-sm rounded-full font-medium hover:bg-ink hover:text-white transition-colors"
            >
              <span>{isScheduling ? 'Sending...' : (scheduledAt ? 'Send Later' : 'Send')}</span>
            </button>
          </div>
        </div>

        {process.env.NEXT_PUBLIC_ETHEREAL_DEMO === 'true' && (
          <p className="bg-mist px-3 py-2 text-sm text-ink sm:px-8">
            Test mode · Use sample data only. Ethereal captures this message without delivering it.
          </p>
        )}
        {/* Content */}
        <div inert={isScheduling || closing} className="flex-1 px-3 sm:px-8 py-4 overflow-y-auto">
          <div className="space-y-3 sm:space-y-4 max-w-[740px] mx-auto">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="min-w-0 truncate">{account}</span>
              <span className="ml-auto" role="status">{unavailable ? 'Autosave unavailable' : saved?.draft === current ? saved.label : hasDraft ? 'Saving draft…' : 'Autosave on this device'}</span>
              {hasDraft && <button className="p-1 text-red-700" onClick={()=>close(true)}>Discard draft</button>}
            </div>
            {!unavailable && <TemplateMenu store={store} initial={templates} subject={subject} body={body}
              apply={item=>{
                const html = cleanMessage(item.body);
                setSubject(item.subject);
                setBody(html);
                if (editor.current) editor.current.innerHTML = html;
              }}/>}
            <div className="flex flex-wrap items-start gap-2 relative border-b border-gray-100 pb-3">
              <span className="text-gray-800 sm:w-12 text-[15px] mt-1.5">To</span>
              <div className="min-w-0 flex-1 flex flex-wrap gap-2 items-center min-h-[36px] max-h-36 overflow-y-auto break-all">
                {(expanded ? to : to.slice(0,3)).map((email, idx) => (
                  <span key={email} className="max-w-full text-pine px-3 py-1 rounded-full text-sm flex items-center bg-mist">
                    {email}
                    <button aria-label={`Remove ${email}`} onClick={() => removeTag(idx)} className="ml-1 hover:text-green-800"><X size={12} /></button>
                  </span>
                ))}
                {to.length > 3 && <button className="text-xs text-pine underline" onClick={()=>setExpanded(!expanded)}>{expanded ? 'Show fewer' : '+' + (to.length - 3) + ' more'}</button>}
                <input aria-label="Recipients" placeholder="Email address"
                  type="text"
                  className="outline-none py-1 text-sm min-w-0 flex-[1_1_125px] bg-transparent"
                  value={inputValue}
                  onChange={e => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                />
              </div>

              <button onClick={() => fileInputRef.current?.click()} className="mt-2 text-pine flex items-center space-x-1.5 text-[15px] hover:text-[#0d8f40] transition-colors">
                <Upload size={16} />
                <span>Import CSV</span>
              </button>
              <input type="file" accept=".csv" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />
              {csvCount !== null && <div className="text-xs text-green-600 font-medium w-full mt-1">{csvCount} new recipients imported</div>}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span>Insert into {target}</span>
              {fields.map(field=><button key={field} onMouseDown={e=>e.preventDefault()} onClick={()=>insertField(field)}
                className="max-w-full break-all rounded-md bg-mist px-2 py-1.5 font-mono text-pine hover:bg-emerald-100">{'{{' + field + '}}'}</button>)}
              <button className="ml-auto rounded-lg border border-pine px-3 py-2 font-medium text-pine" disabled={!addresses.length}
                onClick={()=>setPreview(true)}>Preview</button>
            </div>
            <div className="flex items-center space-x-6 border-b border-gray-100 pb-4">
              <span className="text-gray-800 w-12 text-[15px]">Subject</span>
              <input
                type="text"
                ref={subjectInput} onFocus={() => setTarget('subject')}
                aria-label="Subject" maxLength={500} placeholder="Subject"
                className="outline-none py-1 text-[15px] min-w-0 flex-1 bg-transparent placeholder:text-gray-400"
                value={subject}
                onChange={e => setSubject(e.target.value)}
              />
            </div>

            <label className="flex flex-wrap items-center gap-3 border-b border-gray-100 pb-3 text-sm">
              Campaign
              <input className="min-w-0 flex-1 py-1" placeholder="Use subject as campaign name" maxLength={100}
                value={campaignName} onChange={e => setCampaignName(e.target.value)}/>
            </label>
            <details className="text-sm">
              <summary className="cursor-pointer font-medium text-pine">Delivery settings
                <span className="ml-2 text-xs font-normal text-slate-600">{Number(delayBetween) || 0}s spacing · {Number(hourlyLimit) ? hourlyLimit + '/hour' : 'Default limit'}</span>
              </summary>
              <div className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <div className="flex items-center space-x-4">
                <span className="text-[15px] text-gray-800">Spacing (seconds)</span>
                <input
                  type="number"
                  min="0"
                  className="w-16 border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-pine"
                  aria-label="Spacing in seconds" placeholder="0"
                  value={delayBetween}
                  onChange={e => {
                    const val = Number(e.target.value);
                    if (val >= 0) setDelayBetween(e.target.value);
                  }}
                />
              </div>
              <div className="flex items-center space-x-4">
                <span className="text-[15px] text-gray-800">Hourly Limit</span>
                <input
                  type="number"
                  min="0"
                  className="w-16 border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-pine"
                  aria-label="Hourly limit" placeholder="0"
                  value={hourlyLimit}
                  onChange={e => {
                    const val = Number(e.target.value);
                    if (val >= 0) setHourlyLimit(e.target.value);
                  }}
                />
              </div>
            </div>

            </details>
            {scheduledAt && <p className="text-sm text-pine">Scheduled for {scheduledAt.toLocaleString()} (local time) <button className="underline" onClick={() => setScheduledAt(null)}>Clear</button></p>}
            <div className="mt-4 bg-[#f8f9f9] rounded-2xl flex flex-col border border-transparent focus-within:border-gray-200 focus-within:bg-white transition-colors min-h-[320px] relative p-2 sm:p-4">

              <FormattingToolbar/>
               <div
                 ref={editor}
                 onFocus={() => setTarget('message')}
                 contentEditable
                 onPaste={e => {
                   e.preventDefault();
                   const html = e.clipboardData.getData('text/html');
                   if (html) document.execCommand('insertHTML', false, cleanMessage(html));
                   else document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
                 }}
                 className="w-full max-w-full flex-1 bg-transparent outline-none text-[15px] text-gray-800 px-2 min-h-[150px] overflow-y-auto overflow-x-hidden break-words whitespace-pre-wrap focus:outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-gray-400 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-bold [&_blockquote]:border-l-4 [&_blockquote]:border-gray-300 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-gray-500 [&_blockquote]:my-2 [&_pre]:bg-gray-100 [&_pre]:p-3 [&_pre]:rounded-lg [&_pre]:font-mono [&_pre]:text-sm [&_pre]:my-2 [&_a]:text-blue-600 [&_a]:underline [&_a]:cursor-pointer"
                 role="textbox" aria-label="Message" aria-multiline="true"
                 data-placeholder="Write your message…"
                 onInput={e => setBody(e.currentTarget.innerHTML)}
               />

               {imagePreview && (
                 <div className="mt-4 max-w-[200px] rounded-lg overflow-hidden border border-gray-200">
                   <button onClick={() => {setImagePreview(null);}}>Remove image</button>
                   {/* eslint-disable-next-line @next/next/no-img-element */}
                   <img src={imagePreview} alt="Attachment" className="w-full h-auto object-cover" />
                 </div>
               )}
            </div>

          </div>
        </div>

        {/* Date Picker Overlay */}
        {showDatePicker && (
          <div className="absolute top-32 sm:top-20 right-2 max-h-[65dvh] overflow-y-auto w-[min(320px,90%)] bg-white border shadow-xl rounded-xl z-20 flex flex-col">
            <div className="p-4 py-3">
              <h3 className="font-semibold text-gray-800 text-[15px]">Send Later</h3>
            </div>

            <div className="px-4 pb-4">
              <input
                aria-label="Delivery time" type="datetime-local" value={scheduledAt ? new Date(scheduledAt.getTime() - scheduledAt.getTimezoneOffset()*60000).toISOString().slice(0,16) : ''}
                className="w-full text-sm text-gray-500 outline-none placeholder-gray-400 border-b pb-2 mb-4 cursor-pointer"
                onChange={(e) => setScheduledAt(e.target.value ? new Date(e.target.value) : null)}
              />

              <div className="space-y-3.5">
                <button
                  onClick={() => {
                    const d = new Date(); d.setDate(d.getDate() + 1); setScheduledAt(d);
                  }}
                  className="block text-[15px] font-medium text-gray-500 hover:text-gray-800 text-left w-full transition-colors"
                >
                  Tomorrow
                </button>
                <button
                  onClick={() => {
                    const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); setScheduledAt(d);
                  }}
                  className="block text-[15px] font-medium text-gray-500 hover:text-gray-800 text-left w-full transition-colors"
                >
                  Tomorrow, 10:00 AM
                </button>
                <button
                  onClick={() => {
                    const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(11, 0, 0, 0); setScheduledAt(d);
                  }}
                  className="block text-[15px] font-medium text-gray-500 hover:text-gray-800 text-left w-full transition-colors"
                >
                  Tomorrow, 11:00 AM
                </button>
                <button
                  onClick={() => {
                    const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(15, 0, 0, 0); setScheduledAt(d);
                  }}
                  className="block text-[15px] font-medium text-gray-500 hover:text-gray-800 text-left w-full transition-colors"
                >
                  Tomorrow, 3:00 PM
                </button>
              </div>
            </div>

            <div className="flex justify-end items-center space-x-4 p-4 py-3">
              <button onClick={() => { setShowDatePicker(false); setScheduledAt(null); }} className="text-[14px] font-bold text-gray-700 hover:text-gray-900">Cancel</button>
              <button
                onClick={() => {
                  if (!scheduledAt) setScheduledAt(new Date(Date.now() + 86400000));
                  setShowDatePicker(false);
                }}
                className="text-[14px] font-semibold text-pine border-2 border-pine rounded-full px-6 py-1.5 hover:bg-pine hover:text-white transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
      {preview && <MessagePreview recipients={addresses} variables={variables} subject={subject} body={mergedBody()} close={()=>setPreview(false)}/>}
    </dialog>
  );
}
