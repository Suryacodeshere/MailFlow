'use client';

import Link from 'next/link';
import Brand from '@/components/Brand';

export default function ErrorPage({reset}:{reset:()=>void}){
  return <main className="access-page">
    <Link href="/"><Brand/></Link>
    <h1>Couldn’t load this page</h1>
    <p>Try again. If you just scheduled an email, check your mailbox before sending it again.</p>
    <button className="btn primary" onClick={reset}>Try again</button>
  </main>;
}
