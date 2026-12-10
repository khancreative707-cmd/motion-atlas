// <OscilloscopeSignature persist="med" period={1.6} onSign={({ svg, points, typed }) => …} />
// Same markup and class names as demo.html (style.css works unchanged). Stroke capture, resampling, the beam and
// phosphor, the typed raster, offscreen pause and cleanup live in this folder's script.js — copy it beside this
// file and point its "../../js/core.js" import at your copy.
import { useEffect, useRef } from "react";
import mount from "./script.js";

export default function OscilloscopeSignature({ persist = "med", period = 1.6, onSign }) {
  const ref = useRef(null);
  const cb = useRef(onSign); cb.current = onSign;
  useEffect(() => {
    const cleanup = mount(ref.current);
    const host = ref.current.querySelector(".ma-oscilloscope-signature");
    const fn = (e) => cb.current && cb.current(e.detail);
    host.addEventListener("os:sign", fn);
    return () => { host.removeEventListener("os:sign", fn); cleanup(); };
  }, [persist, period]);
  return (
    <div ref={ref}>
      <div className="ma-oscilloscope-signature ma-scene" data-persist={persist} data-period={period}>
        <span data-os-hint hidden />
        <div className="os-wrap">
          <div className="os-copy">
            <label className="os-type"><span>or type your name</span><input type="text" data-os-typed maxLength={28} autoComplete="name" /></label>
            <div className="os-seg" role="group" aria-label="Phosphor persistence">
              {["short", "med", "long"].map((p) => <button key={p} type="button" data-os-p={p} aria-pressed={p === persist}>{p === "med" ? "Medium" : p}</button>)}
            </div>
            <div className="os-ctrl">
              <button type="button" className="os-btn" data-os-clear>Clear</button>
              <button type="button" className="os-btn os-sign" data-os-sign disabled>Sign &amp; confirm</button>
            </div>
          </div>
          <div className="os-scope">
            <div className="os-bezel">
              <div className="os-screen" role="img" aria-label="Oscilloscope screen, empty">
                <canvas className="os-phos" aria-hidden="true" />
                <span className="os-stamp" data-os-stamp aria-hidden="true" />
              </div>
              <div className="os-chans" aria-hidden="true">
                <div className="os-ch"><span>CH1 · X</span><canvas data-os-x /><i className="os-head" /></div>
                <div className="os-ch"><span>CH2 · Y</span><canvas data-os-y /><i className="os-head" /></div>
              </div>
              <div className="os-knobs" aria-hidden="true"><span>XY mode</span><span data-os-state /></div>
            </div>
          </div>
        </div>
        <p className="os-sr" aria-live="polite" data-os-live />
      </div>
    </div>
  );
}
