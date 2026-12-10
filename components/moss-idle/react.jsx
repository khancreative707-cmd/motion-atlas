// <MossIdle /> — moss creeps over an idle panel and is wiped away by interaction. Same markup + class names as demo.html.
// The reaction–diffusion growth is the vanilla mount() from script.js (copy it next to this file as ./moss-idle.js; set IDLE to your staleness window).
import { useEffect, useRef } from "react";
import mountMoss from "./moss-idle.js";

export function MossIdle() {
  const ref = useRef(null);
  useEffect(() => mountMoss(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-moss-idle ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 411<span className="mi-long"> — Moss idle</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-mi-readout>fresh</span></div>
      
        <div className="mi-card" data-mi-card>
          <div className="mi-head">
            <div>
              <p className="mi-eyebrow">Greenhouse 02 · sensors</p>
              <h3 className="mi-title">Leave it alone <em>long enough.</em></h3>
            </div>
            <button type="button" className="mi-refresh" data-mi-refresh>Refresh</button>
          </div>
          <div className="mi-grid">
            <div className="mi-tile"><span className="ma-label">humidity</span><span className="mi-val" data-mi-v="0">82<small>%</small></span><span className="mi-sub">↑ 3 since dawn</span></div>
            <div className="mi-tile"><span className="ma-label">soil temp</span><span className="mi-val" data-mi-v="1">17.4<small>°C</small></span><span className="mi-sub">steady</span></div>
            <div className="mi-tile"><span className="ma-label">light</span><span className="mi-val" data-mi-v="2">410<small>lux</small></span><span className="mi-sub">overcast</span></div>
          </div>
          <div className="mi-form">
            <label className="mi-field"><span className="ma-label">Mist schedule</span><input type="text" defaultValue="every 40 min, 06:00–20:00" data-mi-input /></label>
            <label className="mi-switch"><input type="checkbox" defaultChecked /><span className="mi-knob" aria-hidden="true" /><span>Alert me below 60%</span></label>
          </div>
          <div className="mi-caption">
            <span className="mi-cap"><b>Moss</b> · <i>it grows where nobody’s looking</i></span>
            <span className="ma-label mi-stale" data-mi-stale>updated just now</span>
          </div>
          <canvas className="mi-canvas" data-mi-canvas aria-hidden="true" />
          <p className="mi-live" aria-live="polite" data-mi-live />
        </div>
      </div>
    </div>
  );
}
