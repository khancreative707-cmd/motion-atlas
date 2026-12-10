// <WhiskLoader progress={0.42} />  — pass your import's real progress (0..1); omit it to run the built-in demo job.
// Same markup + class names as demo.html so style.css works unchanged. The batter physics are the vanilla mount() from
// script.js (copy it next to this file as ./whisk-loader.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountWhisk from "./whisk-loader.js";

export function WhiskLoader({ progress }) {
  const ref = useRef(null);
  useEffect(() => mountWhisk(ref.current), []);
  useEffect(() => { if (typeof progress === "number") ref.current.querySelector(".ma-whisk-loader").whisk?.progress(progress); }, [progress]);
  return (
    <div ref={ref}>
      <div className="ma-whisk-loader ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 484<span className="wk-long"> — Whisk loader</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-wk-readout>bowl idle</span></div>
      
        <div className="wk-card">
          <div className="wk-copy">
            <p className="wk-eyebrow">Import · contacts.csv · 2,400 rows</p>
            <h3 className="wk-title">Folding in <em>your contacts.</em></h3>
            <div className="wk-big"><span data-wk-pct>0</span><small>%</small><span className="wk-big-l">smooth</span></div>
            <div className="wk-bar" role="progressbar" aria-label="Import progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-valuetext="Not started" data-wk-bar><i data-wk-fill /></div>
            <dl className="wk-rows">
              <div><dt>Lumps left <span>· batches</span></dt><dd data-wk-lumps>24</dd></div>
              <div><dt>Rows folded</dt><dd data-wk-rows>0</dd></div>
              <div><dt>Whisk</dt><dd data-wk-speed>0.0 rev/s</dd></div>
            </dl>
            <div className="wk-actions">
              <button type="button" className="wk-go" data-wk-go>Start import</button>
              <span className="ma-label wk-keys">grab the whisk to help</span>
            </div>
          </div>
          <div className="wk-rig" data-wk-rig>
            <canvas className="wk-canvas" data-wk-canvas tabIndex={0} role="img" aria-label="A bowl of batter being whisked; the smoother it is, the further the import. Arrow keys stir." />
          </div>
          <div className="wk-caption">
            <span className="wk-cap"><b>Whisk</b> · <i>no lumps, no regrets</i></span>
            <span className="ma-label" data-wk-meta>24 batches · 100 rows each</span>
          </div>
          <p className="wk-sr" aria-live="polite" data-wk-live />
        </div>
      </div>
    </div>
  );
}
export default WhiskLoader;
