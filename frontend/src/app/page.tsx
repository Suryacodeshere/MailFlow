import type { Metadata } from 'next';
import { getServerSession } from 'next-auth/next';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { description, site } from './site';
import { PublicHeader, PublicFooter } from '@/components/public/Shell';
import LoginButton from '@/components/LoginButton';
import Image from 'next/image';
import Architecture from '@/components/public/Architecture';

export const metadata: Metadata = {
  title: 'MailFlow | Email scheduling and campaign tracking',
  alternates: { canonical: '/' },
  openGraph: { title: 'MailFlow — Write now. Send on time.', description, url: '/', type: 'website', siteName: 'MailFlow' },
  twitter: { card: 'summary_large_image' },
};

const steps = [
  ['Write once', 'Add one address or import a CSV. Preview the message with each recipient’s details filled in.'],
  ['Set the pace', 'Pick a start time, space emails apart and set an hourly limit. Pause or reschedule at any point.'],
  ['Track each send', 'See which emails are waiting, which the mail server accepted and which need your attention.'],
];

export default async function Home() {
  if (await getServerSession()) redirect('/dashboard');
  return <div className="public-site">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify({
      '@context':'https://schema.org','@type':'WebApplication',name:'MailFlow',url:site.origin,
      applicationCategory:'BusinessApplication',operatingSystem:'Web browser',description,
    }).replace(/</g,'\\u003c')}}/>
    <PublicHeader/>
    <main id="main">
      <section className="hero">
        <div className="hero-copy">
          <h1>Write now.<br/>Send <em>on time.</em></h1>
          <p>Schedule personalized emails, set the pace of your campaigns and follow every send from one workspace.</p>
          <div className="hero-actions">
            <Link href="/demo" className="btn primary">Try live demo <ArrowRight size={18}/></Link>
            <LoginButton/>
          </div>
          <small>Try the demo in 30 seconds. No sign-in needed.</small>
        </div>
        <Image className="dispatch" src="/dispatch.svg" width={640} height={562} alt="" loading="eager" unoptimized/>
      </section>
      <section className="story" id="how-it-works">
        <h2 className="eyebrow">How it works</h2>
        <ol className="steps">{steps.map(([title,text],i)=><li key={title}>
          <span aria-hidden="true">0{i+1}</span><div><h3>{title}</h3><p>{text}</p></div>
        </li>)}</ol>
        <p className="sandbox-note">This hosted workspace uses Ethereal. Use sample data only. Messages stay in the test inbox.</p>
      </section>
      <Architecture/>
    </main>
    <PublicFooter/>
  </div>;
}
