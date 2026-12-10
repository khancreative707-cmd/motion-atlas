// <PlantProgress /> — onboarding checklist whose progress grows a phototropic vine. Same markup + class names as demo.html so style.css works.
// The growth simulation is the vanilla mount() from script.js (copy it next to this file as ./plant-progress.js); it reads the checkboxes.
import { useEffect, useRef } from "react";
import mountVine from "./plant-progress.js";

export function PlantProgress() {
  const ref = useRef(null);
  useEffect(() => mountVine(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-plant-progress ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 408<span className="pp-long"> — Phototropic vine progress</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-pp-readout>0 cm · 0 leaves</span></div>
      
        <div className="pp-card">
          <div className="pp-side">
            <p className="pp-eyebrow">Set up your studio · <span data-pp-count>1 of 5</span></p>
            <h3 className="pp-title">Grow it <em>a step at a time.</em></h3>
            <div className="pp-bar" role="progressbar" aria-label="Setup progress" aria-valuemin="0" aria-valuemax="5" aria-valuenow="1" data-pp-bar><span className="pp-fill" data-pp-fill /></div>
            <ul className="pp-list" role="list" data-pp-list>
              <li><label className="pp-item"><input type="checkbox" defaultChecked /><span className="pp-box" aria-hidden="true" /><span className="pp-txt">Name your studio</span><span className="pp-meta">01</span></label></li>
              <li><label className="pp-item"><input type="checkbox" /><span className="pp-box" aria-hidden="true" /><span className="pp-txt">Upload a cover photo</span><span className="pp-meta">02</span></label></li>
              <li><label className="pp-item"><input type="checkbox" /><span className="pp-box" aria-hidden="true" /><span className="pp-txt">Invite a collaborator</span><span className="pp-meta">03</span></label></li>
              <li><label className="pp-item"><input type="checkbox" /><span className="pp-box" aria-hidden="true" /><span className="pp-txt">Connect a domain</span><span className="pp-meta">04</span></label></li>
              <li><label className="pp-item"><input type="checkbox" /><span className="pp-box" aria-hidden="true" /><span className="pp-txt">Publish the first page</span><span className="pp-meta">05</span></label></li>
            </ul>
          </div>
          <div className="pp-pot" data-pp-pot>
            <canvas className="pp-canvas" data-pp-canvas aria-hidden="true" />
            <span className="pp-window" aria-hidden="true" />
            <span className="ma-label pp-hint" aria-hidden="true" data-pp-hint>move = light</span>
          </div>
          <div className="pp-caption">
            <span className="pp-cap"><b>Vine</b> · <i>it remembers where the light was</i></span>
            <span className="ma-label pp-keys">Tab · Space = check</span>
          </div>
          <p className="pp-live" aria-live="polite" data-pp-live />
        </div>
      </div>
    </div>
  );
}
