// Wrap any region: <ContextualCursor> ... <a data-cursor="view">…</a> <button data-cursor="play">…</button> </ContextualCursor>
import { useEffect, useRef, useState } from "react";

export function ContextualCursor({ children, follow = 22 }) {
  const host = useRef(null), dot = useRef(null);
  const [type, setType] = useState("none");
  const [active, setActive] = useState(false);
  const [label, setLabel] = useState("View");
  useEffect(() => {
    if (!matchMedia("(pointer: fine)").matches) return; // see script.js for the touch ghost preview
    const el = host.current; let x = 0, y = 0, tx = 0, ty = 0, raf, last = performance.now();
    const move = (e) => {
      const r = el.getBoundingClientRect(); tx = e.clientX - r.left; ty = e.clientY - r.top;
      const t = e.target.closest("[data-cursor]");
      setType(t ? t.dataset.cursor : "none"); if (t?.dataset.cursorLabel) setLabel(t.dataset.cursorLabel); else setLabel("View");
      setActive((a) => { if (!a) { x = tx; y = ty; } return true; });
    };
    const leave = () => { setActive(false); setType("none"); };
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const k = 1 - Math.exp(-dt * follow); x += (tx - x) * k; y += (ty - y) * k;
      if (dot.current) dot.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      raf = requestAnimationFrame(tick);
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerleave", leave);
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, [follow]);
  return (
    <div ref={host} className={`ma-contextual-cursor${active ? " is-active" : ""}`}>
      {children}
      <div ref={dot} className={`cc-cursor${active ? " is-on" : ""}`} data-type={type} aria-hidden="true">
        <div className="cc-pill">
          <span className="cc-lbl cc-lbl-view">{label}</span>
          <span className="cc-lbl cc-lbl-play">Play</span>
          <span className="cc-lbl cc-lbl-drag">Drag</span>
        </div>
      </div>
    </div>
  );
}
