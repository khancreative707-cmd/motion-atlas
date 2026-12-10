// <CamProgress onEvent={(type, detail) => setStep(detail.step)} />
// Same markup + class names as demo.html so style.css works unchanged. The camshaft, cycloidal profiles and floating
// followers are the vanilla mount() from script.js — copy it next to this file as ./cam-progress.js. onEvent receives
// "cp:change" (detail.step); the effect returns mount()'s cleanup.
import { useEffect, useRef } from "react";
import mount from "./cam-progress.js";

export function CamProgress({ onEvent }) {
  const ref = useRef(null);
  const cb = useRef(onEvent);
  cb.current = onEvent;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mount(el);
    const host = el.firstElementChild;
    const h = (e) => cb.current?.(e.type, e.detail);
    const types = ["cp:change"];
    types.forEach((t) => host.addEventListener(t, h));
    return () => { types.forEach((t) => host.removeEventListener(t, h)); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-cam-progress ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 329<span className="cp-long"> — Cam progress</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-cp-meta>shaft 000°</span></div>
      
        <div className="cp-card">
          <div className="cp-head">
            <p className="cp-eyebrow">Order 7731 · desk lamp</p>
            <h3 className="cp-title">Each turn <em>lifts the next step.</em></h3>
          </div>
      
          <ol className="cp-steps" data-cp-steps>
            <li><span className="cp-dot" /><b>Placed</b><span className="ma-index">10.12 · 09:14</span></li>
            <li><span className="cp-dot" /><b>Packed</b><span className="ma-index">10.12 · 15:40</span></li>
            <li><span className="cp-dot" /><b>Shipped</b><span className="ma-index">11.12 · 08:05</span></li>
            <li><span className="cp-dot" /><b>Out for delivery</b><span className="ma-index">12.12 · 07:30</span></li>
            <li><span className="cp-dot" /><b>Delivered</b><span className="ma-index">12.12 · 11:52</span></li>
          </ol>
      
          <div className="cp-actions">
            <button type="button" className="cp-btn" data-cp-back aria-label="Previous step">‹ back</button>
            <button type="button" className="cp-btn cp-next" data-cp-next aria-label="Next step">advance ›</button>
            <button type="button" className="cp-btn cp-all" data-cp-all aria-label="Run to delivered">run all</button>
          </div>
      
          <div className="cp-stage">
            <svg className="cp-svg" viewBox="0 0 500 330" aria-hidden="true">
              <rect className="cp-plate" x="4" y="4" width="492" height="322" rx="24" />
              <g data-cp-layer />
            </svg>
            <span className="cp-hit" data-cp-hit role="progressbar" tabIndex={0} aria-label="Order progress, turned by a camshaft" aria-valuemin={0} aria-valuemax={5} aria-valuenow={1} aria-valuetext="Step 1 of 5: Placed" />
          </div>
      
          <div className="cp-caption">
            <span className="cp-cap"><b>Cam &amp; follower</b> · <i>spin it too fast and the valves float</i></span>
            <span className="ma-label cp-keys">drag the shaft · ← →</span>
          </div>
          <p className="cp-sr" aria-live="polite" data-cp-live />
        </div>
      </div>
    </div>
  );
}
