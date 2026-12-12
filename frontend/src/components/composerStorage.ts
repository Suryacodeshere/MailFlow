import DOMPurify from 'dompurify';

export type Variables = Record<string, Record<string,string>>;
export type Template = {name: string; subject: string; body: string};
export type Submission = { hash: string; requestId: string };
export type Draft = {
  subject: string; body: string; campaignName: string; to: string[]; inputValue: string;
  delayBetween: string; hourlyLimit: string; scheduledAt: Date | null; imagePreview: string | null;
  variables: Variables; submission?: Submission | null;
};

export function cleanMessage(source: string) {
  const fragment = DOMPurify.sanitize(source, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: ['div','p','span','br','b','i','u','strong','em','a','ol','ul','li','blockquote','pre','h1','h2','code'],
    ALLOWED_ATTR: ['href','align','style'],
    ALLOWED_URI_REGEXP: /^https?:\/\//i,
  });
  if (!fragment) return '';
  // Preserve editor alignment, without restoring arbitrary pasted CSS.
  for (const element of fragment.querySelectorAll<HTMLElement>('[style]')) {
    const alignment = element.style.textAlign;
    element.removeAttribute('style');
    if (['left','right','center'].includes(alignment)) element.style.textAlign = alignment;
  }
  const wrapper = document.createElement('div');
  wrapper.append(fragment);
  return wrapper.innerHTML;
}

let database: Promise<IDBDatabase> | undefined;
function open() {
  return database ??= new Promise<IDBDatabase>((resolve,reject) => {
    const request = indexedDB.open('mailflow-composer', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('documents');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

type Documents = {draft: Draft; templates: Template[]};
export function library(account: string) {
  return {
    async read<K extends keyof Documents>(key: K): Promise<Documents[K] | undefined> {
      const db = await open();
      return new Promise((resolve,reject) => {
        const request = db.transaction('documents').objectStore('documents').get([account,key]);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    },
    async save<K extends keyof Documents>(key: K, value: Documents[K] | null) {
      const db = await open();
      return new Promise<void>((resolve,reject) => {
        const transaction = db.transaction('documents','readwrite');
        const store = transaction.objectStore('documents');
        if (value === null) store.delete([account,key]);
        else store.put(value, [account,key]);
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
      });
    },
  };
}

export const validEmail = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

export function readContacts(data: string[][]) {
  const header = data[0]?.map(cell => cell.trim().toLowerCase().replace(/\s+/g,'_')) || [];
  const column = header.indexOf('email');
  if (header.length > 64) throw new Error('Use up to 64 CSV columns.');
  if (column >= 0 && (new Set(header).size !== header.length || header.some(key => !/^[a-z]\w{0,63}$/.test(key)))) {
    throw new Error('Use unique CSV headings starting with a letter, such as email, first_name and company.');
  }
  const rows = column < 0 ? data : data.slice(1);
  if (!rows.length || rows.length > 1000) throw new Error('Choose a list with 1 to 1,000 rows.');
  const contacts: Variables = {};
  for (const row of rows) {
    const email = row[Math.max(0,column)]?.trim();
    if (!email || !validEmail.test(email)) throw new Error('Provide a valid email in every row of the email column.');
    if (!contacts[email]) contacts[email] = column < 0 ? {} :
      Object.fromEntries(header.map((key,i) => [key, row[i]?.trim() || '']));
  }
  return contacts;
}

// Keep unused CSV columns on this device.
export function usedVariables(variables: Variables, subject: string, body: string) {
  const keys = new Set<string>();
  for (const source of [subject,body]) {
    for (const match of source.matchAll(/{{\s*([a-zA-Z]\w{0,63})\s*}}/g)) keys.add(match[1].toLowerCase());
  }
  keys.delete('email');
  if (!keys.size) return undefined;
  return Object.fromEntries(Object.entries(variables).map(([email,row]) =>
    [email, Object.fromEntries(Object.entries(row).filter(([key])=>keys.has(key)))]));
}
