// <GenevaPager onChange={({ page }) => track(page)} />
// Same markup + class names as demo.html so style.css works unchanged. The Geneva kinematics, flywheel crank,
// locking and photo strip are the vanilla mount() from script.js — copy it next to this file as ./geneva-pager.js
// (edit its PAGES for your own images). It fires `gp:change` on each new page and returns its cleanup.
import { useEffect, useRef } from "react";
import mountGenevaPager from "./geneva-pager.js";

export function GenevaPager({ eyebrow = "Field guide · five stops", onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountGenevaPager(el);
    const host = el.querySelector(".ma-geneva-pager");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("gp:change", h);
    return () => { host.removeEventListener("gp:change", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-geneva-pager ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 321<span className="gp-long"> — Geneva pager</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-gp-meta>dwell · locked</span></div>
        <div className="gp-card">
          <div className="gp-head">
            <p className="gp-eyebrow">{eyebrow}</p>
            <h3 className="gp-title">One turn, <em>one page.</em></h3>
          </div>
          <div className="gp-mech">
            <svg className="gp-svg" viewBox="0 36 372 248" aria-hidden="true">
              <rect className="gp-plate" x="4" y="40" width="364" height="240" rx="24" />
              <g data-gp-layer />
            </svg>
            <span className="gp-hit" data-gp-hit role="slider" tabIndex={0} aria-label="Drive crank: one full turn advances one page" aria-valuemin={1} aria-valuemax={5} aria-valuenow={1} aria-valuetext="Page 1 of 5, Dunes" />
          </div>
          <figure className="gp-view" role="group" aria-roledescription="carousel" aria-label="Field guide pages">
            <div className="gp-window"><div className="gp-strip" data-gp-strip /><span className="gp-gate" aria-hidden="true" /></div>
            <figcaption className="gp-meta">
              <span className="gp-count ma-index" data-gp-count>01 / 05</span>
              <span className="gp-ticks" data-gp-ticks aria-hidden="true" />
            </figcaption>
            <div className="gp-text" data-gp-text>
              <h4 className="gp-ptitle">Dunes</h4>
              <p className="gp-pdesc">Wind does the editing.</p>
            </div>
            <div className="gp-actions">
              <button type="button" className="gp-btn" data-gp-prev aria-label="Previous page">‹ back</button>
              <button type="button" className="gp-btn gp-next" data-gp-next aria-label="Next page">turn ›</button>
            </div>
          </figure>
          <div className="gp-caption">
            <span className="gp-cap"><b>Geneva drive</b> · <i>continuous effort, polite intermittent results</i></span>
            <span className="ma-label gp-keys">crank it · ← →</span>
          </div>
          <p className="gp-sr" aria-live="polite" data-gp-live />
        </div>
      </div>
    </div>
  );
}
