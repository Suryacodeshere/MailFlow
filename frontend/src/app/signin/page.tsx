import Link from 'next/link';
import Brand from '@/components/Brand';
import LoginButton from '@/components/LoginButton';

export const metadata={title:'Sign in | MailFlow',robots:{index:false,follow:false}};

export default async function SignIn({searchParams}:{searchParams:Promise<{error?:string;callbackUrl?:string}>}){
  const {error,callbackUrl}=await searchParams;
  return <main className="access-page">
    <Link href="/"><Brand/></Link>
    <h1>Sign in to MailFlow</h1>
    {error?<p role="alert" className="notice">Sign-in didn’t finish. Try Google again or explore the demo without signing in.</p>:
      <p>Use your Google account to manage scheduled emails and campaigns.</p>}
    <LoginButton callbackUrl={typeof callbackUrl==='string'?callbackUrl:undefined}/>
    <Link href="/demo" className="inline-link">Try the demo</Link>
  </main>;
}
