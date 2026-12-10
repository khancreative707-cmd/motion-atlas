// <WaterTankButton onToggle={(subscribed) => api.newsletter(subscribed)} />
// Same markup + class names as demo.html so style.css works unchanged. The wave simulation and refraction are the
// vanilla mount() from script.js (copy it next to this file as ./water-tank-button.js); it returns its cleanup.
import { useEffect, useRef } from "react";
import mountWaterTank from "./water-tank-button.js";

export function WaterTankButton({ onToggle }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountWaterTank(el);
    const btn = el.querySelector("[data-wt-btn]");
    const fn = () => onToggle?.(btn.getAttribute("aria-pressed") === "true");
    btn.addEventListener("click", fn);
    return () => { btn.removeEventListener("click", fn); cleanup(); };
  }, [onToggle]);
  return (
    <div ref={ref}>
      <div className="ma-water-tank-button ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 286<span className="wt-long"> — Water-tank button</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-wt-readout>surface · still</span></div>
        <div className="wt-card">
          <div className="wt-head">
            <div>
              <p className="wt-eyebrow">Newsletter · weekly · no spam</p>
              <h3 className="wt-title">Make a <em>splash.</em></h3>
            </div>
            <p className="wt-sub">One letter every Sunday about things that move. The button is at the bottom of the tank — reach in.</p>
          </div>
          <div className="wt-tank" data-wt-tank>
            <canvas className="wt-canvas" data-wt-canvas aria-hidden="true" />
            <button type="button" className="wt-btn" data-wt-btn aria-pressed="false"><span data-wt-btn-label>Subscribe</span></button>
            <span className="wt-rim" aria-hidden="true" />
          </div>
          <div className="wt-caption">
            <span className="wt-cap"><b>Water tank</b> · <i>every click makes waves</i></span>
            <span className="ma-label wt-keys">press · trail a finger · ← → slosh</span>
          </div>
          <p className="wt-sr" aria-live="polite" data-wt-live />
        </div>
      </div>
    </div>
  );
}
export default WaterTankButton;
