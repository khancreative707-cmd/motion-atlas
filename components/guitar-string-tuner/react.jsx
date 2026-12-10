// <GuitarStringTuner values={[38, 62, 80, 20]} targets={[58, 46, 72, 33]} onChange={({ values }) => save(values)} />
// Same markup + class names as demo.html so style.css works unchanged. The wave-equation strings, pegs and tuner are
// the vanilla mount() from script.js: copy it next to this file as ./guitar-string-tuner.js.
import { useEffect, useRef } from "react";
import mountTuner from "./guitar-string-tuner.js";

export function GuitarStringTuner({ values = [38, 62, 80, 20], targets = [58, 46, 72, 33], onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  const v = values.join(","), t = targets.join(",");
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountTuner(el);
    const host = el.querySelector(".ma-guitar-string-tuner");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("gst:change", h);
    return () => { host.removeEventListener("gst:change", h); cleanup(); };
  }, [v, t]);
  return (
    <div ref={ref}>
      <div className="ma-guitar-string-tuner ma-scene" data-gst data-values={v} data-targets={t}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 444<span className="gs-long"> — guitar string tuner</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-gs-meta>0 / 4 in tune</span></div>
        <div className="gs-card">
          <div className="gs-head">
            <div className="gs-titles">
              <p className="gs-eyebrow">Settings · tuned by ear</p>
              <h3 className="gs-title" data-gs-name>Alert <em>volume</em></h3>
              <p className="gs-val"><span data-gs-val>{values[0]}</span><small>/ 100 · rec <b data-gs-rec>{targets[0]}</b></small></p>
            </div>
            <div className="gs-tuner" aria-hidden="true">
              <svg viewBox="0 0 220 124" className="gs-tuner-svg">
                <g data-gs-scale />
                <g className="gs-needle" data-gs-needle><line x1="110" y1="118" x2="110" y2="22" /><circle cx="110" cy="118" r="5" /></g>
              </svg>
              <p className="gs-note"><b data-gs-note>—</b><span data-gs-cents>pluck to read</span></p>
            </div>
          </div>
          <div className="gs-neck" data-gs-neck>
            <canvas className="gs-canvas" data-gs-canvas aria-hidden="true" />
            <div className="gs-pegs" data-gs-pegs />
            <div className="gs-tags" data-gs-tags aria-hidden="true" />
          </div>
          <div className="gs-foot">
            <button type="button" className="gs-tune" data-gs-tune>Tune to recommended</button>
            <button type="button" className="gs-sound" data-gs-sound aria-pressed="false"><span className="gs-sound-dot" aria-hidden="true" /><span data-gs-sound-label>Sound off</span></button>
            <span className="gs-capt"><b>Settings</b> · <i>a bad default sounds wrong before it looks wrong</i></span>
          </div>
          <p className="gs-sr" aria-live="polite" data-gs-live />
        </div>
      </div>
    </div>
  );
}
export default GuitarStringTuner;
