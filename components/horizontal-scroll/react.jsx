// React: <HorizontalScroll>{cards as <a className="mhs-card"><span className="mhs-frame"><span className="mhs-art"><img …/></span></span><span className="mhs-meta">…</span></a>}</HorizontalScroll> — uses style.css.
import { useEffect, useRef } from "react";

export function HorizontalScroll({ children }) {
  const vp = useRef(null), section = useRef(null), sticky = useRef(null), track = useRef(null);
  useEffect(() => {
    let dist = 0, raf = 0;
    const update = () => {
      raf = 0;
      const local = Math.min(dist, Math.max(0, vp.current.scrollTop - section.current.offsetTop));
      track.current.style.transform = `translate3d(${-local}px,0,0)`;
    };
    const measure = () => {
      dist = Math.max(0, track.current.scrollWidth - vp.current.clientWidth);
      section.current.style.height = sticky.current.offsetHeight + dist + "px"; update();
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    const ro = new ResizeObserver(measure); ro.observe(vp.current); ro.observe(track.current);
    vp.current.addEventListener("scroll", onScroll, { passive: true });
    const el = vp.current;
    return () => { ro.disconnect(); el.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, []);
  return (
    <div className="ma-horizontal-scroll ma-scene">
      <div className="mhs-viewport" ref={vp}>
        <section className="mhs-section" ref={section}>
          <div className="mhs-sticky" ref={sticky}><div className="mhs-track" ref={track}>{children}</div></div>
        </section>
      </div>
    </div>
  );
}
