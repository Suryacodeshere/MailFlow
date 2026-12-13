'use client';
import { Sun, Moon, Monitor } from 'lucide-react';
import { useEffect, useState } from 'react';

export default function Appearance({compact=false}:{compact?:boolean}) {
  const [theme,setTheme]=useState('system');
  useEffect(()=>{
    const media=matchMedia('(prefers-color-scheme: dark)');
    function sync(){
      let choice='system';
      try { choice=localStorage.getItem('mailflow-theme')||choice; } catch {}
      setTheme(choice);
      document.documentElement.dataset.theme=choice==='dark'||(choice==='system'&&media.matches)?'dark':'light';
    }
    sync();
    media.addEventListener('change',sync);
    window.addEventListener('storage',sync);
    return ()=>{media.removeEventListener('change',sync);window.removeEventListener('storage',sync);};
  },[]);
  const Icon=theme==='system'?Monitor:theme==='light'?Sun:Moon;
  return <label className={compact?'icon-btn relative hover:bg-mist':'flex items-center justify-between gap-2'} title="Appearance">
    {compact?<Icon size={18}/>:<span>Appearance</span>}
    <select aria-label="Theme" value={theme} className={compact?'absolute inset-0 w-full opacity-0':'field'} onChange={e=>{
      const choice=e.target.value;
      setTheme(choice);
      document.documentElement.dataset.theme=choice==='dark'||(choice==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';
      try {localStorage.setItem('mailflow-theme',choice);} catch {}
    }}>
      <option value="system">System theme</option><option value="light">Light</option><option value="dark">Dark</option>
    </select>
  </label>;
}
