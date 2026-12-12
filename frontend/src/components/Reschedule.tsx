'use client';

import { CalendarClock } from 'lucide-react';
import { useRef, useState } from 'react';
import { format } from 'date-fns';

type Props = { kind: 'campaigns'|'emails'; id:string; current?:string; changed:(time:string)=>void };

export default function Reschedule({kind,id,current,changed}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [time,setTime] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const campaign = kind === 'campaigns';

  async function submit() {
    const date = new Date(time);
    if (!(date.getTime() > Date.now())) return setError('Choose a future date and time.');
    const scheduledAt = date.toISOString();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/mail/' + kind + '/' + id, {
        method:'PATCH', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'reschedule',scheduledAt}),
      });
      const result = await response.json();
      if (!response.ok) return setError(result.error || 'Unable to change the schedule.');
      changed(scheduledAt);
      dialog.current?.close();
      setNotice('Rescheduled ' + result.count + (result.count === 1 ? ' message.' : ' messages.'));
    } catch { setError('Unable to confirm the change. Refresh to check the schedule.'); }
    finally { setBusy(false); }
  }
  return <>
    <button className="flex items-center gap-1 p-2 text-sm text-pine" onClick={()=>{
      setError('');
      setNotice('');
      setTime(current ? format(new Date(current),"yyyy-MM-dd'T'HH:mm") : '');
      dialog.current?.showModal();
    }}><CalendarClock size={16}/>Reschedule</button>
    {notice && <span className="text-xs text-pine" role="status">{notice}</span>}
    <dialog className="m-auto w-[min(92vw,420px)] rounded-2xl p-6 text-ink backdrop:bg-ink/50" aria-label="Reschedule delivery"
      ref={dialog} onCancel={e=>{if (busy) e.preventDefault();}}>
      <h2 className="text-xl font-semibold">Reschedule {campaign ? 'campaign' : 'email'}</h2>
      <p className="my-3 text-sm text-slate-600">{campaign
        ? 'Move all pending messages together, keeping their relative spacing. Paused messages stay paused.'
        : 'Change the time for this recipient only. Paused messages stay paused.'}</p>
      <label className="block text-sm font-medium">{campaign ? 'First pending delivery' : 'New delivery time'}
        <input className="my-2 block min-w-0 w-full rounded-xl border border-slate-300 p-3" type="datetime-local"
          value={time} onChange={e=>setTime(e.target.value)}/>
      </label>
      <p className="text-xs text-slate-600">{Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
      {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
      <div className="mt-5 flex justify-end gap-4 text-sm">
        <button disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
        <button className="rounded-xl bg-pine px-4 py-3 text-white" disabled={busy || !time} onClick={submit}>Save time</button>
      </div>
    </dialog>
  </>;
}
