// <BreathFog />  — change CODE inside breath-fog.js for your own secret.
// Same markup + class names as demo.html so style.css works unchanged. The condensation simulation is the vanilla
// mount() from script.js (copy it next to this file as ./breath-fog.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountBreathFog from "./breath-fog.js";

export function BreathFog({ eyebrow = "Recovery code · hidden in plain sight" }) {
  const ref = useRef(null);
  useEffect(() => mountBreathFog(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-breath-fog ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 284<span className="bf-long"> — Breath fog</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-bf-readout>glass · clear · 21°C</span></div>
        <div className="bf-card">
          <div className="bf-copy">
            <p className="bf-eyebrow">{eyebrow}</p>
            <h3 className="bf-title">Breathe <em>on{"\u00a0"}it.</em></h3>
            <p className="bf-sub">Someone wrote your code on this window. Clean glass won't show it — fog will. Write over the fog to leave a note for next time.</p>
            <div className="bf-row">
              <button type="button" className="bf-breathe" data-bf-breathe>Hold to breathe</button>
              <span className="ma-label bf-keys">hold · write · or hold space</span>
            </div>
          </div>
          <div className="bf-pane" data-bf-pane tabIndex={0} role="img" aria-label="Window pane over a rainy street. Hold to fog it; a recovery code appears in the fog.">
            <img className="bf-photo" data-bf-img alt="" width="267" height="480" decoding="async" />
            <canvas className="bf-canvas" data-bf-canvas aria-hidden="true" />
            <span className="bf-frame" aria-hidden="true" />
          </div>
          <div className="bf-caption">
            <span className="bf-cap"><b>Breath fog</b> · <i>the glass keeps secrets badly</i></span>
            <span className="ma-label" data-bf-state>nothing to see</span>
          </div>
          <p className="bf-sr" aria-live="polite" data-bf-live />
        </div>
      </div>
    </div>
  );
}
export default BreathFog;
