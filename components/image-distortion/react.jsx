// React: <ImageDistortion /> — wraps the vanilla WebGL module (copy script.js as image-distortion.js and js/core.js as core.js).
import { useEffect, useRef } from "react";
import mountDistortion from "./image-distortion.js";

export function ImageDistortion() {
  const ref = useRef(null);
  useEffect(() => mountDistortion(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-image-distortion">
        <div className="mid-bar">
          <div className="mid-tabs" role="tablist" aria-label="Transition effect">
            <button type="button" role="tab" aria-selected="true" data-mode="0">Liquid</button>
            <button type="button" role="tab" aria-selected="false" data-mode="1">RGB split</button>
            <button type="button" role="tab" aria-selected="false" data-mode="2">Pixel dissolve</button>
          </div>
          <span className="mid-hint">Hover to transition · click to cycle</span>
        </div>
        <div className="mid-frame" tabIndex={0} role="button" aria-label="Image transition">
          <canvas className="mid-canvas" aria-hidden="true" />
          <div className="mid-fallback" aria-hidden="true" />
          <div className="mid-caption" aria-live="polite"><span className="mid-idx">01</span><span className="mid-name">Dune</span></div>
        </div>
      </div>
    </div>
  );
}
