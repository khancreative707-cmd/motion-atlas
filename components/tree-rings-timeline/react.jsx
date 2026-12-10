// <TreeRingsTimeline /> — a yearly history drawn as a tree's cross-section. Same markup + class names as demo.html so style.css works.
// The accretion geometry + growth spring is the vanilla mount() from script.js (copy it next to this file as ./tree-rings-timeline.js
// and swap YEARS for your data).
import { useEffect, useRef } from "react";
import mountRings from "./tree-rings-timeline.js";

export function TreeRingsTimeline() {
  const ref = useRef(null);
  useEffect(() => mountRings(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-tree-rings-timeline ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 403<span className="tr-long"> — Tree-ring timeline</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-tr-readout>13 rings</span></div>
        <div className="tr-card">
          <div className="tr-slice" data-tr-slice>
            <canvas className="tr-canvas" data-tr-canvas aria-hidden="true" />
            <span className="ma-label tr-hint" aria-hidden="true">drag outward to grow</span>
          </div>
          <div className="tr-side">
            <p className="tr-eyebrow">Studio history · <span data-tr-ring>ring 13 of 13</span></p>
            <p className="tr-year" data-tr-year>2026</p>
            <p className="tr-note" data-tr-note>This year. Still growing.</p>
            <dl className="tr-facts">
              <div><dt>width</dt><dd data-tr-width>3.5 mm</dd></div>
              <div><dt>season</dt><dd data-tr-season>good</dd></div>
              <div><dt>age</dt><dd data-tr-age>12 yrs</dd></div>
            </dl>
          </div>
          <div className="tr-scrub">
            <div className="tr-track" data-tr-track role="slider" tabIndex={0} aria-label="Year" aria-valuemin={2014} aria-valuemax={2026} aria-valuenow={2026} aria-valuetext="2026">
              <div className="tr-rail" aria-hidden="true"><span className="tr-fill" data-tr-fill /></div>
              <div className="tr-ticks" aria-hidden="true" data-tr-ticks />
              <span className="tr-thumb" data-tr-thumb aria-hidden="true" />
            </div>
          </div>
          <div className="tr-caption">
            <span className="tr-cap"><b>Cross-section</b> · <i>thin rings were the interesting years</i></span>
            <span className="ma-label tr-keys">drag · ← → · Home End</span>
          </div>
          <p className="tr-live" aria-live="polite" data-tr-live />
        </div>
      </div>
    </div>
  );
}
