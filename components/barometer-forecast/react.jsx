// <BarometerTheme pressure={1031} onTheme={({ theme }) => document.documentElement.dataset.theme = theme === "paper" ? "light" : "dark"} />
// Same markup + class names as demo.html so style.css works unchanged. Drift, stick-slip friction, the glass tap and
// the set hand are the vanilla mount() from script.js (copy it next to this file as ./barometer-forecast.js).
import { useEffect, useRef } from "react";
import mountBarometer from "./barometer-forecast.js";

export function BarometerTheme({ pressure = 1031, onTheme }) {
  const ref = useRef(null);
  const cb = useRef(onTheme);
  cb.current = onTheme;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountBarometer(el);
    const host = el.querySelector(".ma-barometer-forecast");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("bf:theme", h);
    return () => { host.removeEventListener("bf:theme", h); cleanup(); };
  }, [pressure]);
  const picks = [["986", "Rain"], ["1010", "Change"], ["1031", "Fair"]];
  return (
    <div ref={ref}>
      <div className="ma-barometer-forecast ma-scene" data-bf-baro data-pressure={pressure}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 206<span className="bf-long"> — Barometer theme</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-bf-readout>{pressure} hPa · steady</span></div>
        <div className="bf-card">
          <div className="bf-dial" role="slider" tabIndex={0} aria-label="Pressure and theme" aria-valuemin={950} aria-valuemax={1060} aria-valuenow={pressure} data-bf-dial>
            <svg className="bf-svg" viewBox="-110 -110 220 220" aria-hidden="true">
              <defs data-bf-defs />
              <g data-bf-face />
              <g className="bf-cell" data-bf-cell />
              <g className="bf-set" data-bf-set><path d="M0 14 L-1.4 0 L0 -74 L1.4 0 Z" /><circle cy="-58" r="4.2" /></g>
              <g className="bf-needle" data-bf-needle><path d="M-2.2 22 L-0.9 0 L0 -86 L0.9 0 L2.2 22 Z" /><circle cy="24" r="6.5" /><circle className="bf-needle-eye" cy="-60" r="3.4" /></g>
              <circle className="bf-cap" r="7" /><circle className="bf-cap-in" r="2.4" />
            </svg>
            <div className="bf-glass" data-bf-glass aria-hidden="true" />
            <span className="bf-tap" data-bf-tap aria-hidden="true">tap</span>
          </div>
          <div className="bf-side">
            <p className="bf-eyebrow">Appearance · by the weather</p>
            <p className="bf-big"><span data-bf-zone>Fair</span> <em data-bf-theme>paper</em></p>
            <p className="bf-trend"><span className="bf-arrow" data-bf-arrow aria-hidden="true">→</span><span data-bf-trend>steady since you last looked</span></p>
            <div className="bf-seg" role="radiogroup" aria-label="Forecast">
              {picks.map(([p, label]) => <button key={p} type="button" role="radio" aria-checked={label === "Fair"} tabIndex={label === "Fair" ? 0 : -1} data-bf-pick={p}>{label}</button>)}
            </div>
            <div className="bf-preview is-paper" data-bf-preview aria-hidden="true">
              <div className="bf-pv-bar"><i /><i /><i /><span>studio.app</span></div>
              <div className="bf-pv-body">
                <p className="bf-pv-k">Today · 10.12.26</p>
                <p className="bf-pv-h">Good <em data-bf-greet>afternoon</em>, Khan.</p>
                <div className="bf-pv-row"><span className="bf-pv-chip">3 drafts</span><span className="bf-pv-line" /></div>
              </div>
            </div>
            <div className="bf-caption">
              <span className="bf-cap-t"><b>Barometer</b> · <i>tap the glass, sailors do</i></span>
              <span className="ma-label bf-keys">pick · drag · tap</span>
            </div>
          </div>
          <p className="bf-sr" aria-live="polite" data-bf-live />
        </div>
      </div>
    </div>
  );
}
