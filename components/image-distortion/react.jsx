// React: <ImageDistortion /> — wraps the vanilla WebGL module (copy script.js as image-distortion.js and js/core.js as core.js).
// Photos load from /assets/img (same-origin, so they upload straight into WebGL textures).
import { useEffect, useRef } from "react";
import mountDistortion from "./image-distortion.js";

export function ImageDistortion() {
  const ref = useRef(null);
  useEffect(() => mountDistortion(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-image-distortion ma-scene">
        <div className="ma-scene-meta tl" aria-hidden="true"><span className="ma-index">002</span><span className="ma-label">Image distortion</span></div>
        <div className="ma-scene-meta tr" aria-hidden="true"><span className="ma-label">WebGL · <b className="mid-pval">000</b></span></div>
        <div className="mid-layout">
          <div className="mid-side">
            <span className="ma-label mid-plate">Plate <b className="mid-idx">01</b> / 04</span>
            <h3 className="mid-title"><span className="mid-name">Dunes</span><br /><em className="mid-sub">at last light</em></h3>
            <p className="mid-desc">Two photographs, one shader, a spring in between.</p>
            <div className="mid-tabs" role="tablist" aria-label="Transition effect">
              <button type="button" role="tab" aria-selected="true" data-mode="0"><span className="mid-tn">01</span>Liquid</button>
              <button type="button" role="tab" aria-selected="false" data-mode="1"><span className="mid-tn">02</span>RGB split</button>
              <button type="button" role="tab" aria-selected="false" data-mode="2"><span className="mid-tn">03</span>Pixel dissolve</button>
            </div>
            <span className="ma-label mid-hint">Hover to transition · click to cycle</span>
          </div>
          <div className="mid-frame" tabIndex={0} role="button" aria-label="Image transition. Press Enter to show the next image.">
            <canvas className="mid-canvas" aria-hidden="true" />
            <div className="mid-fallback" aria-hidden="true" />
            <div className="mid-caption" aria-live="polite"><span className="mid-cidx">01 / 04</span><span className="mid-cname">Dunes · at last light</span></div>
            <span className="mid-bar" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>
  );
}
