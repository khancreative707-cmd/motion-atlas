// <CompassHeading heading={227} onChange={({ heading, point }) => setAspect(heading)} />
// Same markup + class names as demo.html so style.css works unchanged. Bezel flywheel, damped card and bubble are the
// vanilla mount() from script.js (copy it next to this file as ./compass-heading.js); ch:change fires once the card settles.
import { useEffect, useRef } from "react";
import mountCompass from "./compass-heading.js";

export function CompassHeading({ heading = 227, label = "Balcony faces", onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountCompass(el);
    const host = el.querySelector(".ma-compass-heading");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("ch:change", h);
    return () => { host.removeEventListener("ch:change", h); cleanup(); };
  }, [heading]);
  return (
    <div ref={ref}>
      <div className="ma-compass-heading ma-scene" data-ch-compass data-heading={heading}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 204<span className="ch-long"> — Compass heading</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ch-readout>hdg {heading}°</span></div>
        <div className="ch-card">
          <div className="ch-dial" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={359} aria-valuenow={heading} data-ch-dial>
            <div className="ch-bezel" data-ch-bezel aria-hidden="true" />
            <div className="ch-bowl" aria-hidden="true" />
            <div className="ch-rose" data-ch-rose aria-hidden="true" />
            <div className="ch-bubble" data-ch-bubble aria-hidden="true" />
            <div className="ch-glass" aria-hidden="true" />
            <span className="ch-lubber" aria-hidden="true" />
          </div>
          <div className="ch-side">
            <p className="ch-eyebrow">Flat 4b · balcony faces</p>
            <p className="ch-big"><span data-ch-deg>{heading}</span><sup>°</sup> <em data-ch-point>south-west</em></p>
            <p className="ch-gloss"><span className="ch-sun" aria-hidden="true" /><span data-ch-gloss>golden afternoons, warm evenings</span></p>
            <div className="ch-points" role="group" aria-label="Quick points" data-ch-points />
            <div className="ch-caption">
              <span className="ch-cap"><b>Aspect</b> · <i>turn the ring, let the card settle</i></span>
              <span className="ma-label ch-keys">drag · flick · ← →</span>
            </div>
          </div>
          <p className="ch-sr" aria-live="polite" data-ch-live />
        </div>
      </div>
    </div>
  );
}
