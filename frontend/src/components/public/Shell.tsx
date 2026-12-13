import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import Brand from '../Brand';
import LoginButton from '../LoginButton';
import { repository } from '@/app/site';
import Appearance from '../Appearance';
import './public.css';

export function PublicHeader() {
  return <header className="site-head">
    <a className="btn skip" href="#main">Skip to content</a>
    <Link href="/" aria-label="MailFlow home"><Brand/></Link>
    <nav aria-label="Main">
      <Link href="/#how-it-works">How it works</Link>
      <Link href="/#architecture">Architecture</Link>
      <a href={repository}>GitHub <ArrowUpRight size={15}/></a>
    </nav>
    <div className="head-actions"><Appearance compact/><LoginButton compact/></div>
  </header>;
}

export function PublicFooter() {
  return <footer className="site-foot">
    <Link href="/"><Brand/></Link>
    <Link href="/#how-it-works">How it works</Link>
    <Link href="/#architecture">Architecture</Link>
    <Link href="/demo">Live demo</Link>
    <a href={repository}>GitHub <ArrowUpRight size={15}/></a>
  </footer>;
}
