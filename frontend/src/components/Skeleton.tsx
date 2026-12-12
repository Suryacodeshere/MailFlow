export default function Skeleton() {
  return <div role="status" className="space-y-4 p-5 motion-safe:animate-pulse">
    <span className="sr-only">Loading…</span>
    {[70,45,65,40].map(width=><div key={width} className="space-y-2">
      <div className="h-4 rounded-full bg-slate-200" style={{width:width+'%'}}/>
      <div className="h-3 w-1/3 rounded-full bg-slate-100"/>
    </div>)}
  </div>;
}
