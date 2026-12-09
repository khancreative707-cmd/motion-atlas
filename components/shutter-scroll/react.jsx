// <ShutterScroll>{feed items}</ShutterScroll> — scroll velocity as exposure time. Same class names as style.css.
// Each child should be a block (photo figure, headline…); it gets className "ss-item" from you.
import { useEffect, useId, useRef, useState } from "react";

const STOPS = [1000, 500, 250, 125, 60, 30, 15, 8];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export default function ShutterScroll({ children, height = 520 }) {
  const fid = "ss-" + useId().replace(/:/g, "");
  const host = useRef(null), vp = useRef(null), blur = useRef(null), o1 = useRef(null), o2 = useRef(null);
  const [read, setRead] = useState({ stop: 0, idx: 0, v: 0 });

  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = 0, lastTop = vp.current.scrollTop, v = 0, dir = 1, pull = 0, moving = false;
    const setFilter = (sy, sx, gy) => {
      if (sy < 0.15 && sx < 0.05) return host.current.style.setProperty("--ss-filter", "none");
      blur.current.setAttribute("stdDeviation", `${sx} ${sy}`);
      o1.current.setAttribute("dy", gy * 0.9); o2.current.setAttribute("dy", gy * 1.9);
      host.current.style.setProperty("--ss-filter", `url(#${fid})`);
    };
    const frame = (t) => {
      const dt = Math.min(0.05, (t - (last || t)) / 1000) || 1 / 60; last = t;
      const top = vp.current.scrollTop, inst = (top - lastTop) / dt; lastTop = top;
      if (Math.abs(inst) > 1) dir = Math.sign(inst);
      const k = Math.abs(inst) > Math.abs(v) ? 1 - Math.exp(-dt / 0.035) : 1 - Math.exp(-dt / 0.13);
      v += (inst - v) * k;
      const speed = Math.abs(v), idx = clamp(Math.log2(1 + speed / 90), 0, 7);
      const sigma = Math.min(15, Math.sqrt(speed * Math.pow(2, idx) / 1000) * 0.8);
      if (moving && speed < 30 && !reduce) pull = 1;
      moving = speed > 30; pull = Math.max(0, pull - dt / 0.42);
      const p = Math.sin(pull * Math.PI) * 0.9;
      if (!reduce) setFilter(sigma + p, p, dir * sigma * 1.6);
      setRead({ stop: STOPS[Math.round(idx)], idx, v: Math.round(speed) });
      if (speed > 2 || pull > 0) raf = requestAnimationFrame(frame);
      else { raf = 0; last = 0; setFilter(0, 0, 0); setRead({ stop: 1000, idx: 0, v: 0 }); }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(frame); };
    const el = vp.current;
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => { el.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, [fid]);

  return (
    <div ref={host} className="ma-shutter-scroll" style={{ height }}>
      <svg className="ss-defs" width="0" height="0" aria-hidden="true">
        <filter id={fid} x="-2%" y="-25%" width="104%" height="150%" colorInterpolationFilters="sRGB">
          <feGaussianBlur ref={blur} in="SourceGraphic" stdDeviation="0 0" result="b" />
          <feOffset ref={o1} in="b" dy="0" result="o1" /><feOffset ref={o2} in="b" dy="0" result="o2" />
          <feComponentTransfer in="o1" result="g1"><feFuncA type="linear" slope="0.26" /></feComponentTransfer>
          <feComponentTransfer in="o2" result="g2"><feFuncA type="linear" slope="0.12" /></feComponentTransfer>
          <feMerge><feMergeNode in="g2" /><feMergeNode in="g1" /><feMergeNode in="b" /></feMerge>
        </filter>
      </svg>
      <aside className="ss-back" aria-label="Shutter readout" style={{ "--ss-idx": read.idx }}>
        <div className="ss-speed"><span className="ss-frac">1/{read.stop}</span><small>sec</small></div>
        <ol className="ss-ladder" aria-hidden="true">
          {STOPS.map((s) => <li key={s} className={s === read.stop ? "on" : ""}>{s}</li>)}
          <span className="ss-needle" />
        </ol>
        <dl className="ss-meter"><div><dt>Velocity</dt><dd><span>{read.v}</span> px/s</dd></div></dl>
      </aside>
      <div ref={vp} className="ss-viewport" tabIndex={0} aria-label="Photo feed">
        {/* children are .ss-item blocks; they read the filter through the --ss-filter variable */}
        <div className="ss-track">{children}</div>
      </div>
    </div>
  );
}
// CSS note: in React every .ss-item carries the filter (style.css only applies it to .ss-live items);
// add `.ma-shutter-scroll .ss-item { filter: var(--ss-filter); }` or keep an IntersectionObserver like script.js.
