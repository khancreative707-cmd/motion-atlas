// React: <ParallaxScene>{/* .mpa-layer elements with data-depth */}</ParallaxScene> — uses style.css.
import { useEffect, useRef } from "react";

export function ParallaxScene({ range = 260, children }) {
  const vp = useRef(null), scene = useRef(null);
  useEffect(() => {
    const el = vp.current; let raf = 0;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const layers = [...scene.current.querySelectorAll(".mpa-layer")];
    const update = () => {
      raf = 0; const max = el.scrollHeight - el.clientHeight; const p = max > 0 ? el.scrollTop / max : 0;
      layers.forEach((l) => (l.style.transform = `translate3d(0, ${-p * (+l.dataset.depth || 0) * range * (reduce ? 0.25 : 1)}px, 0)`));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    el.addEventListener("scroll", onScroll, { passive: true }); update();
    return () => { el.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, [range]);
  return (
    <div className="ma-parallax-layers ma-scene">
      <div className="mpa-viewport" ref={vp}><div className="mpa-track"><div className="mpa-scene" ref={scene}>{children}</div></div></div>
    </div>
  );
}
