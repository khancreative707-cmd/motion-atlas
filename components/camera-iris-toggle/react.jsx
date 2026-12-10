// <CameraIrisToggle photo="/me.jpg" blades={9} defaultOpen onChange={({ open, f }) => …} />
// Same markup and class names as demo.html (style.css works unchanged). The diaphragm physics, drawing, input,
// IntersectionObserver pause and cleanup live in this folder's script.js — copy it next to this file and point its
// "../../js/core.js" import at your copy of core.js.
import { useEffect, useRef } from "react";
import mount from "./script.js";

export default function CameraIrisToggle({ photo, alt = "Your camera preview", blades = 9, defaultOpen = true, onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange); cb.current = onChange;
  useEffect(() => {
    const cleanup = mount(ref.current);
    const host = ref.current.querySelector(".ma-camera-iris-toggle");
    const fn = (e) => cb.current && cb.current(e.detail);
    host.addEventListener("ci:change", fn);
    return () => { host.removeEventListener("ci:change", fn); cleanup(); };
  }, [photo, blades]);
  return (
    <div ref={ref}>
      <div className="ma-camera-iris-toggle ma-scene" data-blades={blades} data-open={String(defaultOpen)}>
        <div className="ma-scene-meta tr"><span className="ma-label" data-ci-hint>Drag the ring · tap to shut</span></div>
        <div className="ci-wrap">
          <div className="ci-copy">
            <p className="ci-eyebrow">Call settings · camera</p>
            <h3 className="ci-title">Close the <em>eye,</em> not the tab.</h3>
            <div className="ci-row">
              <button type="button" className="ci-switch" role="switch" aria-checked={defaultOpen} data-ci-switch>
                <span className="ci-knob" aria-hidden="true" />
                <span className="ci-sw-label" data-ci-swl>{defaultOpen ? "Camera on" : "Camera off"}</span>
              </button>
              <span className="ci-live-dot" data-ci-dot aria-hidden="true" />
            </div>
            <dl className="ci-read">
              <div><dt>Aperture</dt><dd data-ci-f>f/1.4</dd></div>
              <div><dt>Light</dt><dd data-ci-ev>100%</dd></div>
              <div><dt>Blades</dt><dd data-ci-n>{blades}</dd></div>
            </dl>
          </div>
          <div className="ci-stage">
            <div className="ci-lens" tabIndex={0} role="slider" aria-label="Aperture" aria-valuemin={0} aria-valuemax={9} aria-valuenow={0} aria-valuetext="f/1.4">
              <img className="ci-photo" data-ci-photo src={photo} alt={alt} decoding="async" />
              <canvas aria-hidden="true" />
            </div>
          </div>
        </div>
        <p className="ci-sr" aria-live="polite" data-ci-live />
      </div>
    </div>
  );
}
