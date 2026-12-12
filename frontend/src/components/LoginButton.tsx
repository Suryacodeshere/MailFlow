'use client';
import { signIn } from 'next-auth/react';
import { useState } from 'react';

export default function LoginButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  return <>
    <button disabled={pending} onClick={async () => {
      setPending(true);
      setError(false);
      try { await signIn('google', { callbackUrl: '/dashboard' }); }
      catch { setPending(false); setError(true); }
    }} className="flex w-full items-center justify-center gap-3 rounded-xl bg-pine py-4 font-semibold text-white shadow-sm transition hover:bg-ink">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32A6.66 6.66 0 0 1 12 18.65a6.65 6.65 0 1 1 4.64-11.42l3.27-3.27A11 11 0 1 0 12 23c6.36 0 10.56-4.47 10.56-10.75Z"/></svg>
      {pending ? 'Opening Google…' : 'Continue with Google'}
    </button>
    {error && <p role="alert">Couldn’t start sign-in. Please try again.</p>}
  </>;
}
