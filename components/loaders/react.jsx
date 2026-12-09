// <Skeleton loading={!data}>{data && <Article {...data} />}</Skeleton>
// <ProgressRing value={62} />   <Spinner kind="morph" />
// Render inside .ma-loaders so style.css applies. Copy js/core.js as ./core.js
import { useEffect, useRef, useState } from "react";
import { spring } from "./core";

export function Skeleton({ loading, children }) {
  return (
    <div className="ld-card" aria-busy={loading}>
      <div className="ld-skel-wrap" aria-hidden="true">
        <div className="ld-sk ld-sk-media" />
        <div className="ld-sk-row"><div className="ld-sk ld-sk-av" /><div className="ld-sk-col"><div className="ld-sk ld-sk-line" style={{ width: "62%" }} /><div className="ld-sk ld-sk-line ld-sm" style={{ width: "38%" }} /></div></div>
        <div className="ld-sk ld-sk-line" />
      </div>
      <div className="ld-real">{children}</div>
      <span className="ld-sr" role="status">{loading ? "Loading" : "Loaded"}</span>
    </div>
  );
}

export function ProgressRing({ value, label = "Progress" }) {
  const bar = useRef(null);
  const [shown, setShown] = useState(0);
  const sp = useRef(null);
  useEffect(() => {
    sp.current = spring(0, { stiffness: 110, damping: 20, precision: 0.05, onUpdate: (v) => { bar.current.style.strokeDasharray = `${v} 100`; setShown(Math.round(v)); } });
    return () => sp.current.stop();
  }, []);
  useEffect(() => { sp.current.set(Math.max(0, Math.min(100, value))); }, [value]);
  const done = value >= 100;
  return (
    <div className={`ld-ring${done ? " is-done" : ""}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={shown}>
      <svg viewBox="0 0 80 80" width="96" height="96" aria-hidden="true"><circle className="ld-ring-track" cx="40" cy="40" r="34" /><circle ref={bar} className="ld-ring-bar" cx="40" cy="40" r="34" pathLength="100" /></svg>
      <span className="ld-ring-n" aria-hidden="true">{shown}<small>%</small></span>
      <svg className="ld-ring-check" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" pathLength="1" /></svg>
    </div>
  );
}

export function Spinner({ kind = "morph", label = "Loading" }) {
  if (kind === "arc") return <svg className="ld-arc" viewBox="0 0 32 32" width="32" height="32" role="img" aria-label={label}><circle cx="16" cy="16" r="12" fill="none" strokeWidth="3" pathLength="100" /></svg>;
  if (kind === "dots") return <span className="ld-dots" role="img" aria-label={label}><i /><i /><i /></span>;
  if (kind === "orbit") return <span className="ld-orbit" role="img" aria-label={label}><i /><i /><i /></span>;
  if (kind === "grid") return <span className="ld-cells" role="img" aria-label={label}>{[0, 1, 2, 1, 2, 3, 2, 3, 4].map((d, i) => <i key={i} style={{ "--d": d }} />)}</span>;
  return <span className={kind === "poly" ? "ld-poly" : "ld-morph"} role="img" aria-label={label} />;
}
