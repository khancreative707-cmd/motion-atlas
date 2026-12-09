// <Coverflow items={[{ title: "The Hall", sub: "004 / 007 — Tokyo, 13:05", src: "/assets/img/hall-sm.webp", alt: "Figure in a light shaft" }]} start={3} />
// Render inside <div className="ma-coverflow"> so style.css applies. Copy js/core.js as ./core.js
import { useEffect, useRef, useState } from "react";
import { spring, clamp } from "./core";

export function Coverflow({ items, start = 0 }) {
  const stage = useRef(null);
  const slideRefs = useRef([]);
  const sp = useRef(null);
  const [index, setIndex] = useState(start);
  const n = items.length;

  useEffect(() => {
    const layout = (pos) => {
      const w = slideRefs.current[0]?.offsetWidth || 210;
      slideRefs.current.forEach((s, i) => {
        if (!s) return;
        const o = i - pos, a = Math.abs(o), sg = Math.sign(o);
        const x = sg * (Math.min(a, 1) * w * 0.72 + Math.max(a - 1, 0) * w * 0.34);
        s.style.transform = `translate3d(${x}px,0,${-Math.min(a, 3.5) * 120}px) rotateY(${-clamp(o, -1, 1) * 50}deg)`;
        s.style.zIndex = 100 - Math.round(a * 10);
        s.style.opacity = clamp(4 - a, 0, 1);
        s.style.setProperty("--shade", Math.min(a, 1.6) * 0.32);
      });
    };
    sp.current = spring(start, { stiffness: 210, damping: 26, precision: 0.001, onUpdate: layout });
    layout(start);
    return () => sp.current.stop();
  }, []);

  const goTo = (i, velocity) => { const c = clamp(Math.round(i), 0, n - 1); setIndex(c); sp.current.set(c, velocity !== undefined ? { velocity } : undefined); };

  const drag = useRef(null);
  const onPointerDown = (e) => { sp.current.stop(); drag.current = { x0: e.clientX, p0: sp.current.value, last: e.clientX, t: performance.now(), v: 0 }; e.currentTarget.setPointerCapture(e.pointerId); };
  const onPointerMove = (e) => {
    const d = drag.current; if (!d) return;
    const step = (slideRefs.current[0]?.offsetWidth || 210) * 0.72, now = performance.now();
    d.v = -(e.clientX - d.last) / step / (Math.max(1, now - d.t) / 1000); d.last = e.clientX; d.t = now;
    sp.current.jump(d.p0 - (e.clientX - d.x0) / step);
  };
  const onPointerUp = () => { const d = drag.current; drag.current = null; if (d) goTo(sp.current.value + clamp(d.v * 0.22, -3, 3), d.v); };

  return (
    <section className="cf-carousel" aria-roledescription="carousel" aria-label="Featured">
      <div className="cf-stage" ref={stage} tabIndex={0} aria-label="Use left and right arrow keys to browse"
        onKeyDown={(e) => { if (e.key === "ArrowLeft") goTo(index - 1); if (e.key === "ArrowRight") goTo(index + 1); }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <div className="cf-track">
          {items.map((it, i) => (
            <div key={i} ref={(el) => (slideRefs.current[i] = el)} className="cf-slide" role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${n}: ${it.title}`} aria-hidden={i !== index ? "true" : "false"}>
              <div className="cf-cover"><img src={it.src} alt={it.alt || ""} loading="lazy" decoding="async" draggable="false" /><span className="cf-cover-n" aria-hidden="true">{String(i + 1).padStart(3, "0")}</span><span className="cf-cover-t" aria-hidden="true">{it.title}</span></div>
            </div>
          ))}
        </div>
      </div>
      <div className="cf-info" aria-live="polite"><h4 className="cf-title">{items[index].title}</h4><p className="cf-sub">{items[index].sub}</p></div>
      <div className="cf-controls">
        <button className="cf-nav" aria-label="Previous slide" disabled={index === 0} onClick={() => goTo(index - 1)}>‹</button>
        <div className="cf-dots" role="group" aria-label="Choose slide">
          {items.map((_, i) => <button key={i} className="cf-dot" aria-label={`Go to slide ${i + 1}`} aria-current={i === index ? "true" : undefined} onClick={() => goTo(i)} />)}
        </div>
        <button className="cf-nav" aria-label="Next slide" disabled={index === n - 1} onClick={() => goTo(index + 1)}>›</button>
      </div>
    </section>
  );
}
