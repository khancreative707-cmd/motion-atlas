// <SailTrim sheet={0.34} onTrim={({ sheet, state }) => setCadence(sheet)} />
// Same markup + class names as demo.html so style.css works unchanged. The boom/sheet constraint, membrane sail,
// telltales and wind shifts are the vanilla mount() from script.js (copy it next to this file as ./sailboat-trim.js).
import { useEffect, useRef } from "react";
import mountSailTrim from "./sailboat-trim.js";

export function SailTrim({ sheet = 0.34, onTrim }) {
  const ref = useRef(null);
  const cb = useRef(onTrim);
  cb.current = onTrim;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountSailTrim(el);
    const host = el.querySelector(".ma-sailboat-trim");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("st:trim", h);
    return () => { host.removeEventListener("st:trim", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-sailboat-trim ma-scene" data-st data-sheet={sheet}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 528<span className="sb-long"> — Sail trim tuner</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sb-readout>wind</span></div>
        <div className="sb-card">
          <div className="sb-water"><svg className="sb-svg" viewBox="0 0 400 400" data-sb-svg aria-hidden="true"><g data-sb-art /></svg></div>
          <div className="sb-side">
            <p className="sb-eyebrow">Settings · newsletter · cadence</p>
            <h3 className="sb-title">Trim it till <em>it draws.</em></h3>
            <p className="sb-sub">Too few emails and the sail luffs: nobody notices. Too many and it stalls: everyone mutes. The audience shifts, so keep a hand on the sheet.</p>
            <div className="sb-read">
              <p><span className="ma-label">cadence</span><b data-sb-val>3 a week</b></p>
              <p><span className="ma-label">boat speed</span><b data-sb-speed>0.0 kn</b></p>
              <p><span className="ma-label">sail</span><b data-sb-state>drawing</b></p>
            </div>
            <div className="sb-sheet">
              <span className="ma-label">haul</span>
              <div className="sb-track" data-sb-track role="slider" tabIndex={0} aria-label="Sheet: newsletter cadence" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(sheet * 100)}>
                <span className="sb-fill" data-sb-fill /><span className="sb-band" data-sb-band /><span className="sb-thumb" data-sb-thumb />
              </div>
              <span className="ma-label">ease</span>
            </div>
            <div className="sb-caption"><span className="sb-cap"><b>Trim</b> · <i>watch the telltales, not the number</i></span><span className="ma-label" data-sb-meta>α</span></div>
          </div>
          <p className="sb-sr" aria-live="polite" data-sb-live />
        </div>
      </div>
    </div>
  );
}
