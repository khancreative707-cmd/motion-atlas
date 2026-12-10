// <KettleWhistleToast />
// Same markup + class names as demo.html so style.css works unchanged. The boiling / steam / toast physics are the
// vanilla mount() from script.js (copy it next to this file as ./kettle-whistle-toast.js); it owns the loop and cleanup.
import { useEffect, useRef } from "react";
import mountKettle from "./kettle-whistle-toast.js";

export function KettleWhistleToast() {
  const ref = useRef(null);
  useEffect(() => mountKettle(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-kettle-whistle-toast ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 488<span className="kw-long"> — Kettle whistle toast</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-kw-readout>20 °C · cold</span></div>
      
        <div className="kw-card">
          <div className="kw-copy">
            <p className="kw-eyebrow">Render queue · scene 04 · 4K</p>
            <h3 className="kw-title">Your render is <em>on the boil.</em></h3>
            <p className="kw-sub">The water heats with the job. When it&apos;s done, it whistles, and the notification rides out on the steam.</p>
            <dl className="kw-rows">
              <div><dt>Job</dt><dd data-kw-job>idle</dd></div>
              <div><dt>Water</dt><dd data-kw-temp>20 °C</dd></div>
              <div><dt>Whistle</dt><dd data-kw-pitch>—</dd></div>
            </dl>
            <div className="kw-actions">
              <button type="button" className="kw-go" data-kw-go>Start render</button>
              <button type="button" className="kw-sound" role="switch" aria-checked="false" data-kw-sound><span className="kw-dot" aria-hidden="true"></span><span data-kw-sound-label>Sound off</span></button>
            </div>
          </div>
          <div className="kw-rig" data-kw-rig>
            <canvas className="kw-canvas" data-kw-canvas role="img" aria-label="A glass kettle on a gas ring; the water temperature follows the render's progress" />
            <div className="kw-toast" data-kw-toast role="status" hidden>
              <span className="kw-tdot" aria-hidden="true"></span>
              <div className="kw-tbody"><b>Render finished</b><span>scene-04 · 4K · 2m 41s</span></div>
              <button type="button" className="kw-tbtn" data-kw-off>Take it off</button>
            </div>
          </div>
          <div className="kw-caption">
            <span className="kw-cap"><b>Kettle</b> · <i>a watched render never boils</i></span>
            <span className="ma-label kw-keys">swipe the note away · or lift the kettle</span>
          </div>
          <p className="kw-sr" aria-live="polite" data-kw-live />
        </div>
      </div>
    </div>
  );
}
export default KettleWhistleToast;
