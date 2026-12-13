import Link from 'next/link';
import Brand from '@/components/Brand';

export default function NotFound(){
  return <main className="access-page">
    <Link href="/"><Brand/></Link>
    <h1>Page not found</h1>
    <p>Check the address or head back to MailFlow.</p>
    <Link className="btn primary" href="/">Back to MailFlow</Link>
  </main>;
}
