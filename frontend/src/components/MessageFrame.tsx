'use client';
import { useSyncExternalStore } from 'react';

// An isolated srcDoc may follow the OS theme instead of MailFlow’s preference.
function subscribe(change:()=>void) {
  const observer=new MutationObserver(change);
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  return ()=>observer.disconnect();
}

// Keep the message in a separate, non-scriptable document in both reading views.
export default function MessageFrame({title,html,preview=false}:{title:string;html:string;preview?:boolean}){
  const dark=useSyncExternalStore(subscribe,()=>document.documentElement.dataset.theme==='dark',()=>false);
  const scheme=dark?'dark':'light';
  const color=dark?'#f7f5ed':'#232521';
  const background=dark?'#21221f':'#fffefa';
  return <iframe title={title} sandbox="" referrerPolicy="no-referrer"
    className={preview?'message-frame preview':'message-frame'}
    srcDoc={`<!doctype html><html lang="en"><head>
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
      <style>
        :root{color-scheme:${scheme};background:${background}}
        body{margin:0;font:16px/1.65 system-ui;color:${color};overflow-wrap:anywhere}
        img{max-width:100%;height:auto}pre{white-space:pre-wrap}
        a{color:${dark?'#ff8b6c':'#b93819'}}p:first-child{margin-top:0}
      </style></head><body>${html}</body></html>`}/>
}
