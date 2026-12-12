import Sidebar from '@/components/Sidebar';
import { getServerSession } from 'next-auth/next';
import { redirect } from 'next/navigation';

export const metadata = { robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!(await getServerSession())) redirect('/');
  return <div className="min-h-dvh bg-[#f6f8f6] md:flex">
    <Sidebar/>
    <main className="min-w-0 flex-1 px-4 py-6 sm:p-8 lg:p-12">
      {process.env.NEXT_PUBLIC_ETHEREAL_DEMO === 'true' && (
        <p className="mb-5 rounded-lg border border-slate-200 bg-mist px-4 py-3 text-sm text-ink">
          Test mode · Ethereal captures sent messages. Recipients won’t receive email.
        </p>
      )}
      {children}</main>
  </div>;
}
