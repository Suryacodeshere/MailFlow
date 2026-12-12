import type { Metadata } from 'next';
import Demo from '@/components/public/Demo';
import { PublicHeader, PublicFooter } from '@/components/public/Shell';

const description = 'Schedule a test email in 30 or 60 seconds. Watch a live delivery, then open the Ethereal capture. No sign-in required.';
export const metadata: Metadata = {
  title:'Live email scheduler demo | MailFlow',description,
  alternates:{canonical:'/demo'},
  openGraph:{title:'Try the MailFlow demo',description,url:'/demo',type:'website'},
  twitter:{card:'summary_large_image'},
};

export default function DemoPage(){
  return <div className="public-site demo-site">
    <PublicHeader/>
    <main>
      <div className="intro">
        <h1>Try <em>MailFlow.</em></h1>
        <p>Schedule a real test in 30 or 60 seconds. Ethereal captures it safely, so no one receives email.</p>
      </div>
      <Demo/>
    </main>
    <PublicFooter/>
  </div>;
}
