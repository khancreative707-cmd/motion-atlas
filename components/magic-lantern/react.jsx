// <MagicLantern slides={[{ src, title, note }]} hunt={0.42} onChange={({ index }) => …} />
// Same markup and class names as demo.html (style.css works unchanged). Carrier spring, focus hunt, lamp flicker,
// swipe/keys, offscreen pause and cleanup live in this folder's script.js — copy it beside this file and point its
// "../../js/core.js" import at your copy. (script.js only fills an <img> whose src is empty, so yours are kept.)
import { useEffect, useRef } from "react";
import mount from "./script.js";

export default function MagicLantern({ slides, hunt = 0.42, onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange); cb.current = onChange;
  useEffect(() => {
    const cleanup = mount(ref.current);
    const host = ref.current.querySelector(".ma-magic-lantern");
    const fn = (e) => cb.current && cb.current(e.detail);
    host.addEventListener("ml:change", fn);
    return () => { host.removeEventListener("ml:change", fn); cleanup(); };
  }, [slides, hunt]);
  const pad = (n) => String(n).padStart(3, "0");
  return (
    <div ref={ref}>
      <div className="ma-magic-lantern ma-scene" data-hunt={hunt}>
        <span data-ml-hint hidden />
        <div className="ml-room">
          <div className="ml-screen" tabIndex={0} role="region" aria-roledescription="carousel" aria-label="Projected slides">
            <div className="ml-gate">
              <div className="ml-strip">
                {slides.map((s, i) => (
                  <figure key={s.src} className="ml-slide" role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}`} data-title={s.title} data-note={s.note} aria-hidden={i ? "true" : undefined}>
                    <img src={s.src} alt={s.title} decoding="async" />
                  </figure>
                ))}
              </div>
              <div className="ml-light" aria-hidden="true" />
            </div>
          </div>
          <div className="ml-desk">
            <div className="ml-info">
              <span className="ml-num" data-ml-num>{pad(1)} / {pad(slides.length)}</span>
              <p className="ml-title" data-ml-title>{slides[0].title}</p>
              <p className="ml-note" data-ml-note>{slides[0].note}</p>
            </div>
            <div className="ml-ctrl">
              <button type="button" className="ml-btn" data-ml-prev aria-label="Previous slide">←</button>
              <div className="ml-focus" tabIndex={0} role="slider" aria-label="Focus" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={0} data-ml-focus><span className="ml-knurl" aria-hidden="true" /><span className="ml-flabel" aria-hidden="true">focus</span></div>
              <button type="button" className="ml-btn ml-next" data-ml-next aria-label="Next slide">→</button>
            </div>
          </div>
        </div>
        <p className="ml-sr" aria-live="polite" data-ml-live />
      </div>
    </div>
  );
}
