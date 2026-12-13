'use client';
import { useState, useEffect } from 'react';
import {ask,notify} from '@/components/Feedback';
import {DeliveryStatus} from '@/components/Workspace';
import Link from 'next/link';
import Brand from '@/components/Brand';
import MessageFrame from '@/components/MessageFrame';
import Skeleton from '@/components/Skeleton';
import Reschedule from '@/components/Reschedule';
import type { EmailJob } from '@/types';
import axios from 'axios';
import { useParams, useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { ArrowLeft, Star, Archive, Trash2 } from 'lucide-react';
import { useSession } from 'next-auth/react';

export default function ViewEmail() {
  const params = useParams();
  const router = useRouter();
  const { data: session } = useSession();
  const [email, setEmail] = useState<EmailJob | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (params?.id) {
      axios.get(`/api/mail/emails/${params.id}`)
        .then(res => {
          setEmail(res.data);
          setLoading(false);
        })
        .catch(err => {
          console.error(err);
          setLoading(false);
        });
    }
  }, [params?.id]);

  if (loading) {
    return <main className="message-page"><Skeleton/></main>;
  }

  if (!email) {
    return <main className="message-page"><h1>Email unavailable</h1><p className="muted my-4">This email may have been removed, or your session may have ended.</p><Link className="btn" href="/dashboard">Back to workspace</Link></main>;
  }

  // Parse time
  const timeToShow = email.scheduledAt;
  const formattedDate = format(new Date(timeToShow), 'MMM d, yyyy · h:mm a');

  const handleDelete = async () => {
    if (!await ask(email.status === 'SCHEDULED' ? 'Cancel this scheduled email?' : 'Delete this record?', 'Delete email')) return;
    try {
      setLoading(true);
      await axios.delete(`/api/mail/emails/${params.id}`);
      router.replace(email.status === 'SCHEDULED' ? '/dashboard/scheduled' : ['FAILED','SENT'].includes(email.status) ? '/dashboard/sent' : '/dashboard/campaigns');
    } catch (err) {
      console.error(err);
      notify('Failed to delete email',true);
      setLoading(false);
    }
  };

  const handleToggle = async (field: 'starred' | 'archived') => {
    try {
      const newValue = !email[field];
      setEmail({ ...email, [field]: newValue });
      await axios.patch(`/api/mail/emails/${params.id}`, {
        [field]: newValue
      });
    } catch {
      notify('Could not save this change.',true);
      // Revert optimistic update
      setEmail({ ...email, [field]: email[field] });
    }
  };

  return <main className="message-page">
    <nav aria-label="Email actions">
      <button className="icon-btn" aria-label="Back" onClick={()=>router.back()}><ArrowLeft size={20}/></button>
      <Link href="/dashboard" className="mr-auto flex"><Brand/></Link>
      <button className="icon-btn" aria-label="Star email" title={email.starred?'Remove star':'Star email'} aria-pressed={email.starred} onClick={()=>handleToggle('starred')}>
        <Star size={18} fill={email.starred?'currentColor':'none'}/>
      </button>
      <button className="icon-btn" aria-label="Archive email" title={email.archived?'Restore':'Archive'} aria-pressed={email.archived} onClick={()=>handleToggle('archived')}>
        <Archive size={18}/>
      </button>
      <button className="icon-btn danger" disabled={email.status==='PROCESSING'} aria-label="Delete email" title="Delete email" onClick={handleDelete}><Trash2 size={18}/></button>
    </nav>
    <article>
      <h1>{email.subject}</h1>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-4">
        <DeliveryStatus status={email.status}/>
        <time className="muted" dateTime={email.scheduledAt}>Scheduled for {formattedDate}</time>
        {['SCHEDULED','PAUSED'].includes(email.status) && <Reschedule kind="emails" id={email.id} current={email.scheduledAt}
          changed={scheduledAt=>setEmail({...email,scheduledAt})}/>}
      </div>
      <dl>
        <dt>From</dt><dd>{session?.user?.name||'MailFlow'} <span className="muted">&lt;{session?.user?.email}&gt;</span></dd>
        <dt>To</dt><dd>{email.recipient}</dd>
      </dl>
      <MessageFrame title="Email content" html={email.body}/>
    </article>
  </main>;
}
