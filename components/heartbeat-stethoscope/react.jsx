// <HeartbeatStethoscope /> — a service-health dashboard you listen to with a stethoscope. Same markup + class names as demo.html.
// The heart / coupling / rope simulation is the vanilla mount() from script.js (copy it next to this file as ./heartbeat-stethoscope.js; feed SERVICES there).
import { useEffect, useRef } from "react";
import mountStethoscope from "./heartbeat-stethoscope.js";

export function HeartbeatStethoscope() {
  const ref = useRef(null);
  useEffect(() => mountStethoscope(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-heartbeat-stethoscope ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 410<span className="hs-long"> — Stethoscope health check</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-hs-readout>hung up</span></div>
      
        <div className="hs-card">
          <div className="hs-head">
            <div>
              <p className="hs-eyebrow">Systems · 10.12.26 · 4 services</p>
              <h3 className="hs-title">Listen to <em>the servers.</em></h3>
            </div>
            <button type="button" className="hs-hang" data-hs-hang>Hang it up</button>
          </div>
          <div className="hs-stage" data-hs-stage>
            <div className="hs-grid" role="group" aria-label="Services" data-hs-grid />
            <canvas className="hs-canvas" data-hs-canvas aria-hidden="true" />
          </div>
          <div className="hs-monitor" aria-hidden="true">
            <canvas className="hs-trace" data-hs-trace />
            <div className="hs-vitals"><span className="hs-bpm" data-hs-bpm>—</span><span className="ma-label">bpm</span><span className="ma-label hs-sig" data-hs-sig>signal 0%</span></div>
          </div>
          <div className="hs-caption">
            <span className="hs-cap"><b>Auscultation</b> · <i>find the spot where it’s loudest</i></span>
            <span className="ma-label hs-keys">drag · ← → · Enter · Esc</span>
          </div>
          <p className="hs-live" aria-live="polite" data-hs-live />
        </div>
      </div>
    </div>
  );
}
