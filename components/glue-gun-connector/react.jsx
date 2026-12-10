// <GlueGunConnector />  — read joints with root.querySelector(".ma-glue-gun-connector").glueGun.links()
// Same markup + class names as demo.html so style.css works unchanged. The glue physics are the vanilla mount() from
// script.js (copy it next to this file as ./glue-gun-connector.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountGlueGun from "./glue-gun-connector.js";

export function GlueGunConnector() {
  const ref = useRef(null);
  useEffect(() => mountGlueGun(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-glue-gun-connector ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 491<span className="gg-long"> — Glue gun connector</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-gg-readout>gun warm · 0 joints</span></div>
      
        <div className="gg-card">
          <div className="gg-head">
            <div>
              <p className="gg-eyebrow">Automations · workspace atlas · 3 sources</p>
              <h3 className="gg-title">Glue your <em>tools together.</em></h3>
            </div>
            <p className="gg-status"><span className="gg-chip" data-gg-count>0 set</span><span className="ma-label">hot glue sets in ~2 s</span></p>
          </div>
          <div className="gg-board" data-gg-board>
            <canvas className="gg-canvas" data-gg-canvas aria-hidden="true" />
            <div className="gg-col gg-src">
              <button type="button" className="gg-item" data-gg-src="stripe" aria-pressed="false"><b>Stripe</b><span>payment succeeded</span><i className="gg-pad" aria-hidden="true" /></button>
              <button type="button" className="gg-item" data-gg-src="typeform" aria-pressed="false"><b>Typeform</b><span>new response</span><i className="gg-pad" aria-hidden="true" /></button>
              <button type="button" className="gg-item" data-gg-src="calendar" aria-pressed="false"><b>Calendar</b><span>event booked</span><i className="gg-pad" aria-hidden="true" /></button>
            </div>
            <div className="gg-col gg-dst">
              <button type="button" className="gg-item" data-gg-dst="invoices"><i className="gg-pad" aria-hidden="true" /><b>Invoices</b><span>append a row</span></button>
              <button type="button" className="gg-item" data-gg-dst="crm"><i className="gg-pad" aria-hidden="true" /><b>CRM</b><span>create a contact</span></button>
              <button type="button" className="gg-item" data-gg-dst="slack"><i className="gg-pad" aria-hidden="true" /><b>Slack</b><span>post to #ops</span></button>
            </div>
          </div>
          <div className="gg-caption">
            <span className="gg-cap"><b>Glue gun</b> · <i>integrations, but you can see the seams</i></span>
            <span className="gg-actions"><span className="ma-label gg-keys">drag pad to pad · or tap, then tap</span><button type="button" className="gg-ghost" data-gg-peel>Peel all</button></span>
          </div>
          <p className="gg-sr" aria-live="polite" data-gg-live />
        </div>
      </div>
    </div>
  );
}
export default GlueGunConnector;
