// <PlanShifter gear="3" onGear={({ gear, plan }) => setPlan(plan)} />
// Same markup + class names as demo.html so style.css works unchanged. The gate constraint, synchro detents and
// grip spring are the vanilla mount() from script.js (copy it next to this file as ./gear-shifter-h.js).
import { useEffect, useRef } from "react";
import mountShifter from "./gear-shifter-h.js";

const PLANS = [["1", "Free", "₹0"], ["2", "Solo", "₹299"], ["3", "Team", "₹749"], ["4", "Studio", "₹1,899"], ["5", "Scale", "₹4,999"], ["R", "Pause plan", "keeps data"]];

export function PlanShifter({ gear = "3", onGear }) {
  const ref = useRef(null);
  const cb = useRef(onGear);
  cb.current = onGear;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountShifter(el);
    const host = el.querySelector(".ma-gear-shifter-h");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("gs:gear", h);
    return () => { host.removeEventListener("gs:gear", h); cleanup(); };
  }, []);
  useEffect(() => { ref.current?.querySelector(".ma-gear-shifter-h")?.__gs?.shift(gear); }, [gear]);
  return (
    <div ref={ref}>
      <div className="ma-gear-shifter-h ma-scene" data-gs data-gear={gear}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 523<span className="gs-long"> — H-pattern plan shifter</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-gs-readout>in gear</span></div>
        <div className="gs-card">
          <div className="gs-gatewrap">
            <svg className="gs-gate" viewBox="0 0 360 360" data-gs-svg>
              <g data-gs-plate />
              <g className="gs-knob" data-gs-knob role="slider" tabIndex={0} aria-label="Gear lever" aria-valuemin={0} aria-valuemax={6}>
                <ellipse className="gs-shadow" data-gs-shadow rx="40" ry="34" />
                <path className="gs-shaft" data-gs-shaft d="" />
                <circle className="gs-ball" r="34" /><circle className="gs-ball-hl" r="34" data-gs-hl /><circle className="gs-cap" r="17" />
                <text className="gs-capnum" data-gs-capnum textAnchor="middle" dy="5">{gear}</text>
              </g>
            </svg>
          </div>
          <div className="gs-side">
            <p className="gs-eyebrow">Pricing · billed monthly</p>
            <h3 className="gs-title">Pick a gear, <em>pay accordingly.</em></h3>
            <div className="gs-plans" role="radiogroup" aria-label="Plan" data-gs-plans>
              {PLANS.map(([g, n, p]) => (
                <button key={g} type="button" role="radio" className={"gs-plan" + (g === "R" ? " gs-rev" : "")} data-g={g}><span className="gs-n">{g}</span><span className="gs-pn">{n}</span><span className="gs-pp">{p}</span></button>
              ))}
            </div>
            <button type="button" className="gs-cta" data-gs-cta>Continue</button>
            <div className="gs-caption"><span className="gs-cap"><b>Shifter</b> · <i>commitment, with a little resistance</i></span><span className="ma-label" data-gs-meta>synchro</span></div>
          </div>
          <p className="gs-sr" aria-live="polite" data-gs-live />
        </div>
      </div>
    </div>
  );
}
