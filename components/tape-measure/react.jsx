// <TapeMeasure max={100} value={64} onChange={(cm) => setWidth(cm)} />
// Same markup + class names as demo.html so style.css works unchanged. The spring/lock physics are the vanilla
// mount() from script.js (copy it next to this file as ./tape-measure.js); it fires `tm:change` when the lock bites.
import { useEffect, useRef } from "react";
import mountTapeMeasure from "./tape-measure.js";

export function TapeMeasure({ max = 100, value = 64, label = "Shelf width", onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountTapeMeasure(el);
    const root = el.querySelector("[data-tm-root]");
    const h = (e) => cb.current?.(e.detail.cm);
    root.addEventListener("tm:change", h);
    return () => { root.removeEventListener("tm:change", h); cleanup(); };
  }, [max, value]);
  return (
    <div ref={ref}>
      <div className="ma-tape-measure ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 22<span className="tm-long"> — Tape measure input</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-tm-readout>{value} cm</span></div>
        <div className="tm-card" data-tm-root data-max={max} data-value={value}>
          <div className="tm-head">
            <div>
              <p className="tm-eyebrow">Configure · {label.toLowerCase()}</p>
              <p className="tm-big"><span data-tm-num>{value}</span><small>cm</small> <em data-tm-state>locked</em></p>
            </div>
            <button type="button" className="tm-btn" data-tm-retract>Retract</button>
          </div>
          <div className="tm-shelf" aria-hidden="true">
            <div className="tm-plank" data-tm-plank><i /><i /><i /><i /><i /><i /><i /></div>
            <p className="tm-fits"><span data-tm-fits>9</span> paperbacks fit</p>
          </div>
          <div className="tm-track" data-tm-track>
            <div className="tm-case" data-tm-case aria-hidden="true"><span className="tm-lock" /><span className="tm-logo">ATLAS</span></div>
            <div className="tm-blade" data-tm-blade aria-hidden="true"><div className="tm-ticks" data-tm-ticks /></div>
            <div className="tm-hook" data-tm-hook role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}><span /></div>
          </div>
          <div className="tm-caption">
            <span className="tm-cap"><b>Shelf</b> · <i>measure twice, drag once</i></span>
            <span className="ma-label tm-keys">drag hook · ← → · esc retracts</span>
          </div>
          <p className="tm-sr" aria-live="polite" data-tm-live />
        </div>
      </div>
    </div>
  );
}
