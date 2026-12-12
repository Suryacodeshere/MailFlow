import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import Brand from '../Brand';
import LoginButton from '../LoginButton';
import { repository } from '@/app/site';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import './public.css';

export function PublicHeader() {
  return <header className="site-head">
    <Link href="/" aria-label="MailFlow home"><Brand/></Link>
    <nav aria-label="Main">
      <Link href="/#how-it-works">How it works</Link>
      <Link href="/#architecture">Architecture</Link>
      <a href={repository}>GitHub <ArrowUpRight size={15}/></a>
    </nav>
    <LoginButton compact/>
  </header>;
}

export function PublicFooter() {
  return <footer className="site-foot">
    <Link href="/"><Brand/></Link>
    <Link href="/demo">Live demo</Link>
    <a href={repository}>GitHub <ArrowUpRight size={15}/></a>
  </footer>;
}
