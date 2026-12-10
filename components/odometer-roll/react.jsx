// <OdometerRoll value={1284.6} unit="km" onChange={({ value }) => save(value)} />
// Same markup + class names as demo.html so style.css works unchanged. The pinion gearing, shaft flywheel and trip
// reset are the vanilla mount() from script.js (copy it next to this file as ./odometer-roll.js).
import { useEffect, useRef } from "react";
import mountOdometer from "./odometer-roll.js";

export function OdometerRoll({ value = 1284.6, unit = "km", onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountOdometer(el);
    const host = el.querySelector(".ma-odometer-roll");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("od:change", h);
    return () => { host.removeEventListener("od:change", h); cleanup(); };
  }, [unit]);
  useEffect(() => { ref.current?.querySelector(".ma-odometer-roll")?.__od?.set(value); }, [value]);
  return (
    <div ref={ref}>
      <div className="ma-odometer-roll ma-scene" data-od-meter data-value={value} data-unit={unit}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 210<span className="od-long"> — Odometer roll</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-od-readout>{value} {unit}</span></div>
        <div className="od-card">
          <div className="od-head">
            <div>
              <p className="od-eyebrow">Running log · 2026</p>
              <h3 className="od-title">Kilometres, <em>the honest way</em></h3>
            </div>
            <p className="od-goal"><span className="ma-label">goal</span><b>1 500</b></p>
          </div>
          <div className="od-bezel">
            <div className="od-window" role="spinbutton" tabIndex={0} aria-label="Distance logged" aria-valuemin={0} aria-valuemax={99999.9} aria-valuenow={value} data-od-window>
              <div className="od-drums" data-od-drums />
              <span className="od-glass" aria-hidden="true" />
            </div>
            <div className="od-scale" aria-hidden="true"><span>× 10 000</span><span>× 1 000</span><span>× 100</span><span>× 10</span><span>× 1</span><span>⅒</span></div>
          </div>
          <div className="od-progress" aria-hidden="true"><i data-od-bar /><span data-od-pct /></div>
          <div className="od-actions">
            <button type="button" className="od-btn od-btn-main" data-od-add="5">+ 5 km run</button>
            <button type="button" className="od-btn" data-od-add="21.1">+ half marathon</button>
            <button type="button" className="od-btn" data-od-add="0.1">+ 0.1</button>
            <button type="button" className="od-btn od-btn-quiet" data-od-reset>Trip reset</button>
          </div>
          <div className="od-caption">
            <span className="od-cap"><b>Total</b> · <i>winding it back is frowned upon</i></span>
            <span className="ma-label od-keys">roll a drum · ↑ ↓</span>
          </div>
          <p className="od-sr" aria-live="polite" data-od-live />
        </div>
      </div>
    </div>
  );
}
