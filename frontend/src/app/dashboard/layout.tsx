import Sidebar from '@/components/Sidebar';
import { getServerSession } from 'next-auth/next';
import { redirect } from 'next/navigation';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!(await getServerSession())) redirect('/');
  return <div className="min-h-dvh bg-[#f6f8f6] md:flex">
    <Sidebar/>
    <main className="min-w-0 flex-1 px-4 py-6 sm:p-8 lg:p-12">{children}</main>
  </div>;
}
