// <FlagBanner /> — a cloth announcement bar on a rod (verlet cloth in WebGL). Same markup + class names as demo.html so style.css works.
// The cloth simulation is the vanilla mount() from script.js (copy it next to this file as ./flag-banner.js); change TEXT there.
import { useEffect, useRef } from "react";
import mountBanner from "./flag-banner.js";

export function FlagBanner({ href = "#notes" }) {
  const ref = useRef(null);
  useEffect(() => mountBanner(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-flag-banner ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 404<span className="fb-long"> — Cloth announcement</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-fb-readout>wind · calm</span></div>
        <div className="fb-card" data-fb-card>
          <div className="fb-rod" data-fb-rod aria-hidden="true"><span className="fb-knob" /><span className="fb-knob" /></div>
          <canvas className="fb-canvas" data-fb-canvas aria-hidden="true" />
          <div className="fb-announce" data-fb-announce>
            <h3 className="fb-sr">Atlas 2.0 is out.</h3>
            <a className="fb-hit" href={href} data-fb-hit aria-label="Atlas 2.0 is out — read the release notes" />
          </div>
          <div className="fb-page" data-fb-page>
            <nav className="fb-nav" aria-label="Demo page">
              <span className="fb-logo">atlas<span className="fb-logo-dot" aria-hidden="true" /></span>
              <span className="fb-links"><span>docs</span><span>changelog</span><span>pricing</span></span>
            </nav>
            <div className="fb-hero">
              <div>
                <p className="fb-eyebrow">Release 2.0 · 10.12.26</p>
                <p className="fb-head">Motion, <em>honestly simulated.</em></p>
              </div>
              <img className="fb-photo" data-fb-photo alt="" width="480" height="203" decoding="async" loading="lazy" />
            </div>
          </div>
          <div className="fb-caption">
            <span className="fb-cap"><b>Banner</b> · <i>announcements should be easy to blow away</i></span>
            <span className="fb-actions">
              <a className="fb-read" href={href} data-fb-read>Read the notes</a>
              <button type="button" className="fb-toggle" data-fb-toggle>Dismiss</button>
            </span>
          </div>
          <p className="fb-live" aria-live="polite" data-fb-live />
        </div>
      </div>
    </div>
  );
}
