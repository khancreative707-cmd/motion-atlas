// <TensionSlider min={1} max={100} value={24} unit="seats" rate={16} label="Team seats" />
// Same markup + class names as demo.html so style.css works unchanged. The band physics are the vanilla
// mount() from script.js (copy it next to this file as ./tension-slider.js); onChange fires from aria-valuenow.
import { useEffect, useRef } from "react";
import mountTensionSlider from "./tension-slider.js";

export function TensionSlider({ min = 1, max = 100, value = 24, unit = "seats", rate = 16, label = "Team seats", onChange }) {
  const ref = useRef(null);
  useEffect(() => {
    const cleanup = mountTensionSlider(ref.current);
    const thumb = ref.current.querySelector(".ts-thumb");
    const mo = new MutationObserver(() => onChange?.(+thumb.getAttribute("aria-valuenow")));
    mo.observe(thumb, { attributes: true, attributeFilter: ["aria-valuenow"] });
    return () => { mo.disconnect(); cleanup(); };
  }, [min, max, unit, rate]);
  const ticks = [min, Math.round(min + (max - min) * 0.25), Math.round(min + (max - min) * 0.5), Math.round(min + (max - min) * 0.75), max];
  return (
    <div ref={ref}>
      <div className="ma-tension-slider ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 06<span className="ts-long"> — Rubber-band slider</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ts-tension>tension 0.00 N</span></div>
        <div className="ts-card">
          <div className="ts-head">
            <div>
              <p className="ts-eyebrow">Plan · {label.toLowerCase()}</p>
              <p className="ts-big"><span className="ts-num" data-ts-num>{value}</span> <em data-ts-unit>{unit}</em></p>
            </div>
            {rate ? <div className="ts-price"><span className="ts-price-n" data-ts-price>${value * rate}</span><span className="ma-label">per month · billed yearly</span></div> : null}
          </div>
          <div className="ts-track" data-ts-track data-min={min} data-max={max} data-value={value} data-unit={unit} data-rate={rate}>
            <svg className="ts-band" aria-hidden="true">
              <circle className="ts-loop ts-loop-l" r="9" /><circle className="ts-loop ts-loop-r" r="9" />
              <path className="ts-edge ts-edge-lo" /><path className="ts-lo" /><path className="ts-edge ts-edge-hi" /><path className="ts-hi" />
              <g className="ts-peg ts-peg-l"><circle r="7" /><path d="M-3.2 -3.2 3.2 3.2" /></g>
              <g className="ts-peg ts-peg-r"><circle r="7" /><path d="M-3.2 3.2 3.2 -3.2" /></g>
            </svg>
            <div className="ts-bubble" aria-hidden="true"><span data-ts-bubble>{value} {unit}</span></div>
            <div className="ts-thumb" role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} />
          </div>
          <div className="ts-scale" aria-hidden="true">{ticks.map((t) => <span key={t}>{t}</span>)}</div>
          <div className="ts-caption">
            <span className="ts-cap"><b>{unit[0].toUpperCase() + unit.slice(1)}</b> · <i>stretch it, it forgives you</i></span>
            <span className="ma-label ts-keys">drag · pull · ← →</span>
          </div>
        </div>
      </div>
    </div>
  );
}
