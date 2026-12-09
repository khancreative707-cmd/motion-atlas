// React: <Knob label="Cutoff" value={v} onChange={setV} />  and  <Pad name="KICK">1</Pad>
import { useRef, useState } from "react";

export function Knob({ label, value, onChange }) {
  const drag = useRef(null);
  const ref = useRef(null);
  const set = (v) => onChange(Math.round(Math.max(0, Math.min(100, v))));
  const ang = (e) => { const r = ref.current.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
  return (
    <div className="mnm-knob-wrap">
      <div className="mnm-ticks" aria-hidden="true" />
      <div ref={ref} className="mnm-knob" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}
        style={{ "--v": value / 100 }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { a: ang(e), v: value }; }}
        onPointerMove={(e) => {
          if (!drag.current) return; const a = ang(e); let d = a - drag.current.a;
          if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
          drag.current.a = a; drag.current.v = Math.max(0, Math.min(100, drag.current.v + (d / (Math.PI * 1.5)) * 100)); set(drag.current.v);
        }}
        onPointerUp={() => (drag.current = null)}
        onKeyDown={(e) => { const s = { ArrowUp: 2, ArrowRight: 2, ArrowDown: -2, ArrowLeft: -2 }[e.key]; if (s) { e.preventDefault(); set(value + s); } }}>
        <span className="mnm-cap"><i className="mnm-mark" /></span>
      </div>
    </div>
  );
}

export function Pad({ name, children, accent }) {
  const [on, setOn] = useState(false);
  return <button type="button" className={`mnm-key${accent ? " mnm-key-accent" : ""}`} aria-pressed={on} aria-label={name} onClick={() => setOn(!on)}>{children}</button>;
}
// Wrap in <div className="ma-neumorphism"><section className="mnm-device">…</section></div>
