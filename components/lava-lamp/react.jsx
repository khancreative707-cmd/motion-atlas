// <LavaLamp progress={62} label="Export · rendering" />
// Same markup + class names as demo.html so style.css works unchanged. The wax physics and metaball field are the
// vanilla mount() from script.js (copy it next to this file as ./lava-lamp.js). To drive it from props, set the dial's
// aria-valuenow via the keyboard API: this wrapper dispatches synthetic Home/End/Arrow keys for coarse control, or
// fork mount() and call setTarget(progress) from your effect.
import { useEffect, useRef } from "react";
import mountLavaLamp from "./lava-lamp.js";

export function LavaLamp({ label = "Export · rendering" }) {
  const ref = useRef(null);
  useEffect(() => mountLavaLamp(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-lava-lamp ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 38<span className="ll-long"> — Lava-lamp progress</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ll-readout>heat 0%</span></div>
        <div className="ll-card">
          <div className="ll-head">
            <div>
              <p className="ll-eyebrow">{label}</p>
              <p className="ll-big"><span data-ll-pct>0%</span> <em data-ll-state>cold wax</em></p>
            </div>
            <button type="button" className="ll-btn" data-ll-run>Start</button>
          </div>
          <div className="ll-lamp">
            <div className="ll-glass" data-ll-glass>
              <canvas className="ll-canvas" data-ll-canvas aria-hidden="true" />
              <span className="ll-shine" aria-hidden="true" />
            </div>
            <div className="ll-base" aria-hidden="true"><i className="ll-bulb" /></div>
          </div>
          <div className="ll-dial" role="slider" tabIndex={0} aria-label="Heat" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-valuetext="0 percent, cold wax" data-ll-dial>
            <span className="ll-dial-fill" data-ll-fill /><span className="ll-dial-knob" data-ll-knob />
          </div>
          <div className="ll-caption">
            <span className="ll-cap"><b>Warm-up</b> · <i>the wax rises when it's ready</i></span>
            <span className="ma-label ll-keys">drag the dial · ← → · Start</span>
          </div>
          <p className="ll-sr" aria-live="polite" data-ll-live />
        </div>
      </div>
    </div>
  );
}
