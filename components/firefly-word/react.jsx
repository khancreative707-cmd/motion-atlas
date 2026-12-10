// <FireflyWord /> — empty state lit by pulse-coupled fireflies that sync and spell a word when watched.
// Same markup + class names as demo.html so style.css works. The simulation is the vanilla mount() from script.js
// (copy it next to this file as ./firefly-word.js and keep core.js reachable, or inline clamp/reduced).
import { useEffect, useRef } from "react";
import mountFireflies from "./firefly-word.js";

export function FireflyWord({ title = "Nothing new", aside = "tonight." }) {
  const ref = useRef(null);
  useEffect(() => mountFireflies(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-firefly-word ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 401<span className="fw-long"> — Firefly word</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-fw-readout>sync 0.00</span></div>
        <div className="fw-card">
          <div className="fw-head">
            <div>
              <p className="fw-eyebrow">Inbox · 0 unread · 22:10</p>
              <h3 className="fw-title">{title} <em>{aside}</em></h3>
            </div>
            <button type="button" className="fw-call" aria-pressed="false" data-fw-call><span className="fw-dot" aria-hidden="true" /><span data-fw-call-label>Call them</span></button>
          </div>
          <div className="fw-meadow" data-fw-meadow>
            <img className="fw-photo" data-fw-photo alt="" width="400" height="267" decoding="async" loading="lazy" />
            <canvas className="fw-canvas" data-fw-canvas aria-hidden="true" />
            <span className="ma-label fw-hint" aria-hidden="true" data-fw-hint>hover · hold</span>
          </div>
          <div className="fw-caption">
            <span className="fw-cap"><b>Fireflies</b> · <i>they only agree when you're watching</i></span>
            <span className="ma-label fw-meta" data-fw-meta>230 flies · out of step</span>
          </div>
          <p className="fw-live" aria-live="polite" data-fw-live />
        </div>
      </div>
    </div>
  );
}
