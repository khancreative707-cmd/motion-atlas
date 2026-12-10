// <CandleWind label="Export · 3 files · 412 MB" />
// Same markup + class names as demo.html so style.css works unchanged. The flame, wind and smoke are the vanilla
// mount() from script.js (copy it next to this file as ./candle-wind.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountCandleWind from "./candle-wind.js";

export function CandleWind({ label = "Export · 3 files · 412 MB" }) {
  const ref = useRef(null);
  useEffect(() => mountCandleWind(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-candle-wind ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 285<span className="cw-long"> — Candle wind loader</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-cw-readout>wind 0.0 m/s · lit</span></div>
        <div className="cw-card" data-cw-card>
          <div className="cw-copy">
            <p className="cw-eyebrow">{label}</p>
            <p className="cw-big"><span data-cw-pct>0%</span> <em data-cw-state>ready to burn</em></p>
            <div className="cw-rail" role="progressbar" aria-label="Export progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} data-cw-bar><span className="cw-fill" data-cw-fill /></div>
            <p className="cw-sub">The candle burns down as the export runs. Wave near it and it leans away; cancel and it goes out.</p>
            <div className="cw-actions">
              <button type="button" className="cw-start" data-cw-start>Start export</button>
              <button type="button" className="cw-cancel" data-cw-cancel>Cancel</button>
            </div>
          </div>
          <div className="cw-stage" data-cw-stage tabIndex={0} role="img" aria-label="A lit candle. Arrow keys blow gently on it.">
            <span className="cw-glow" aria-hidden="true" />
            <canvas className="cw-canvas" data-cw-canvas aria-hidden="true" />
          </div>
          <div className="cw-caption">
            <span className="cw-cap"><b>Candle</b> · <i>please don't breathe on the progress</i></span>
            <span className="ma-label cw-keys">wave · tap to puff · ← →</span>
          </div>
          <p className="cw-sr" aria-live="polite" data-cw-live />
        </div>
      </div>
    </div>
  );
}
export default CandleWind;
