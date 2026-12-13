export default function Skeleton() {
  return <div role="status" className="skeleton">
    <span className="sr-only">Loading…</span>
    {[56,43,52,37].map(width=><div key={width} aria-hidden="true">
      <div style={{width:width+'%'}}/><div/>
    </div>)}
  </div>;
}
