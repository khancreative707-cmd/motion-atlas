// React: <Spotlight> — the pointer-driven tile. The other three tiles are pure CSS; paste demo.html markup as JSX.
import { useEffect, useRef } from "react";

export function Spotlight({ children = "look here." }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let x = 0.5, y = 0.45, tx = x, ty = y, over = false, raf = 0, t0 = performance.now();
    const move = (e) => { const r = el.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width; ty = (e.clientY - r.top) / r.height; over = true; };
    const leave = () => (over = false);
    const tick = (now) => {
      const t = (now - t0) / 1000;
      if (!over) { tx = 0.5 + Math.cos(t * 0.7) * 0.3; ty = 0.48 + Math.sin(t * 1.1) * 0.24; }
      x += (tx - x) * (over ? 0.18 : 0.06); y += (ty - y) * (over ? 0.18 : 0.06);
      el.style.setProperty("--mx", `${x * 100}%`); el.style.setProperty("--my", `${y * 100}%`);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    el.addEventListener("pointermove", move); el.addEventListener("pointerleave", leave);
    return () => { cancelAnimationFrame(raf); el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, []);
  return (
    <div className="ma-gradients" style={{ display: "block", minHeight: 0, padding: 0 }}>
      <div ref={ref} className="mgr-art mgr-spot" aria-hidden="true">
        <span className="mgr-spot-grid" /><span className="mgr-spot-light" /><span className="mgr-spot-word">{children}</span>
      </div>
    </div>
  );
}
