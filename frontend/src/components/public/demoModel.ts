export type TestMail = {
  id:string; subject:string; body:string; scheduledAt:string; sentAt:string|null;
  status:'SCHEDULED'|'PROCESSING'|'SENT'|'FAILED'|'UNKNOWN';
  preview?:string;
};
export type Session = {items:TestMail[];limit:number;expiresAt:number;serverTime:number};

export const campaigns = [
  {name:'Product launch',sent:652,scheduled:72,failed:4},
  {name:'Weekly newsletter',sent:417,scheduled:40,failed:2},
  {name:'Workshop reminders',sent:215,scheduled:16,failed:0},
];
export const templates = [
  {subject:'Welcome to MailFlow',body:'Hi there,\n\nThis message traveled through PostgreSQL, Redis and a BullMQ worker before reaching the test inbox.\n\nThanks for trying MailFlow!'},
  {subject:'A quick project update',body:'Hi team,\n\nThe new dashboard is ready for review. Let’s walk through the changes together on Friday.'},
  {subject:'Workshop reminder',body:'Hi everyone,\n\nOur design workshop starts tomorrow at 10 AM. Please bring your sketches.'},
];
export const pending=(m:TestMail)=>m.status==='SCHEDULED'||m.status==='PROCESSING';
export function status(m:TestMail,now:number) {
  const remaining=Math.ceil((Date.parse(m.scheduledAt)-now)/1000);
  switch(m.status){
    case 'SCHEDULED': return remaining>0?'Scheduled · '+remaining+'s':'Queued';
    case 'PROCESSING': return 'Sending…';
    case 'SENT': return 'Sent';
    case 'FAILED': return 'Failed';
    case 'UNKNOWN': return 'Needs review';
  }
}
