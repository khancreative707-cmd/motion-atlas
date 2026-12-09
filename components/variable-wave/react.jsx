// <VariableWave text="Weight that follows you" min={200} max={900} radius={150} />
import { useEffect, useRef } from "react";

export function VariableWave({ text, min = 200, max = 900, radius = 150, className = "vw-text" }) {
  const ref = useRef(null);
  useEffect(() => {
    const host = ref.current;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const letters = [...host.querySelectorAll(".vw-ch")].map((el) => ({ el, w: min, cx: 0, cy: 0 }));
    const measure = () => { const hr = host.getBoundingClientRect(); letters.forEach((l) => { const r = l.el.getBoundingClientRect(); l.cx = r.left - hr.left + r.width / 2; l.cy = r.top - hr.top + r.height / 2; }); };
    measure();
    let px = null, py = null, raf, last = performance.now();
    const fine = matchMedia("(pointer: fine)").matches;
    const move = (e) => { const r = host.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; };
    const leave = () => (px = py = null);
    host.addEventListener("pointermove", move); host.addEventListener("pointerleave", leave);
    window.addEventListener("resize", measure);
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
      const k = 1 - Math.exp(-dt * 14);
      for (const l of letters) {
        let f;
        if (px !== null && fine) { const d = Math.hypot(l.cx - px, (l.cy - py) * 1.3); f = Math.exp(-(d * d) / (radius * radius)); }
        else f = Math.pow(0.5 + 0.5 * Math.sin((l.cx / host.clientWidth) * 7 - t * 2.1), 3);
        l.w += (min + (max - min) * f - l.w) * k;
        const n = (l.w - min) / (max - min);
        Object.assign(l.el.style, { fontWeight: Math.round(l.w), fontVariationSettings: `"wght" ${Math.round(l.w)}`, webkitTextStroke: `${n * 0.022}em currentColor` });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); host.removeEventListener("pointermove", move); host.removeEventListener("pointerleave", leave); window.removeEventListener("resize", measure); };
  }, [text, min, max, radius]);

  return (
    <h3 ref={ref} className={className} aria-label={text}>
      <span aria-hidden="true">{[...text].map((c, i) => <span key={i} className="vw-ch">{c === " " ? "\u00a0" : c}</span>)}</span>
    </h3>
  );
}
