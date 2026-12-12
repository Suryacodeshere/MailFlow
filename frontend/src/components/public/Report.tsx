import { CircleCheck, Clock3, Send } from 'lucide-react';
import { campaigns } from './demoModel';

const lines = [
  'M0 35L10 31 19 33 30 20 39 23 48 18 57 21 67 10 78 16 92 4 100 6',
  'M0 29L9 25 17 29 29 16 37 22 49 18 59 25 71 12 82 16 91 9 100 9',
  'M0 32L9 21 20 23 28 14 37 16 46 8 60 20 74 14 85 16 100 5',
];

export default function Report(){
  const sent=campaigns.reduce((n,c)=>n+c.sent,0);
  const scheduled=campaigns.reduce((n,c)=>n+c.scheduled,0);
  const failed=campaigns.reduce((n,c)=>n+c.failed,0);
  return <>
    <div className="report-title"><h2>Overview</h2><span>Sample data</span></div>
    <div className="report-stats">
      {[
        {Icon:Send,title:'Emails sent',n:sent.toLocaleString('en-US'),color:'#149773',tint:'#dcf6ea'},
        {Icon:Clock3,title:'Scheduled',n:scheduled,color:'#5484d9',tint:'#e6efff'},
        {Icon:CircleCheck,title:'Success rate',n:(100*sent/(sent+failed)).toFixed(1)+'%',color:'#9772d7',tint:'#f0eaff'},
      ].map(({Icon,title,n,color,tint},i)=><div className="metric" key={title}>
        <span><i style={{color,background:tint}}><Icon size={17}/></i>{title}</span>
        <strong>{n}</strong>
        <svg aria-hidden="true" viewBox="0 0 100 42">
          <defs><linearGradient id={'area'+i} x2="0" y2="1"><stop stopColor={color} stopOpacity=".22"/><stop offset="1" stopColor={color} stopOpacity="0"/></linearGradient></defs>
          <path d={lines[i]+'V42H0Z'} fill={'url(#area'+i+')'}/>
          <path d={lines[i]} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round"/>
        </svg>
      </div>)}
    </div>
    <div className="report-detail">
      <div><h3>Delivery activity <small>Last 7 days</small></h3>
        <div className="bars">{[130,180,151,218,165,245,195].map((n,i)=><div key={i} title={n+' sent'}>
          <span style={{height:n/2.7+'%'}}/><small>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]}<span className="sr-only"> {n} sent</span></small>
        </div>)}</div>
      </div>
      <div><h3>Campaigns <small>Sent</small></h3>
        {campaigns.map((item,i)=><div className="campaign-line" key={item.name}><i>{i+1}</i>{item.name}<b>{item.sent}</b></div>)}
      </div>
    </div>
  </>;
}
