// <SpiceGrinderFilter />
// Same markup + class names as demo.html so style.css works unchanged. The grinding physics are the vanilla mount() from
// script.js (copy it next to this file as ./spice-grinder-filter.js); replace its `weeks` data with yours.
import { useEffect, useRef } from "react";
import mountSpiceGrinder from "./spice-grinder-filter.js";

export function SpiceGrinderFilter() {
  const ref = useRef(null);
  useEffect(() => mountSpiceGrinder(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-spice-grinder-filter ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 487<span className="sg-long"> — Spice grinder filter</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sg-readout>0 grains</span></div>
      
        <div className="sg-card">
          <div className="sg-head">
            <div>
              <p className="sg-eyebrow">Signups · 2026 · 14,820 total</p>
              <h3 className="sg-title">Grind it <em>finer.</em></h3>
            </div>
            <div className="sg-seg" role="radiogroup" aria-label="Group by" data-sg-seg>
              <button type="button" role="radio" aria-checked="false" data-sg-g="0">Quarter</button>
              <button type="button" role="radio" aria-checked="true" data-sg-g="1">Month</button>
              <button type="button" role="radio" aria-checked="false" data-sg-g="2">Week</button>
            </div>
          </div>
          <div className="sg-rig" data-sg-rig>
            <canvas className="sg-canvas" data-sg-canvas aria-hidden="true" />
            <div className="sg-knob" data-sg-knob role="slider" tabIndex={0} aria-label="Grinder: twist to grind. Arrow keys change the grind; Enter grinds." aria-valuemin={0} aria-valuemax={2} aria-valuenow={1} aria-valuetext="Monthly" />
            <div className="sg-chart" data-sg-chart tabIndex={0} role="group" aria-label="Signups chart; left and right arrows read each bar" />
            <div className="sg-tip" data-sg-tip aria-hidden="true" />
          </div>
          <div className="sg-caption">
            <span className="sg-cap"><b>Pepper mill</b> · <i>same pepper, different grind</i></span>
            <span className="sg-actions"><span className="ma-label sg-keys">twist the top · hover a pile</span><button type="button" className="sg-btn" data-sg-grind>Grind</button></span>
          </div>
          <p className="sg-sr" aria-live="polite" data-sg-live />
        </div>
      </div>
    </div>
  );
}
export default SpiceGrinderFilter;
