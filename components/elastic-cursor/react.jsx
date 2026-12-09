// <ElasticCursor> …<button data-snap>Get started</button>… </ElasticCursor>
// Same class names as style.css. The full version (magnetic pull + touch ghost) is script.js; this is the core follower.
import { useEffect, useRef } from "react";

export function ElasticCursor({ children, lag = 10, maxStretch = 0.55 }) {
  const host = useRef(null), ring = useRef(null), shape = useRef(null), dot = useRef(null);
  useEffect(() => {
    if (!matchMedia("(pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = host.current;
    let px = 0, py = 0, rx = 0, ry = 0, sx = 1, sy = 1, ang = 0, snap = null, raf, last = performance.now();
    const move = (e) => {
      const h = el.getBoundingClientRect(); px = e.clientX - h.left; py = e.clientY - h.top;
      el.classList.add("is-active");
      const t = e.target.closest("[data-snap]");
      if (t !== snap) {
        snap = t; ring.current.classList.toggle("is-snapped", !!t);
        const r = t?.getBoundingClientRect();
        Object.assign(shape.current.style, t ? { width: `${r.width + 14}px`, height: `${r.height + 14}px`, borderRadius: "999px" } : { width: "", height: "", borderRadius: "" });
      }
    };
    const leave = () => el.classList.remove("is-active");
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      let tx = px, ty = py;
      if (snap) { const r = snap.getBoundingClientRect(), h = el.getBoundingClientRect(); tx = r.left - h.left + r.width / 2; ty = r.top - h.top + r.height / 2; }
      const k = 1 - Math.exp(-dt * (snap ? 16 : lag));
      const nx = rx + (tx - rx) * k, ny = ry + (ty - ry) * k, vx = (nx - rx) / dt, vy = (ny - ry) / dt; rx = nx; ry = ny;
      const speed = Math.hypot(vx, vy), st = snap ? 0 : Math.min(speed / 2200, maxStretch);
      sx += (1 + st - sx) * 0.3; sy += (1 - st * 0.55 - sy) * 0.3;
      if (speed > 40 && !snap) ang = Math.atan2(vy, vx);
      ring.current.style.transform = `translate3d(${rx}px, ${ry}px, 0) rotate(${ang}rad) scale(${sx}, ${sy})`;
      dot.current.style.transform = `translate3d(${px}px, ${py}px, 0)`;
      raf = requestAnimationFrame(tick);
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerleave", leave); raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, [lag, maxStretch]);
  return (
    <div ref={host} className="ma-elastic-cursor ma-scene">
      {children}
      <div ref={ring} className="ec-ring" aria-hidden="true"><div ref={shape} className="ec-ring-shape" /></div>
      <div ref={dot} className="ec-dot" aria-hidden="true" />
    </div>
  );
}
