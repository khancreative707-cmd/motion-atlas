// <SnowGlobe />  — edit PLACES inside snow-globe.js for your own postcards.
// Same markup + class names as demo.html so style.css works unchanged. The snow and the shake are the vanilla mount()
// from script.js (copy it next to this file as ./snow-globe.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountSnowGlobe from "./snow-globe.js";

export function SnowGlobe() {
  const ref = useRef(null);
  useEffect(() => mountSnowGlobe(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-snow-globe ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 288<span className="sg-long"> — Snow globe gallery</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sg-readout>snow · settled</span></div>
        <div className="sg-card">
          <div className="sg-copy">
            <p className="sg-eyebrow">Postcards · 5 places · 001 / 005</p>
            <h3 className="sg-title">Shake for <em>somewhere.</em></h3>
            <p className="sg-sub">Each shake swaps the view inside the glass. Shake gently and you only stir the snow; shake properly and you're somewhere else.</p>
            <div className="sg-place">
              <span className="sg-place-n ma-label" data-sg-n>001</span>
              <span className="sg-place-name" data-sg-name>Misty pines</span>
            </div>
          </div>
          <div className="sg-stage">
            <div className="sg-globe" data-sg-globe tabIndex={0} role="button" aria-label="Snow globe showing Misty pines. Press Space to shake it to a new postcard.">
              <div className="sg-glass">
                <img className="sg-img" data-sg-a alt="" width="267" height="480" decoding="async" />
                <img className="sg-img" data-sg-b alt="" width="267" height="480" decoding="async" />
                <canvas className="sg-canvas" data-sg-canvas aria-hidden="true" />
                <span className="sg-shine" aria-hidden="true" />
              </div>
              <div className="sg-base" aria-hidden="true"><span>Atlas · est. 2026</span></div>
            </div>
          </div>
          <div className="sg-caption">
            <span className="sg-cap"><b>Snow globe</b> · <i>reshuffling, but make it weather</i></span>
            <button type="button" className="sg-shake" data-sg-shake>Shake</button>
          </div>
          <p className="sg-sr" aria-live="polite" data-sg-live />
        </div>
      </div>
    </div>
  );
}
export default SnowGlobe;
