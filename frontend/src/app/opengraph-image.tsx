import { ImageResponse } from 'next/og';

export const alt='MailFlow — Write now. Send on time.';
export const size={width:1200,height:630};
export const contentType='image/png';

export default function Card(){
  return new ImageResponse(
    <div style={{display:'flex',flexDirection:'column',width:'100%',height:'100%',padding:'80px',background:'#e6f5f1',color:'#102f2c',fontSize:46,fontWeight:700}}>
      MailFlow
      <div style={{display:'flex',marginTop:68,fontSize:98,letterSpacing:-5}}>Write now.</div>
      <div style={{display:'flex',fontSize:98,letterSpacing:-5,color:'#086951'}}>Send on time.</div>
      <svg width="1200" height="630" viewBox="0 0 1200 630" style={{position:'absolute',left:0,top:0}}>
        <circle cx="1040" cy="370" r="102" fill="#ffcb84"/>
        <path d="M0 605 Q400 464 720 540 T1200 341V630H0Z" fill="#82be9d"/>
        <path d="M0 519 Q370 675 766 530 T1200 487V630H0Z" fill="#16685e"/>
        <path d="M812 171L1115 74 994 305 945 215Z" fill="#169776"/>
        <path d="M945 215L1115 74 968 233 897 273Z" fill="#fff"/>
      </svg>
    </div>,size);
}
