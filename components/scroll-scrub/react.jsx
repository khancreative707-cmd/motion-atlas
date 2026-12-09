// React: <ScrollScrub /> — style.css does the work through animation-timeline; this hook adds the fallback.
import { useEffect, useRef } from "react";

export function ScrollScrub({ children }) {
  const vp = useRef(null), panel = useRef(null);
  useEffect(() => {
    if (CSS.supports?.("animation-timeline: scroll()")) return; // native: nothing to do
    const el = vp.current; let raf = 0;
    const update = () => {
      raf = 0; const max = el.scrollHeight - el.clientHeight; const p = max > 0 ? el.scrollTop / max : 0;
      panel.current.style.setProperty("--mss-p", p); panel.current.style.setProperty("--mss-n", Math.round(p * 100));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    el.addEventListener("scroll", onScroll, { passive: true }); update();
    return () => { el.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, []);
  return (
    <div className="ma-scroll-scrub ma-scene">
      <div className="mss-viewport" ref={vp}>
        <div className="mss-track">
          <div className="mss-panel" ref={panel}>
            {children /* ring / path / counter markup from demo.html */}
            <div className="mss-num" />
          </div>
        </div>
      </div>
    </div>
  );
}
