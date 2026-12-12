'use client';
import { useState, useEffect } from 'react';
import {ask,notify} from '@/components/Feedback';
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
    return <Skeleton/>;
  }

  if (!email) {
    return <div className="p-8 text-gray-400">Email not found.</div>;
  }

  // Parse time
  const timeToShow = email.scheduledAt;
  const formattedDate = format(new Date(timeToShow), 'MMM d, h:mm a');

  const handleDelete = async () => {
    if (!await ask(email.status === 'SCHEDULED' ? 'Cancel this scheduled email?' : 'Delete this record?')) return;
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

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-6 py-4 border-b">
        <div className="flex min-w-0 items-center space-x-4">
          <button aria-label="Back" onClick={() => router.back()} className="text-gray-500 hover:text-gray-800 transition-colors mt-0.5">
            <ArrowLeft size={20} strokeWidth={1.5} />
          </button>
          <h1 className="text-[22px] text-gray-800 font-normal truncate max-w-[700px]">
            {email.subject}
          </h1>
        </div>
        <div className="flex items-center ml-3 gap-4 text-slate-600">
          <button aria-label="Star email" aria-pressed={email.starred} onClick={() => handleToggle('starred')} className={`transition-colors ${email.starred ? 'text-yellow-400 hover:text-yellow-500' : 'hover:text-gray-600'}`}>
            <Star size={20} strokeWidth={1.5} fill={email.starred ? 'currentColor' : 'none'} />
          </button>
          <button aria-label="Archive email" aria-pressed={email.archived} onClick={() => handleToggle('archived')} className={`transition-colors ${email.archived ? 'text-blue-500 hover:text-blue-600' : 'hover:text-gray-600'}`}>
            <Archive size={20} strokeWidth={1.5} fill={email.archived ? 'currentColor' : 'none'} />
          </button>
          <button disabled={email.status === "PROCESSING"} aria-label="Delete email" onClick={handleDelete} className="hover:text-red-600 transition-colors"><Trash2 size={20} strokeWidth={1.5} /></button>

        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-[1000px] mx-auto px-8 py-10 flex">
          
          {/* Avatar Column (Hanging to the left) */}
          <div className="hidden sm:block mr-5 mt-1">
            <div className="w-11 h-11 rounded-full bg-[#0FA44A] text-white flex items-center justify-center font-medium text-lg">
              {session?.user?.name?.[0]?.toUpperCase() || 'A'}
            </div>
          </div>

          {/* Content Column */}
          <div className="min-w-0 flex-1 break-words">
            {/* Header Info */}
            <div className="flex flex-wrap justify-between items-start mb-8">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-gray-900 text-[15px]">{session?.user?.name || 'MailFlow'}</span>
                  <span className="text-gray-400 text-[14px]">&lt;{session?.user?.email || ''}&gt;</span>
                </div>
                <div className="flex items-center space-x-1 text-gray-500 text-[13px] mt-0.5">
                  <span>To {email.recipient}</span>
                </div>
              </div>
              
              <div className="text-gray-400 text-[13px]">
                {email.status} · Scheduled for {formattedDate}
              </div>
            </div>

            {['SCHEDULED','PAUSED'].includes(email.status) &&
              <div className="mb-4 flex flex-wrap items-center rounded-xl bg-mist p-2">
                <Reschedule kind="emails" id={email.id} current={email.scheduledAt}
                  changed={scheduledAt=>setEmail({...email,scheduledAt})}/>
              </div>}

            {/* Email Body */}
            <iframe
              title="Email content"
              sandbox=""
              referrerPolicy="no-referrer"
              className="h-[65dvh] w-full"
              srcDoc={`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>body{margin:0;font:16px/1.65 system-ui;color:#193731;overflow-wrap:anywhere}img{max-width:100%}</style>${email.body}`}
            />
          </div>
          
        </div>
      </div>
    </div>
  );
}
