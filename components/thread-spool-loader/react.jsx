// <ThreadSpoolLoader value={sync.progress} />  — value 0..1 from your job; omit it to use the built-in demo sync.
// Same markup + class names as demo.html so style.css works unchanged. The flywheel, level-wind and slack rope are the
// vanilla mount() from script.js (copy it next to this file as ./thread-spool-loader.js); it returns its cleanup.
import { useEffect, useRef } from "react";
import mountSpool from "./thread-spool-loader.js";

export function ThreadSpoolLoader({ value, label = "Sync · 1,284 photos · library" }) {
  const ref = useRef(null);
  useEffect(() => mountSpool(ref.current), []);
  useEffect(() => {
    if (value === undefined || !ref.current) return;
    ref.current.dispatchEvent(new CustomEvent("ts:progress", { detail: value }));
  }, [value]);
  return (
    <div ref={ref}>
      <div className="ma-thread-spool-loader ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 563<span className="ts-long"> — Thread spool loader</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ts-readout>idle · empty spool</span></div>
        <div className="ts-card">
          <div className="ts-head">
            <div>
              <p className="ts-eyebrow">{label}</p>
              <h3 className="ts-title">Winding it in, <em>layer by layer.</em></h3>
            </div>
            <div className="ts-actions">
              <button type="button" className="ts-btn ts-go" data-ts-go>Start sync</button>
              <button type="button" className="ts-btn ts-frog" data-ts-cancel disabled>Cancel</button>
            </div>
          </div>
          <div className="ts-stage" data-ts-stage>
            <canvas className="ts-canvas" data-ts-canvas aria-hidden="true" />
            <div className="ts-spool" data-ts-spool role="button" tabIndex={0} aria-label="Spool. Drag up or down to spin it by hand; Enter flicks it backwards." />
            <div className="ts-pct" aria-hidden="true"><span data-ts-pct>0</span><small>%</small></div>
            <p className="ts-meta" aria-hidden="true">layer <b data-ts-layer>0</b> · <b data-ts-rpm>0</b> rpm</p>
            <div className="ts-bar" role="progressbar" aria-label="Sync progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} data-ts-bar />
          </div>
          <div className="ts-caption">
            <span className="ts-cap"><b>Spool</b> · <i>slower as it fills, like it should</i></span>
            <span className="ma-label ts-keys">flick the spool · enter</span>
          </div>
          <p className="ts-sr" aria-live="polite" data-ts-live />
        </div>
      </div>
    </div>
  );
}
