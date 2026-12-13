import { ArrowUpRight, Database, Layers, Mail, Monitor, Server, Workflow } from 'lucide-react';
import { repository } from '@/app/site';

export default function Architecture(){
  return <section className="story architecture" id="architecture">
    <span className="eyebrow">Architecture</span>
    <h2>How a message <em>travels.</em></h2>
    <p className="stack">TypeScript · Next.js · Node.js · Express · Prisma · PostgreSQL · Redis · BullMQ</p>
    <figure>
      <div className="diagram">
        <div><Monitor/> Next.js <small>Google or guest</small></div>
        <div><Server/> Express <small>Validate campaign</small></div>
        <div><Database/> PostgreSQL <small>Store schedule</small></div>
        <div><Layers/> Redis <small>Queue with BullMQ</small></div>
        <div><Workflow/> Worker <small>Claim delivery</small></div>
        <div><Mail/> SMTP <small>Capture in Ethereal</small></div>
      </div>
      <figcaption>The worker records each result in PostgreSQL. If Redis restarts, a recovery task requeues overdue messages from those records.</figcaption>
    </figure>
    <a href={repository+'#architecture'}>Explore the implementation <ArrowUpRight size={16}/></a>
  </section>;
}
