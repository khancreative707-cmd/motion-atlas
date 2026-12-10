// <DandelionDismiss /> — blow a dandelion clock to dismiss a notification. Same markup + class names as demo.html so style.css works.
// The wind field + seed physics is the vanilla mount() from script.js (copy it next to this file as ./dandelion-dismiss.js; replace NOTES there).
import { useEffect, useRef } from "react";
import mountDandelion from "./dandelion-dismiss.js";

export function DandelionDismiss() {
  const ref = useRef(null);
  useEffect(() => mountDandelion(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-dandelion-dismiss ma-scene" data-dd-host>
        <canvas className="dd-canvas" data-dd-canvas aria-hidden="true" />
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 407<span className="dd-long"> — Dandelion dismiss</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-dd-readout>120 seeds · 0 aloft</span></div>
      
        <div className="dd-wrap">
          <p className="dd-eyebrow"><span data-dd-pos>1 / 3</span> · notifications</p>
          <article className="dd-card" data-dd-card aria-labelledby="dd-t">
            <div className="dd-text">
              <p className="ma-label dd-kind" data-dd-kind>Trial · reminder</p>
              <h3 className="dd-title" id="dd-t" data-dd-title>Your trial ends in <em>three days.</em></h3>
              <p className="dd-body" data-dd-body>Nothing happens if you do nothing. We just thought you’d like to know.</p>
              <div className="dd-actions">
                <button type="button" className="dd-blow" data-dd-blow>Blow it away</button>
                <span className="ma-label dd-hint">or swipe across the clock</span>
              </div>
            </div>
            <div className="dd-head" data-dd-head aria-hidden="true"><span className="dd-stem" /></div>
          </article>
          <div className="dd-caption">
            <span className="dd-cap"><b>Dandelion clock</b> · <i>some things you’re glad to let go of</i></span>
            <button type="button" className="dd-reset" data-dd-reset hidden>Grow them back</button>
          </div>
        </div>
        <p className="dd-live" aria-live="polite" data-dd-live />
      </div>
    </div>
  );
}
