// <SpringNumber to={1284920} format={(v) => "$" + Math.round(v).toLocaleString()} />
// <Odometer value={48213} />
// Copy js/core.js as ./core.js; use inside .ma-counters so style.css applies.
import { useEffect, useRef, useState } from "react";
import { spring, reduced } from "./core";

function useInView(ref, threshold = 0.3) {
  const [inView, set] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && set(true), { threshold });
    ref.current && io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return inView;
}

export function SpringNumber({ from = 0, to, format = (v) => Math.round(v).toLocaleString() }) {
  const ref = useRef(null);
  const inView = useInView(ref);
  const [shown, setShown] = useState(from);
  useEffect(() => {
    if (!inView) return;
    const s = spring(0, { stiffness: 70, damping: 15, precision: 0.0005, onUpdate: (p) => setShown(from + (to - from) * p) });
    s.set(1);
    return () => s.stop();
  }, [inView, from, to]);
  return (
    <p className="ct-value" ref={ref}>
      <span className="ct-num" aria-hidden="true">{format(shown)}</span>
      <span className="ct-sr">{format(to)}</span>
    </p>
  );
}

export function Odometer({ value }) {
  const ref = useRef(null);
  const inView = useInView(ref);
  const str = Math.round(inView ? value : 0).toLocaleString("en-US");
  let k = 0;
  return (
    <p className="ct-value" ref={ref}>
      <span className="ct-odo" aria-hidden="true">
        {[...str].map((ch, i) => /\d/.test(ch) ? (
          <span className="ct-dg" key={i}>
            <span className="ct-reel" style={{ "--d": ch, "--k": k++ }}>
              {"0123456789".split("").map((d) => <span key={d}>{d}</span>)}
            </span>
          </span>
        ) : <span className="ct-sep" key={i}>{ch}</span>)}
      </span>
      <span className="ct-sr">{value.toLocaleString("en-US")}</span>
    </p>
  );
}

/** Sparkline: ink line; the hero card (.ct-hero) also gets the lime area fill from style.css. */
export function Sparkline({ points }) {
  const min = Math.min(...points), max = Math.max(...points);
  const pts = points.map((v, i) => [(i / (points.length - 1)) * 100, 36 - ((v - min) / (max - min || 1)) * 32]);
  const d = "M" + pts.map((p) => p.join(",")).join(" L");
  return (
    <div className="ct-spark" aria-hidden="true">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none"><path className="ct-line" d={d} pathLength="1" /></svg>
    </div>
  );
}
