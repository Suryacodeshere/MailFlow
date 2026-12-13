import {Inbox, RefreshCw} from 'lucide-react';
import type {ReactNode} from 'react';
import type {EmailJob} from '@/types';

export function PageHeader({title,description,refresh,children,count}:{
  title:string;description:string;refresh?:()=>void;children?:ReactNode;count?:number;
}){
  return <header className="page-heading">
    <div>
      <h1>{title}{count!==undefined && <span> {count.toLocaleString()}</span>}</h1>
      <p>{description}</p>
    </div>
    <div className="flex items-center gap-1">
      {children}
      {refresh && <button onClick={refresh} className="icon-btn" title="Refresh" aria-label={'Refresh '+title.toLowerCase()}><RefreshCw size={17}/></button>}
    </div>
  </header>;
}

export function Empty({title,children}:{title:string;children?:ReactNode}){
  return <div className="empty">
    <Inbox size={27} aria-hidden="true"/>
    <h2>{title}</h2>
    {children}
  </div>;
}

export function LoadError({name,retry}:{name:string;retry:()=>void}){
  return <div role="alert" className="notice">Couldn’t load {name}. <button className="inline-link" onClick={retry}>Try again</button></div>;
}

export function Pager({page,pages,change}:{page:number;pages:number;change:(page:number)=>void}){
  if(pages<=1 && page===1)return null;
  return <nav aria-label="Pagination" className="pager">
    <button className="btn" disabled={page===1} onClick={()=>change(page-1)}>Previous</button>
    <span>Page {page} of {Math.max(page,pages)}</span>
    <button className="btn" disabled={page>=pages} onClick={()=>change(page+1)}>Next</button>
  </nav>;
}

export const labels:Record<EmailJob['status'],string>={
  SENT:'Sent',SCHEDULED:'Scheduled',PROCESSING:'Sending',PAUSED:'Paused',
  FAILED:'Failed',UNKNOWN:'Needs review',CANCELLED:'Cancelled',
};
export function DeliveryStatus({status}:{status:EmailJob['status']}){
  return <span className="delivery-status" data-state={status}>{labels[status]}</span>;
}
