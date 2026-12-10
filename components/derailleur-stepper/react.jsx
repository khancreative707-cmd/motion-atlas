// <DerailleurStepper onEvent={(type, detail) => type === "ds:finish" && submit()} />
// Same markup + class names as demo.html so style.css works unchanged. The cassette, parallelogram cage, pedal-driven
// chain walk and step panel are the vanilla mount() from script.js — copy it next to this file as ./derailleur-stepper.js
// (edit STEPS there). onEvent receives "ds:step" (detail.step) and "ds:finish"; the effect returns the cleanup.
import { useEffect, useRef } from "react";
import mount from "./derailleur-stepper.js";

export function DerailleurStepper({ onEvent }) {
  const ref = useRef(null);
  const cb = useRef(onEvent);
  cb.current = onEvent;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mount(el);
    const host = el.firstElementChild;
    const h = (e) => cb.current?.(e.type, e.detail);
    const types = ["ds:step", "ds:finish"];
    types.forEach((t) => host.addEventListener(t, h));
    return () => { types.forEach((t) => host.removeEventListener(t, h)); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-derailleur-stepper ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 330<span className="ds-long"> — Derailleur stepper</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ds-meta>gear 1 / 5 · 34t</span></div>
      
        <div className="ds-card">
          <div className="ds-head">
            <p className="ds-eyebrow">Join the club · 5 steps</p>
            <h3 className="ds-title">Shift up <em>as you go.</em></h3>
          </div>
      
          <ol className="ds-chips" data-ds-chips aria-label="Steps">
            <li><span>01</span>you</li><li><span>02</span>ride</li><li><span>03</span>kit</li><li><span>04</span>plan</li><li><span>05</span>go</li>
          </ol>
      
          <div className="ds-panel" data-ds-panel>
            <p className="ds-q" data-ds-q>What should we call you?</p>
            <label className="ds-field"><span className="ma-label" data-ds-lbl>first name</span><input type="text" data-ds-input autocomplete="off" spellcheck="false" placeholder="Khan" /></label>
          </div>
      
          <div className="ds-actions">
            <button type="button" className="ds-btn" data-ds-back aria-label="Previous step, shift down">‹ shift down</button>
            <button type="button" className="ds-btn ds-next" data-ds-next aria-label="Next step, shift up">shift up ›</button>
          </div>
      
          <div className="ds-stage">
            <svg className="ds-svg" viewBox="0 0 460 330" aria-hidden="true">
              <rect className="ds-plate" x="4" y="4" width="452" height="322" rx="24" />
              <g data-ds-layer />
            </svg>
            <span className="ds-hit" data-ds-hit aria-hidden="true" />
          </div>
      
          <div className="ds-caption">
            <span className="ds-cap"><b>Rear derailleur</b> · <i>it only shifts while you pedal</i></span>
            <span className="ma-label ds-keys">drag to pedal · ← →</span>
          </div>
          <p className="ds-sr" aria-live="polite" data-ds-live />
        </div>
      </div>
    </div>
  );
}
