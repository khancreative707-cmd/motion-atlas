// <ZenRake onSign={({ path }) => save(path)} />
// Same markup + class names as demo.html so style.css works unchanged. The sand simulation is the vanilla mount() from
// script.js (copy it next to this file as ./zen-rake.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountZenRake from "./zen-rake.js";

export function ZenRake({ eyebrow = "Lease · page 3 of 3", onSign }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountZenRake(el);
    const tray = el.querySelector("[data-zk-tray]");
    const fn = (e) => onSign?.(e.detail);
    tray.addEventListener("zk:sign", fn);
    return () => { tray.removeEventListener("zk:sign", fn); cleanup(); };
  }, [onSign]);
  return (
    <div ref={ref}>
      <div className="ma-zen-rake ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 283<span className="zk-long"> — Zen rake signature</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-zk-readout>sand · still</span></div>
        <div className="zk-card">
          <div className="zk-head">
            <div>
              <p className="zk-eyebrow">{eyebrow}</p>
              <h3 className="zk-title">Sign it <em>slowly.</em></h3>
            </div>
            <p className="zk-note ma-label" data-zk-state>unsigned</p>
          </div>
          <div className="zk-tray" data-zk-tray tabIndex={0} role="application" aria-roledescription="sand signature pad" aria-label="Signature in sand. Drag to rake. With the keyboard, arrow keys rake, Enter rakes a sample signature.">
            <canvas className="zk-canvas" data-zk-canvas aria-hidden="true" />
            <span className="zk-line" aria-hidden="true"><b>×</b></span>
          </div>
          <div className="zk-foot">
            <span className="zk-cap"><b>Zen rake</b> · <i>the sand remembers, briefly</i></span>
            <span className="zk-actions">
              <button type="button" className="zk-clear" data-zk-clear>Rake smooth</button>
              <button type="button" className="zk-sign" data-zk-sign disabled>Sign</button>
            </span>
          </div>
          <p className="zk-sr" aria-live="polite" data-zk-live />
        </div>
      </div>
    </div>
  );
}
export default ZenRake;
