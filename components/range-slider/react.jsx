// React range slider (single or dual). Same class names as style.css (wrap in <div className="ma-range-slider">).
import { useRef, useState } from "react";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function RangeSlider({ min = 0, max = 100, step = 1, value, onChange, gap = 0, format = (v) => v, labels = ["Value", "Maximum"] }) {
  const vals = Array.isArray(value) ? value : [value];
  const rail = useRef(null);
  const [drag, setDrag] = useState(-1);
  const [tilt, setTilt] = useState(0);
  const last = useRef({ x: 0, t: 0 });
  const pct = (v) => (v - min) / (max - min);

  const commit = (i, raw) => {
    let v = clamp(Math.round((raw - min) / step) * step + min, min, max);
    if (vals.length > 1) v = i === 0 ? Math.min(v, vals[1] - gap) : Math.max(v, vals[0] + gap);
    const next = [...vals]; next[i] = v;
    onChange(Array.isArray(value) ? next : v);
  };
  const at = (x) => { const r = rail.current.getBoundingClientRect(); return min + clamp((x - r.left) / r.width, 0, 1) * (max - min); };

  const down = (e) => {
    const v = at(e.clientX);
    const i = vals.length > 1 && Math.abs(v - vals[1]) < Math.abs(v - vals[0]) ? 1 : 0;
    setDrag(i); e.currentTarget.setPointerCapture(e.pointerId); commit(i, v);
    last.current = { x: e.clientX, t: performance.now() };
  };
  const move = (e) => {
    if (drag < 0) return;
    const now = performance.now(), vx = (e.clientX - last.current.x) / Math.max(8, now - last.current.t);
    last.current = { x: e.clientX, t: now };
    setTilt(clamp(-vx * 14, -18, 18)); commit(drag, at(e.clientX));
  };
  const up = () => { setDrag(-1); setTilt(0); };
  const key = (i) => (e) => {
    const big = (max - min) / 10;
    const d = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: big, PageDown: -big }[e.key];
    if (d !== undefined) { e.preventDefault(); commit(i, vals[i] + d * (e.shiftKey ? 10 : 1)); }
    if (e.key === "Home") { e.preventDefault(); commit(i, min); }
    if (e.key === "End") { e.preventDefault(); commit(i, max); }
  };
  const a = vals.length > 1 ? pct(vals[0]) : 0, b = pct(vals[vals.length - 1]);

  return (
    <div className={`mrs-slider${vals.length > 1 ? " mrs-dual" : ""}`} style={{ "--a": a, "--b": b }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className="mrs-rail" ref={rail}>
        <div className="mrs-track"><div className="mrs-fill" /></div>
        {vals.map((v, i) => (
          <div key={i} className={`mrs-thumb${drag === i ? " is-active is-drag" : ""}`} style={{ "--p": pct(v) }}
            role="slider" tabIndex={0} aria-label={labels[i]} aria-valuenow={v} aria-valuetext={String(format(v))}
            aria-valuemin={i === 1 ? vals[0] + gap : min} aria-valuemax={i === 0 && vals.length > 1 ? vals[1] - gap : max} onKeyDown={key(i)}>
            <span className="mrs-tip" aria-hidden="true" style={{ "--tilt": `${drag === i ? tilt : 0}deg` }}>{format(v)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
// <RangeSlider min={0} max={1000} step={10} gap={50} value={range} onChange={setRange} format={(v)=>`$${v}`} labels={["Minimum price","Maximum price"]} />
