// <PourOverProgress file="atlas-reel.mov" size="248 MB" />
// Same markup + class names as demo.html so style.css works unchanged. The brewing physics are the vanilla mount() from
// script.js (copy it next to this file as ./pour-over-progress.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountPourOver from "./pour-over-progress.js";

export function PourOverProgress({ file = "atlas-reel.mov", size = "248 MB" }) {
  const ref = useRef(null);
  useEffect(() => mountPourOver(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-pour-over-progress ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 480<span className="po-long"> — Pour-over progress</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-po-readout>dry · 0 g</span></div>
        <div className="po-card">
          <div className="po-copy">
            <p className="po-eyebrow">Export · {file} · {size}</p>
            <h3 className="po-title">Brewing <em>your export.</em></h3>
            <div className="po-big"><span data-po-pct>0</span><small>%</small><span className="po-big-l">in the cup</span></div>
            <div className="po-bar" role="progressbar" aria-label="Export progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-valuetext="Waiting to start" data-po-bar>
              <i className="po-bar-sent" data-po-sent-bar /><i className="po-bar-done" data-po-done-bar />
            </div>
            <dl className="po-rows">
              <div><dt>Poured <span>· uploaded</span></dt><dd data-po-sent>0 MB</dd></div>
              <div><dt>In the cup <span>· processed</span></dt><dd data-po-done>0 MB</dd></div>
              <div><dt>Stage</dt><dd data-po-stage>waiting</dd></div>
            </dl>
            <div className="po-actions">
              <button type="button" className="po-go" data-po-go>Start brew</button>
              <button type="button" className="po-sound" role="switch" aria-checked="false" data-po-sound><span className="po-dot" aria-hidden="true" /><span data-po-sound-label>Sound off</span></button>
            </div>
          </div>
          <div className="po-rig">
            <canvas className="po-canvas" data-po-canvas tabIndex={0} role="img" aria-label="Kettle pouring over a coffee dripper; arrow keys aim the pour, Space pauses" />
          </div>
          <div className="po-caption">
            <span className="po-cap"><b>Pour-over</b> · <i>progress you can smell</i></span>
            <span className="ma-label po-keys">move to aim the kettle · space pauses</span>
          </div>
          <p className="po-sr" aria-live="polite" data-po-live />
        </div>
      </div>
    </div>
  );
}
export default PourOverProgress;
