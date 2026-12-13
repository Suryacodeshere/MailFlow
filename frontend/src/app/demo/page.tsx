import type { Metadata } from 'next';
import Demo from '@/components/public/Demo';
import { PublicHeader, PublicFooter } from '@/components/public/Shell';

const description = 'Schedule a test email in 30 or 60 seconds. Watch a live delivery, then open the Ethereal capture. No sign-in required.';
export const metadata: Metadata = {
  title:'Live email scheduler demo | MailFlow',description,
  alternates:{canonical:'/demo'},
  openGraph:{
    title:'Try the MailFlow demo',description,url:'/demo',type:'website',
    images:[{url:'/opengraph-image',width:1200,height:630,alt:'MailFlow — Write now. Send on time.'}],
  },
  twitter:{card:'summary_large_image',images:['/opengraph-image']},
};

export default function DemoPage(){
  return <div className="public-site demo-site">
    <PublicHeader/>
    <main id="main">
      <div className="intro">
        <h1>Send a <em>test email.</em></h1>
        <p>Edit a sample message and choose a delay. Ethereal captures the email in a test inbox.</p>
      </div>
      <Demo/>
    </main>
    <PublicFooter/>
  </div>;
}
