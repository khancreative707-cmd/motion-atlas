// React: <PullToRefresh onRefresh={async () => fetchMore()}>{items}</PullToRefresh>
// Uses style.css class names (wrap in .ma-pull-to-refresh .mpr-phone for the phone frame).
import { useEffect, useRef, useState } from "react";
import { spring, springs, clamp } from "./core";

export function PullToRefresh({ onRefresh, threshold = 72, children }) {
  const scrollerRef = useRef(null), ringRef = useRef(null), indRef = useRef(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const sc = scrollerRef.current; let y = 0, td = null, busy = false;
    const render = () => {
      sc.style.transform = y ? `translate3d(0,${y}px,0)` : "";
      const p = clamp(y / threshold, 0, 1);
      indRef.current.style.opacity = clamp(y / 30, 0, 1);
      indRef.current.style.transform = `translate(-50%, ${-48 + Math.min(y, 62) * 0.75}px)`;
      ringRef.current.style.strokeDashoffset = 100 - p * 85;
    };
    const sp = spring(0, { ...springs.snappy, damping: 30, onUpdate: (v) => { y = v; render(); } });
    const resist = (d) => (d * 0.55) / (1 + d / 520);
    const start = (e) => { td = !busy && sc.scrollTop <= 0 ? { y0: e.touches[0].clientY } : null; };
    const move = (e) => { if (!td) return; const d = e.touches[0].clientY - td.y0; if (d <= 0) return; e.preventDefault(); y = resist(d); sp.jump(y); };
    const end = async () => {
      if (!td) return; td = null;
      if (y < threshold) return sp.set(0);
      busy = true; setLoading(true); sp.set(52);
      try { await onRefresh?.(); } finally { busy = false; setLoading(false); sp.set(0); }
    };
    sc.addEventListener("touchstart", start, { passive: true }); sc.addEventListener("touchmove", move, { passive: false }); sc.addEventListener("touchend", end);
    return () => { sp.stop(); sc.removeEventListener("touchstart", start); sc.removeEventListener("touchmove", move); sc.removeEventListener("touchend", end); };
  }, [onRefresh, threshold]);
  return (
    <div className="ma-pull-to-refresh" data-state={loading ? "loading" : "idle"}>
      <div className="mpr-wrap">
        <div className="mpr-indicator" ref={indRef}><svg className="mpr-spin" viewBox="0 0 32 32" width="28" height="28"><circle className="mpr-ring-bg" cx="16" cy="16" r="11" /><circle ref={ringRef} className="mpr-ring" cx="16" cy="16" r="11" pathLength="100" /></svg></div>
        <div className="mpr-scroller" ref={scrollerRef}>{children}</div>
      </div>
    </div>
  );
}
