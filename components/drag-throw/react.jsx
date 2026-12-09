// React: <DragThrow /> — same class names as style.css. Copy js/core.js to ./core.
import { useEffect, useRef, useState } from "react";
import { spring, clamp } from "./core";

const rubber = (o, d, c = 0.55) => (o * d * c) / (d + c * Math.abs(o));
const band = (v, max, d) => (v < 0 ? rubber(v, d) : v > max ? max + rubber(v - max, d) : v);

function Throwable({ stageRef, start, snapTo, label, hue }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current, stage = stageRef.current;
    let x = start[0], y = start[1], drag = null;
    const render = () => (el.style.transform = `translate3d(${x}px,${y}px,0)`);
    const sx = spring(x, { stiffness: 140, damping: 22, onUpdate: (v) => { x = v; render(); } });
    const sy = spring(y, { stiffness: 140, damping: 22, onUpdate: (v) => { y = v; render(); } });
    render();
    const max = () => [stage.clientWidth - el.offsetWidth, stage.clientHeight - el.offsetHeight];
    const snap = (v) => (snapTo ? Math.round(v / snapTo) * snapTo : v);
    const down = (e) => { el.setPointerCapture(e.pointerId); sx.stop(); sy.stop(); drag = { ox: e.clientX - x, oy: e.clientY - y, s: [[e.clientX, e.clientY, performance.now()]] }; };
    const move = (e) => {
      if (!drag) return; const [mx, my] = max();
      x = band(e.clientX - drag.ox, mx, stage.clientWidth); y = band(e.clientY - drag.oy, my, stage.clientHeight); render();
      drag.s.push([e.clientX, e.clientY, performance.now()]); if (drag.s.length > 5) drag.s.shift();
    };
    const up = () => {
      if (!drag) return; const a = drag.s[0], b = drag.s[drag.s.length - 1]; const dt = Math.max(16, b[2] - a[2]) / 1000;
      const vx = (b[0] - a[0]) / dt, vy = (b[1] - a[1]) / dt; drag = null; const [mx, my] = max();
      sx.jump(x); sy.jump(y);
      sx.set(clamp(snap(x + vx * 0.22), 0, mx), { velocity: vx }); sy.set(clamp(snap(y + vy * 0.22), 0, my), { velocity: vy });
    };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return () => { sx.stop(); sy.stop(); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
  }, [snapTo]);
  return <div ref={ref} className="mdt-item" tabIndex={0} style={{ "--h": hue }}><span className="mdt-name">{label}</span></div>;
}

export function DragThrow() {
  const stageRef = useRef(null);
  const [snap, setSnap] = useState(false);
  return (
    <div className="ma-drag-throw" data-snap={snap ? "" : undefined}>
      <div className="mdt-bar"><label className="mdt-switch"><input type="checkbox" className="mdt-snap" checked={snap} onChange={(e) => setSnap(e.target.checked)} /><span className="mdt-track"><span className="mdt-thumb" /></span>Snap to grid</label></div>
      <div className="mdt-stage" ref={stageRef}>
        <Throwable stageRef={stageRef} start={[40, 120]} snapTo={snap ? 40 : 0} label="Orbit" hue={268} />
        <Throwable stageRef={stageRef} start={[220, 60]} snapTo={snap ? 40 : 0} label="Drift" hue={190} />
      </div>
    </div>
  );
}
