// <BlendCursor><h1 data-blend="lens">Make it feel alive.</h1><a data-blend="link" href="/work">Work</a></BlendCursor>
import { useEffect, useRef } from "react";

const SIZES = { lens: 150, image: 180, link: 64 }; // add data-blend="image" to a photo for the negative lens

export function BlendCursor({ children, size = 22, follow = 16 }) {
  const host = useRef(null), cur = useRef(null), disc = useRef(null);
  useEffect(() => {
    if (!matchMedia("(pointer: fine)").matches) return;
    const el = host.current; let x = 0, y = 0, tx = 0, ty = 0, raf, last = performance.now(), on = false;
    const move = (e) => {
      const r = el.getBoundingClientRect(); tx = e.clientX - r.left; ty = e.clientY - r.top;
      if (!on) { x = tx; y = ty; on = true; el.classList.add("is-active"); cur.current.classList.add("is-on"); }
      const t = e.target.closest("[data-blend]");
      disc.current.style.setProperty("--s", ((t ? SIZES[t.dataset.blend] : size) / 180).toString());
    };
    const leave = () => { on = false; el.classList.remove("is-active"); cur.current.classList.remove("is-on"); };
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; const k = 1 - Math.exp(-dt * follow);
      x += (tx - x) * k; y += (ty - y) * k; cur.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      raf = requestAnimationFrame(tick);
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerleave", leave); raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, [size, follow]);
  return (
    <div ref={host} className="ma-blend-cursor ma-scene">
      {children}
      <div ref={cur} className="bc-cursor" aria-hidden="true"><div ref={disc} className="bc-disc" style={{ "--s": size / 180 }} /></div>
    </div>
  );
}
