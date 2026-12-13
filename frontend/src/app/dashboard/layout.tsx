import Sidebar from '@/components/Sidebar';
import { getServerSession } from 'next-auth/next';
import { redirect } from 'next/navigation';

export const metadata = { robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!(await getServerSession())) redirect('/');
  return <div className="workspace">
    <a className="btn skip" href="#main">Skip to content</a>
    <Sidebar/>
    <main id="main" className="workspace-main">
      {process.env.NEXT_PUBLIC_ETHEREAL_DEMO === 'true' && (
        <p className="test-mode">
          <strong>Test mode</strong> Ethereal captures messages. Recipients won’t receive email.
        </p>
      )}
      {children}</main>
  </div>;
}
