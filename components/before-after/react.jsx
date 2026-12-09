// <BeforeAfter before={<img className="ba-img" src="/assets/img/dunes.webp" alt="" />} after={<img className="ba-img" src="/assets/img/dunes.webp" alt="" />} labels={["Raw · Log-C","Graded"]} />
// The demo grades one photo two ways with CSS filters on .ba-before / .ba-after .ba-img; pass two different images to compare real edits.
// Wrap in <div className="ma-before-after"> so style.css applies. Copy js/core.js as ./core.js
import { useEffect, useRef, useState } from "react";
import { spring, clamp } from "./core";

export function BeforeAfter({ before, after, labels = ["Before", "After"], initial = 50, caption }) {
  const frame = useRef(null);
  const sp = useRef(null);
  const [value, setValue] = useState(initial);
  const [shown, setShown] = useState(initial);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    sp.current = spring(initial, { stiffness: 520, damping: 42, onUpdate: (v) => {
      setShown(v);
      frame.current?.style.setProperty("--pos", v + "%");
    } });
    return () => sp.current.stop();
  }, []);
  const go = (v) => { const c = clamp(v, 0, 100); setValue(c); sp.current.set(c); };
  const fromEvent = (e) => { const r = frame.current.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * 100; };

  const onKeyDown = (e) => {
    const step = e.shiftKey ? 10 : 2;
    const m = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step, PageDown: -10, PageUp: 10 };
    if (e.key in m) go(value + m[e.key]); else if (e.key === "Home") go(0); else if (e.key === "End") go(100); else return;
    e.preventDefault();
  };
  const r = Math.round(value);
  return (
    <figure className="ba-figure">
      <div ref={frame} className={`ba-frame${dragging ? " is-dragging" : ""}`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); go(fromEvent(e)); }}
        onPointerMove={(e) => dragging && go(fromEvent(e))}
        onPointerUp={() => setDragging(false)} onPointerCancel={() => setDragging(false)}>
        <div className="ba-layer ba-before" aria-hidden="true">{before}</div>
        <div className="ba-layer ba-after" aria-hidden="true">{after}</div>
        <span className={`ba-tag ba-tag-l${shown < 16 ? " is-hidden" : ""}`} aria-hidden="true"><i />{labels[0]}</span>
        <span className={`ba-tag ba-tag-r${shown > 84 ? " is-hidden" : ""}`} aria-hidden="true"><i />{labels[1]}</span>
        <div className="ba-divider" aria-hidden="true" />
        <div className="ba-handle" role="slider" tabIndex={0} aria-label="Comparison position" aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={r} aria-valuetext={`${r}% ${labels[0]}, ${100 - r}% ${labels[1]}`} onKeyDown={onKeyDown}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </div>
      </div>
      {caption && <figcaption className="ba-cap">{caption}</figcaption>}
    </figure>
  );
}
