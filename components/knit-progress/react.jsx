// <KnitProgress value={upload.progress} />  — value 0..1 from your job; omit it to use the built-in demo export.
// Same markup + class names as demo.html so style.css works unchanged. The swatch, needle and yarn simulation is the
// vanilla mount() from script.js (copy it next to this file as ./knit-progress.js); it returns its cleanup.
import { useEffect, useRef } from "react";
import mountKnit from "./knit-progress.js";

export function KnitProgress({ value, file = "atlas_v3.fig · 48 mb" }) {
  const ref = useRef(null);
  useEffect(() => mountKnit(ref.current), []);
  useEffect(() => {
    if (value === undefined || !ref.current) return;
    ref.current.dispatchEvent(new CustomEvent("kp:progress", { detail: value }));
  }, [value]);
  return (
    <div ref={ref}>
      <div className="ma-knit-progress ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 562<span className="kp-long"> — Knit progress</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-kp-readout>cast on · 0 / 10 rows</span></div>
        <div className="kp-card">
          <div className="kp-head">
            <div>
              <p className="kp-eyebrow">Export · {file}</p>
              <h3 className="kp-title">Made by hand, <em>row by row.</em></h3>
            </div>
            <div className="kp-actions">
              <button type="button" className="kp-btn kp-go" data-kp-go>Start export</button>
              <button type="button" className="kp-btn kp-frog" data-kp-frog disabled>Frog it</button>
            </div>
          </div>
          <div className="kp-stage" data-kp-stage>
            <canvas className="kp-canvas" data-kp-canvas aria-hidden="true" />
            <div className="kp-pct" aria-hidden="true"><span data-kp-pct>0</span><small>%</small></div>
            <div className="kp-bar" role="progressbar" aria-label="Export progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} data-kp-bar />
          </div>
          <div className="kp-caption">
            <span className="kp-cap"><b>Knit</b> · <i>progress you could wear</i></span>
            <span className="ma-label kp-keys">tug the swatch · roll the ball</span>
          </div>
          <p className="kp-sr" aria-live="polite" data-kp-live />
        </div>
      </div>
    </div>
  );
}
