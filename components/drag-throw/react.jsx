// React: <DragThrow /> — same class names as style.css. Copy js/core.js to ./core.
import { useEffect, useRef, useState } from "react";
import { spring, clamp } from "./core";

const rubber = (o, d, c = 0.55) => (o * d * c) / (d + c * Math.abs(o));
const band = (v, max, d) => (v < 0 ? rubber(v, d) : v > max ? max + rubber(v - max, d) : v);

function Print({ stageRef, start, snapTo, label, src, index, onRelease }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current, stage = stageRef.current;
    let x = start[0], y = start[1], r = start[2] || 0, drag = null;
    const render = () => (el.style.transform = `translate3d(${x}px,${y}px,0) rotate(${r}deg)`);
    const sx = spring(x, { stiffness: 140, damping: 22, onUpdate: (v) => { x = v; render(); } });
    const sy = spring(y, { stiffness: 140, damping: 22, onUpdate: (v) => { y = v; render(); } });
    const sr = spring(r, { stiffness: 120, damping: 14, onUpdate: (v) => { r = v; render(); } });
    render();
    const max = () => [stage.clientWidth - el.offsetWidth, stage.clientHeight - el.offsetHeight];
    const snap = (v) => (snapTo ? Math.round(v / snapTo) * snapTo : v);
    const down = (e) => { el.setPointerCapture(e.pointerId); sx.stop(); sy.stop(); el.classList.add("is-drag"); drag = { ox: e.clientX - x, oy: e.clientY - y, s: [[e.clientX, e.clientY, performance.now()]] }; };
    const move = (e) => {
      if (!drag) return; const [mx, my] = max();
      x = band(e.clientX - drag.ox, mx, stage.clientWidth); y = band(e.clientY - drag.oy, my, stage.clientHeight); render();
      drag.s.push([e.clientX, e.clientY, performance.now()]); if (drag.s.length > 5) drag.s.shift();
      const a = drag.s[0]; sr.set(clamp(((e.clientX - a[0]) / Math.max(0.016, (performance.now() - a[2]) / 1000)) * 0.006, -14, 14));
    };
    const up = () => {
      if (!drag) return; const a = drag.s[0], b = drag.s[drag.s.length - 1]; const dt = Math.max(16, b[2] - a[2]) / 1000;
      const vx = (b[0] - a[0]) / dt, vy = (b[1] - a[1]) / dt; drag = null; el.classList.remove("is-drag"); const [mx, my] = max();
      onRelease?.(Math.round(Math.hypot(vx, vy)));
      sx.jump(x); sy.jump(y);
      sx.set(clamp(snap(x + vx * 0.22), 0, mx), { velocity: vx }); sy.set(clamp(snap(y + vy * 0.22), 0, my), { velocity: vy });
      sr.set(clamp(vx * 0.003, -8, 8));
    };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return () => { sx.stop(); sy.stop(); sr.stop(); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
  }, [snapTo]);
  return (
    <div ref={ref} className="mdt-item" tabIndex={0} aria-label={`Draggable print: ${label}`}>
      <img src={src} alt="" draggable={false} loading="lazy" decoding="async" />
      <span className="mdt-cap"><span className="mdt-name">{label}</span><span className="mdt-meta">{index}</span></span>
    </div>
  );
}

export function DragThrow() {
  const stageRef = useRef(null);
  const [snap, setSnap] = useState(false);
  const [v, setV] = useState(0);
  const g = snap ? 40 : 0;
  return (
    <div className="ma-drag-throw ma-scene" data-snap={snap ? "" : undefined}>
      <div className="mdt-bar">
        <div className="mdt-id"><span className="ma-index">02</span><span className="ma-label">drag &amp; throw · light table</span></div>
        <label className="mdt-switch"><input type="checkbox" role="switch" className="mdt-snap" checked={snap} onChange={(e) => setSnap(e.target.checked)} /><span className="mdt-track" aria-hidden="true"><span className="mdt-thumb" /></span><span className="ma-label">snap to grid</span></label>
      </div>
      <div className="mdt-stage" ref={stageRef}>
        <h3 className="mdt-title" aria-hidden="true">fling the <em>prints.</em></h3>
        <Print stageRef={stageRef} start={[420, 30, -4]} snapTo={g} label="Dunes" index="01" src="/assets/img/dunes-sm.webp" onRelease={setV} />
        <Print stageRef={stageRef} start={[640, 120, 3]} snapTo={g} label="Plinth" index="02" src="/assets/img/sculpture-sm.webp" onRelease={setV} />
        <Print stageRef={stageRef} start={[860, 40, -2]} snapTo={g} label="Pines" index="03" src="/assets/img/forest-sm.webp" onRelease={setV} />
      </div>
      <div className="mdt-foot"><span className="ma-label">release</span><span className="ma-index mdt-readout">{v.toLocaleString("en-US")} px/s</span></div>
    </div>
  );
}
