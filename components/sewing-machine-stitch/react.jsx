// <SewingMachineStitch progress={0.4} />  — pass a job's progress (0..1) or omit it and let visitors hold the pedal.
// Same markup + class names as demo.html so style.css works unchanged. The machine physics are the vanilla mount() from
// script.js (copy it next to this file as ./sewing-machine-stitch.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountSewing from "./sewing-machine-stitch.js";

export function SewingMachineStitch({ progress }) {
  const ref = useRef(null);
  useEffect(() => mountSewing(ref.current), []);
  useEffect(() => { if (typeof progress === "number") ref.current.querySelector(".ma-sewing-machine-stitch").sewing?.progress(progress); }, [progress]);
  return (
    <div ref={ref}>
      <div className="ma-sewing-machine-stitch ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 489<span className="sm-long"> — Sewing machine stitch</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sm-readout>needle up · 0 spm</span></div>
      
        <div className="sm-card">
          <div className="sm-copy">
            <p className="sm-eyebrow">Custom order · leather tag · A-0412</p>
            <h3 className="sm-title">Stitching <em>your tag.</em></h3>
            <div className="sm-big"><span data-sm-pct>0</span><small>%</small><span className="sm-big-l">of the seam</span></div>
            <dl className="sm-rows">
              <div><dt>Seam</dt><dd data-sm-seam>0 / 0 mm</dd></div>
              <div><dt>Stitches</dt><dd data-sm-count>0</dd></div>
              <div><dt>Speed</dt><dd data-sm-spm>0 spm</dd></div>
            </dl>
            <div className="sm-actions">
              <button type="button" className="sm-pedal" data-sm-pedal aria-pressed="false">Hold the pedal</button>
              <button type="button" className="sm-sound" role="switch" aria-checked="false" data-sm-sound><span className="sm-dot" aria-hidden="true"></span><span data-sm-sound-label>Sound off</span></button>
            </div>
          </div>
          <div className="sm-rig" data-sm-rig>
            <canvas className="sm-canvas" data-sm-canvas tabIndex={0} role="progressbar" aria-label="Seam progress. Hold Space or press and hold to sew." aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} />
          </div>
          <div className="sm-caption">
            <span className="sm-cap"><b>Sewing machine</b> · <i>progress, three millimetres at a time</i></span>
            <span className="ma-label sm-keys">hold to sew · let go to coast</span>
          </div>
          <p className="sm-sr" aria-live="polite" data-sm-live />
        </div>
      </div>
    </div>
  );
}
export default SewingMachineStitch;
