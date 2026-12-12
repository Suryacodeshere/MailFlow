import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { usedVariables, type Variables } from './composerStorage';

type Props = { recipients:string[]; subject:string; body:string; variables: Variables; close:()=>void };

export default function MessagePreview({recipients,subject,body,variables,close}:Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [recipient,select] = useState(recipients[0]);
  const [result,setResult] = useState<{recipient:string;subject?:string;body?:string;error?:string}>();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    axios.post('/api/mail/preview', {recipient,subject,body,variables:usedVariables({[recipient]:variables[recipient] || {}},subject,body)}, {signal: controller.signal})
      .then(({data})=>setResult({...data,recipient}))
      .catch(error=>{ if (!controller.signal.aborted) setResult({recipient,error:error.response?.data?.error || 'Preview unavailable.'}); });
    return () => controller.abort();
  },[recipient,subject,body,variables]);
  return <dialog ref={dialog} aria-label="Message preview" onCancel={close} className="m-auto w-[min(92vw,660px)] rounded-2xl p-5 backdrop:bg-ink/50">
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">Preview</h2>
      <button className="rounded-lg bg-pine px-3 py-2 text-sm text-white" onClick={close}>Back to editing</button>
    </div>
    <select className="mb-4 w-full rounded-lg border border-slate-200 p-3 text-sm" aria-label="Preview recipient" value={recipient} onChange={e=>select(e.target.value)}>
      {recipients.map(email=><option key={email}>{email}</option>)}
    </select>
    {result?.recipient !== recipient ? <p>Preparing preview…</p> : result.error ? <p role="alert" className="text-red-700">{result.error}</p> :
      <>
        <h3 className="break-words border-b border-slate-200 pb-3 font-semibold">{result.subject}</h3>
        <iframe className="h-[48dvh] w-full" sandbox="" title="Personalized message" referrerPolicy="no-referrer"
          srcDoc={`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'"><style>body{font:16px/1.6 system-ui;overflow-wrap:anywhere}img{max-width:100%}</style>${result.body}`}/>
      </>}
  </dialog>;
}
