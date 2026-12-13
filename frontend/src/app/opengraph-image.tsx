import { ImageResponse } from 'next/og';

export const alt='MailFlow — Write now. Send on time.';
export const size={width:1200,height:630};
export const contentType='image/png';

export default function Card(){
  return new ImageResponse(
    <div style={{display:'flex',flexDirection:'column',width:'100%',height:'100%',padding:'80px',background:'#faf9f5',color:'#232521',fontSize:46,fontWeight:700}}>
      MailFlow
      <div style={{display:'flex',marginTop:68,fontSize:98,letterSpacing:-5}}>Write now.</div>
      <div style={{display:'flex',fontSize:98,letterSpacing:-5,color:'#bf3716'}}>Send on time.</div>
      <svg width="1200" height="630" viewBox="0 0 1200 630" style={{position:'absolute',left:0,top:0}}>
        <g transform="rotate(-10 915 310)">
          <path d="M735 240L911 94 1090 240V490H735Z" fill="#c63813"/>
          <rect x="764" y="158" width="295" height="260" fill="#f3e9d6"/>
          <circle cx="912" cy="253" r="73" fill="#fffcf3" stroke="#222520" strokeWidth="6"/>
          <path d="M875 226L911 253 952 212" stroke="#222520" strokeWidth="11" fill="none"/>
          <path d="M735 240L912 392 1090 240V490H735Z" fill="#e33e15"/>
          <path d="M735 490L912 345 1090 490Z" fill="#fa5427"/>
        </g>
      </svg>
    </div>,size);
}
