import type { Metadata } from 'next';
import './globals.css';
import Providers from '@/components/Providers';

export const metadata: Metadata = {
  title: 'MailFlow · Email scheduler',
  description: 'Schedule email, space out deliveries and track your sent messages.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:`try{let t=localStorage.getItem("mailflow-theme")||"system";document.documentElement.dataset.theme=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light"}catch{}`}}/></head><body className="antialiased"><Providers>{children}</Providers></body></html>;
}
