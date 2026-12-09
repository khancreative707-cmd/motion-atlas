// React: <HoloCard>{face}</HoloCard> — springs drive CSS variables; style.css does the rest.
import { useEffect, useRef } from "react";
import { spring, springs, reduced } from "./core"; // copy js/core.js into your project

export function HoloCard({ children, label = "Holographic card" }) {
  const ref = useRef(null);
  useEffect(() => {
    const card = ref.current; if (!card) return;
    const st = { x: 0.5, y: 0.5, o: 0 };
    const paint = () => {
      const dx = st.x - 0.5, dy = st.y - 0.5, s = card.style;
      s.setProperty("--ry", `${dx * 26}deg`); s.setProperty("--rx", `${-dy * 26}deg`);
      s.setProperty("--mx", `${st.x * 100}%`); s.setProperty("--my", `${st.y * 100}%`);
      s.setProperty("--bx", `${50 + dx * 90}%`); s.setProperty("--by", `${50 + dy * 90}%`); s.setProperty("--o", st.o);
    };
    const o = { stiffness: 170, damping: 18 };
    const sx = spring(0.5, { ...o, onUpdate: (v) => { st.x = v; paint(); } });
    const sy = spring(0.5, { ...o, onUpdate: (v) => { st.y = v; paint(); } });
    const so = spring(0, { ...springs.gentle, onUpdate: (v) => { st.o = v; paint(); } });
    const move = (e) => { if (reduced()) return; const b = card.getBoundingClientRect(); sx.set((e.clientX - b.left) / b.width); sy.set((e.clientY - b.top) / b.height); so.set(1); };
    const leave = () => { sx.set(0.5); sy.set(0.5); so.set(0); };
    card.addEventListener("pointermove", move); card.addEventListener("pointerleave", leave);
    return () => { card.removeEventListener("pointermove", move); card.removeEventListener("pointerleave", leave); sx.stop(); sy.stop(); so.stop(); };
  }, []);
  return (
    <div className="ma-holo-card"><div className="mhc-wrap">
      <article ref={ref} className="mhc-card" tabIndex={0} aria-label={label}>
        <div className="mhc-face">{children}</div>
        <div className="mhc-foil" aria-hidden="true" /><div className="mhc-sparkle" aria-hidden="true" /><div className="mhc-glare" aria-hidden="true" />
      </article>
    </div></div>
  );
}
