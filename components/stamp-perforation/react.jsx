// <StampPerforation onPick={({ index, name }) => setCover(index)} />
// Same markup + class names as demo.html so style.css works unchanged. The stamps, bridge physics and the fly to
// the postcard are the vanilla mount() from script.js (copy it next to this file as ./stamp-perforation.js; edit
// its STAMPS array). It builds the stamps itself and returns its cleanup.
import { useEffect, useRef } from "react";
import mountStamps from "./stamp-perforation.js";

export function StampPerforation({ onPick }) {
  const ref = useRef(null);
  const cb = useRef(onPick);
  cb.current = onPick;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountStamps(el);
    const h = (e) => cb.current?.(e.detail);
    el.addEventListener("sf:pick", h);
    return () => { el.removeEventListener("sf:pick", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-stamp-perforation ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 249<span className="sf-long"> — Stamp perforation</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sf-readout>6 on the sheet</span></div>
      
        <div className="sf-card">
          <div className="sf-head">
            <p className="sf-eyebrow">Cover image · pick one</p>
            <h3 className="sf-title">Tear out <em>the one you want.</em></h3>
          </div>
      
          <div className="sf-layout">
            <div className="sf-sheet" data-sf-sheet role="group" aria-label="Sheet of photo stamps. Press a stamp and pull to tear it out, or press Enter on it.">
              <div className="sf-grid" data-sf-grid />
              <span className="sf-selvage ma-label" aria-hidden="true">Atlas post · 6 × 24 · 2026</span>
            </div>
            <div className="sf-postcard" data-sf-postcard>
              <div className="sf-pc-left">
                <span className="ma-label sf-pc-l">Cover</span>
                <p className="sf-pc-title" data-sf-pc-title>none yet</p>
                <span className="sf-pc-lines"><i /><i /><i /></span>
              </div>
              <div className="sf-pc-box" data-sf-box><span>place<br />stamp<br />here</span></div>
            </div>
          </div>
      
          <div className="sf-caption">
            <span className="sf-cap"><b>Stamps</b> · <i>choosing, with consequences</i></span>
            <span className="sf-actions">
              <span className="ma-label sf-keys">hover · press &amp; pull · enter</span>
              <button type="button" className="sf-btn" data-sf-reset>New sheet</button>
            </span>
          </div>
          <p className="sf-sr" aria-live="polite" data-sf-live />
        </div>
      </div>
    </div>
  );
}
