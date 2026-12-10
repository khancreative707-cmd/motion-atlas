// <SlideRule a={2.4} b={3.15} onChange={({ a, b, product }) => setQuote(product)} />
// Same markup + class names as demo.html so style.css works unchanged. Scales, felt friction and the cursor lens are
// the vanilla mount() from script.js (copy it next to this file as ./slide-rule.js).
import { useEffect, useRef } from "react";
import mountSlideRule from "./slide-rule.js";

const f3 = (v) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));

export function SlideRule({ a = 2.4, b = 3.15, onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountSlideRule(el);
    const host = el.querySelector(".ma-slide-rule");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("sr:change", h);
    return () => { host.removeEventListener("sr:change", h); cleanup(); };
  }, [a, b]);
  return (
    <div ref={ref}>
      <div className="ma-slide-rule ma-scene" data-sr-rule data-a={a} data-b={b}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 203<span className="sr-long"> — Slide rule</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sr-readout>log a + log b</span></div>
        <div className="sr-card">
          <div className="sr-head">
            <p className="sr-eyebrow">Quote · quick multiply</p>
            <p className="sr-sum"><span className="sr-f" data-sr-a>{f3(a)}</span><i>×</i><span className="sr-f" data-sr-b>{f3(b)}</span><i>≈</i><span className="sr-p" data-sr-p>{f3(a * b)}</span></p>
          </div>
          <div className="sr-rule" data-sr-wrap>
            <canvas className="sr-canvas" aria-hidden="true" />
            <div className="sr-handle sr-h-slide" role="slider" tabIndex={0} aria-label="Slide" aria-valuemin={1} aria-valuemax={10} aria-valuenow={a} data-sr-hslide />
            <div className="sr-handle sr-h-cursor" role="slider" tabIndex={0} aria-label="Cursor" aria-valuemin={1} aria-valuemax={10} aria-valuenow={b} data-sr-hcursor />
          </div>
          <div className="sr-legend" aria-hidden="true"><span><b>A</b> squares</span><span><b>B · C</b> the slide</span><span><b>D</b> the answer</span></div>
          <div className="sr-caption">
            <span className="sr-cap"><b>Multiply</b> · <i>three significant figures, as nature intended</i></span>
            <span className="ma-label sr-keys">drag the slide · drag the glass</span>
          </div>
          <p className="sr-sr" aria-live="polite" data-sr-live />
        </div>
      </div>
    </div>
  );
}
