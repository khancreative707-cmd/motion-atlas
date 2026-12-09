// React: <AmbientCard art="url(/assets/img/dunes-sm.webp)" title="Last Light" aside="slow, mostly sand" meta="LP · 12" />
import { useEffect, useRef } from "react";
import { spring, springs, reduced } from "./core"; // copy js/core.js into your project

export function AmbientCard({ art, title, aside, meta }) {
  const ref = useRef(null);
  useEffect(() => {
    const card = ref.current; if (!card || reduced() || !matchMedia("(pointer: fine)").matches) return;
    const set = (k, v) => card.style.setProperty(k, v);
    const g = { stiffness: 140, damping: 18 };
    const sx = spring(0, { ...g, onUpdate: (v) => set("--gx", `${v}px`) });
    const sy = spring(14, { ...g, onUpdate: (v) => set("--gy", `${v}px`) });
    const ss = spring(0.92, { ...springs.gentle, onUpdate: (v) => set("--gs", v) });
    const so = spring(0.55, { ...springs.gentle, onUpdate: (v) => set("--go", v) });
    const move = (e) => { const r = card.getBoundingClientRect(); sx.set(((e.clientX - r.left) / r.width - 0.5) * 46); sy.set(14 + ((e.clientY - r.top) / r.width - 0.5) * 40); ss.set(1.08); so.set(0.95); };
    const leave = () => { sx.set(0); sy.set(14); ss.set(0.92); so.set(0.55); };
    card.addEventListener("pointermove", move); card.addEventListener("pointerleave", leave);
    return () => { card.removeEventListener("pointermove", move); card.removeEventListener("pointerleave", leave); [sx, sy, ss, so].forEach((s) => s.stop()); };
  }, []);
  return (
    <article ref={ref} className="mag-card" tabIndex={0} style={{ "--art": art }}>
      <div className="mag-glow" aria-hidden="true" />
      <div className="mag-media" role="img" aria-label={`${title} cover art`} />
      <div className="mag-info"><span><strong>{title}</strong> · <i>{aside}</i></span><span className="mag-meta">{meta}</span></div>
    </article>
  );
}
// Wrap cards in <div className="ma-ambient-glow is-js"><div className="mag-row">…</div></div>
