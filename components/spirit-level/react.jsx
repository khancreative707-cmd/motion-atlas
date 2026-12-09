// <SpiritLevel src="/assets/img/dunes.webp" tilt={-4.2} horizon={0.22} onChange={({ angle, level }) => save(angle)} />
// Same markup + class names as demo.html so style.css works unchanged. The ruler flywheel and bubble physics are the
// vanilla mount() from script.js (copy it next to this file as ./spirit-level.js); it fires `sl:change` whenever the
// horizon becomes level or leaves it, and the current correction is always on the ruler's aria-valuenow.
import { useEffect, useRef } from "react";
import mountSpiritLevel from "./spirit-level.js";

const fmt = (d) => (d < 0 ? "−" : "") + Math.abs(d).toFixed(1) + "°";

export function SpiritLevel({ src = "/assets/img/dunes.webp", alt = "Photo to straighten", tilt = -4.2, horizon = 0.22, onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountSpiritLevel(el);
    const host = el.querySelector(".ma-spirit-level");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("sl:change", h);
    return () => { host.removeEventListener("sl:change", h); cleanup(); };
  }, [src, tilt, horizon]);
  return (
    <div ref={ref}>
      <div className="ma-spirit-level ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 21<span className="sl-long"> — Spirit-level straighten</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sl-readout>tilt {fmt(tilt)}</span></div>
        <div className="sl-card">
          <div className="sl-head">
            <div>
              <p className="sl-eyebrow">Edit · straighten</p>
              <p className="sl-big"><span data-sl-angle>{fmt(tilt)}</span> <em data-sl-state>off level</em></p>
            </div>
            <button type="button" className="sl-btn" data-sl-level>Level it</button>
          </div>
          <div className="sl-frame" data-sl-frame data-tilt={tilt} data-horizon={horizon}>
            <img className="sl-photo" src={src} alt={alt} decoding="async" draggable="false" />
            <div className="sl-thirds" aria-hidden="true"><i /><i /><i /><i /></div>
            <div className="sl-horizon" aria-hidden="true" />
            <div className="sl-vial" aria-hidden="true">
              <span className="sl-vial-glass" />
              <span className="sl-mark sl-mark-l" /><span className="sl-mark sl-mark-r" />
              <span className="sl-bubble" />
            </div>
          </div>
          <div className="sl-ruler" role="slider" tabIndex={0} aria-label="Straighten" aria-valuemin={-45} aria-valuemax={45} aria-valuenow={0}>
            <div className="sl-strip" aria-hidden="true" />
            <span className="sl-needle" aria-hidden="true" />
          </div>
          <div className="sl-caption">
            <span className="sl-cap"><b>Horizon</b> · <i>the bubble always knows</i></span>
            <span className="ma-label sl-keys">drag · flick · ← →</span>
          </div>
          <p className="sl-sr" aria-live="polite" data-sl-live />
        </div>
      </div>
    </div>
  );
}
