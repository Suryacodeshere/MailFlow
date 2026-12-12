import {ask} from './Feedback';
import { useState } from 'react';
import { BookOpen, Trash2 } from 'lucide-react';
import { cleanMessage, type Template, type library } from './composerStorage';

type Props = {
  store: ReturnType<typeof library>; initial: Template[]; subject: string; body: string;
  apply: (template: Template) => void;
};

export default function TemplateMenu({store,initial,subject,body,apply}: Props) {
  const [items,setItems] = useState(initial);
  const [name,setName] = useState('');
  const [note,setNote] = useState('');
  const [busy,setBusy] = useState(false);

  async function write(next: Template[], message: string) {
    setBusy(true);
    try {
      await store.save('templates',next);
      setItems(next);
      setName('');
      setNote(message);
    } catch { setNote('Could not update browser storage.'); }
    finally { setBusy(false); }
  }

  async function save() {
    const key = name.trim();
    if (!key || !subject.trim() || !body.trim()) return setNote('Enter a name, subject and message.');
    const rest = items.filter(t => t.name.toLowerCase() !== key.toLowerCase());
    if (rest.length !== items.length && !await ask('Replace the saved template “' + key + '”?')) return;
    void write([{name:key, subject, body:cleanMessage(body)},...rest], 'Template saved.');
  }

  return <details className="rounded-xl bg-mist px-4 py-3 text-sm">
    <summary className="cursor-pointer font-medium text-pine"><BookOpen size={16} className="mx-2 inline"/>Templates ({items.length})</summary>
    <p className="my-3 text-xs text-slate-600">Save the subject and message in this browser. Recipients, images and schedule stay in the draft.</p>
    <div className="flex gap-2">
      <input aria-label="Template name" placeholder="Template name" maxLength={80} className="min-w-0 flex-1 rounded-lg bg-white p-2"
        value={name} onChange={e=>setName(e.target.value)}/>
      <button disabled={busy} onClick={save} className="rounded-lg bg-pine px-3 text-white">Save template</button>
    </div>
    {note && <p className="mt-2" role="status">{note}</p>}
    <div className="mt-2 max-h-44 overflow-y-auto">
      {items.map(item => <div key={item.name} className="flex items-center gap-3 border-t border-emerald-900/10 py-2">
        <span className="min-w-0 flex-1 truncate">{item.name}</span>
        <button className="font-medium text-pine" aria-label={'Use ' + item.name} onClick={async () => {
          if ((subject || body) && !await ask('Replace the current subject and message?')) return;
          apply(item);
          setNote('Template applied.');
        }}>Use</button>
        <button disabled={busy} aria-label={'Delete ' + item.name} className="p-2 text-red-700" onClick={async () => {
          if (await ask('Delete “' + item.name + '”?')) void write(items.filter(t => t !== item),'Template deleted.');
        }}><Trash2 size={16}/></button>
      </div>)}
    </div>
  </details>;
}
