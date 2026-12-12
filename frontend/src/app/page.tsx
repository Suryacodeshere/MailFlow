import type { Metadata } from 'next';
import { getServerSession } from 'next-auth/next';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, FileSpreadsheet, CalendarClock, ChartNoAxesCombined } from 'lucide-react';
import { description, site } from './site';
import { PublicHeader, PublicFooter } from '@/components/public/Shell';
import LoginButton from '@/components/LoginButton';
import Report from '@/components/public/Report';
import Architecture from '@/components/public/Architecture';

export const metadata: Metadata = {
  title: 'MailFlow | Email scheduling and campaign tracking',
  alternates: { canonical: '/' },
  openGraph: { title: 'MailFlow — Write now. Send on time.', description, url: '/', type: 'website', siteName: 'MailFlow' },
  twitter: { card: 'summary_large_image' },
};

const steps = [
  {Icon: FileSpreadsheet, title:'Write once', text:'Start with a single address or import a CSV. Preview each recipient’s name and details before you schedule.'},
  {Icon: CalendarClock, title:'Set the pace', text:'Choose a start time, space messages apart, and set an hourly limit. Pause or reschedule pending deliveries.'},
  {Icon: ChartNoAxesCombined, title:'Track each message', text:'Follow a campaign from the queue to SMTP acceptance. See failures and uncertain results separately.'},
];

export default async function Home() {
  if (await getServerSession()) redirect('/dashboard');
  return <div className="public-site">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify({
      '@context':'https://schema.org','@type':'WebApplication',name:'MailFlow',url:site.origin,
      applicationCategory:'BusinessApplication',operatingSystem:'Web browser',description,
    }).replace(/</g,'\\u003c')}}/>
    <PublicHeader/>
    <main>
      <div className="hero">
        <svg className="flight" viewBox="0 0 490 255" aria-hidden="true">
          <path d="M-8 183C61 165 159 253 203 185C244 118 149 114 166 169S281 198 322 107" fill="none" stroke="#448a76" strokeWidth="2" strokeDasharray="6 9" strokeLinecap="round"/>
          <g transform="translate(269 69) rotate(-9)" strokeLinejoin="round">
            <path fill="#086854" d="M0 0L181 -27 91 93 64 38Z"/>
            <path fill="#43b797" d="M0 0L181 -27 64 38Z"/>
            <path fill="#054b43" d="M64 38L181 -27 54 86Z"/>
            <path fill="#0f7867" d="M54 86L102 67 81 48Z"/>
            <path fill="#14957b" d="M81 48L181 -27 122 103Z"/>
            <path d="M64 38L181 -27 81 48 54 86Z" fill="#f2fff6"/>
            <path fill="#92d8bf" d="M54 86L81 48 87 56Z"/>
          </g>
        </svg>
        <h1>Write now.<br/>Send <em>on time.</em></h1>
        <p>Schedule emails, personalize campaigns, and track<br className="wide-break"/> every delivery from one simple workspace.</p>
        <div className="hero-actions">
          <Link href="/demo" className="solid-action">Try live demo <ArrowRight size={19}/></Link>
          <LoginButton/>
        </div>
      </div>
      <section className="demo-frame" aria-label="Example campaign analytics"><Report/></section>
      <section className="story" id="how-it-works">
        <span className="kicker">How it works</span>
        <h2>From draft to <em>delivery.</em></h2>
        <div className="steps">{steps.map(({Icon,title,text})=><article key={title}>
          <Icon size={28} strokeWidth={1.65}/><h3>{title}</h3><p>{text}</p>
        </article>)}</div>
        <p className="sandbox-note">This hosted workspace uses Ethereal. Use sample data only. Messages stay in the test inbox.</p>
      </section>
      <Architecture/>
    </main>
    <PublicFooter/>
  </div>;
}
