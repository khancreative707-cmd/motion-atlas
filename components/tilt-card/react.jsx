// React: <div className="ma-tilt-card"><TiltCard max={14}>…card content…</TiltCard></div>  (uses style.css class names; perspective lives on .mtc-figure)
import { useEffect, useRef } from "react";
import { spring, springs, reduced, clamp } from "./core"; // copy js/core.js into your project

export function TiltCard({ max = 14, glare = 0.55, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const card = ref.current;
    if (!card || reduced()) return;
    let rx = 0, ry = 0, ga = 0;
    const render = () => {
      card.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`;
      card.style.setProperty("--mtc-ga", ga);
    };
    const sx = spring(0, { ...springs.bouncy, damping: 18, onUpdate: (v) => { rx = v; render(); } });
    const sy = spring(0, { ...springs.bouncy, damping: 18, onUpdate: (v) => { ry = v; render(); } });
    const sa = spring(0, { ...springs.gentle, onUpdate: (v) => { ga = v; render(); } });
    const move = (e) => {
      const r = card.getBoundingClientRect();
      const px = clamp((e.clientX - r.left) / r.width, 0, 1), py = clamp((e.clientY - r.top) / r.height, 0, 1);
      sx.set((0.5 - py) * 2 * max); sy.set((px - 0.5) * 2 * max); sa.set(glare);
      card.style.setProperty("--mtc-gx", px * 100 + "%"); card.style.setProperty("--mtc-gy", py * 100 + "%");
    };
    const leave = () => { sx.set(0); sy.set(0); sa.set(0); };
    card.addEventListener("pointermove", move); card.addEventListener("pointerleave", leave);
    return () => { card.removeEventListener("pointermove", move); card.removeEventListener("pointerleave", leave); sx.stop(); sy.stop(); sa.stop(); };
  }, [max, glare]);
  return (
    <figure className="mtc-figure">
      <article ref={ref} className="mtc-card" tabIndex={0}>
        {children /* e.g. <div className="mtc-art"><img src="/assets/img/stars.webp" alt="" /></div><div className="mtc-content">…</div> */}
        <div className="mtc-glare" aria-hidden="true" />
      </article>
    </figure>
  );
}
