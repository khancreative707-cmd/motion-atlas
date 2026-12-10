// <ThermometerProgress value={raised / goal} goal={100000} currency="₹" locale="en-IN" onChange={({ amount }) => save(amount)} />
// Same markup + class names as demo.html so style.css works unchanged. The thermal-lag physics and the glass are the
// vanilla mount() from script.js (copy it next to this file as ./thermometer-progress.js). After mount, new `value`
// props are pushed in with the component's own `tp:set` event, so the liquid lags and overshoots instead of jumping.
import { useEffect, useRef } from "react";
import mountThermometer from "./thermometer-progress.js";

export function ThermometerProgress({ value = 0.642, goal = 100000, currency = "₹", locale = "en-IN", liquid = "alcohol",
  eyebrow = "Fundraiser · reading-room roof", onChange, onGoal }) {
  const ref = useRef(null);
  const cbs = useRef({});
  cbs.current = { onChange, onGoal };
  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountThermometer(el);
    const host = el.querySelector(".ma-thermometer-progress");
    const ch = (e) => cbs.current.onChange?.(e.detail);
    const gl = (e) => cbs.current.onGoal?.(e.detail);
    host.addEventListener("tp:change", ch); host.addEventListener("tp:goal", gl);
    return () => { host.removeEventListener("tp:change", ch); host.removeEventListener("tp:goal", gl); cleanup(); };
  }, [goal, currency, locale, liquid]);
  useEffect(() => {
    ref.current?.querySelector(".ma-thermometer-progress")?.dispatchEvent(new CustomEvent("tp:set", { detail: { value } }));
  }, [value]);
  return (
    <div ref={ref}>
      <div className="ma-thermometer-progress ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 25<span className="tp-long"> — Thermometer progress</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-tp-readout>reading 00%</span></div>
        <div className="tp-card" data-tp data-value={value} data-goal={goal} data-currency={currency} data-locale={locale} data-liquid={liquid}>
          <div className="tp-copy">
            <p className="tp-eyebrow">{eyebrow}</p>
            <h3 className="tp-title"><span className="tp-amount" data-tp-amount>{currency}{nf.format(value * goal)}</span> <em>of <span data-tp-goal>{currency}{nf.format(goal)}</span></em></h3>
            <div className="tp-stats">
              <span className="tp-pct" data-tp-pct>{Math.round(value * 100)}%</span>
              <span className="tp-state" data-tp-state>warming up</span>
            </div>
            <div className="tp-actions">
              <button type="button" className="tp-btn tp-heat" data-tp-heat><span className="tp-heat-dot" aria-hidden="true" />Hold to donate</button>
              <button type="button" className="tp-btn" data-tp-cool>Refund 10%</button>
            </div>
            <div className="tp-caption">
              <span className="tp-cap"><b>Goal</b> · <i>runs a little hot, then settles</i></span>
              <span className="ma-label tp-keys">hold · drag · ↑ ↓</span>
            </div>
          </div>
          <div className="tp-instrument">
            <div className="tp-scale" aria-hidden="true" data-tp-scale />
            <div className="tp-tube" role="slider" tabIndex={0} aria-label="Amount raised" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={110} aria-valuenow={Math.round(value * 100)}>
              <canvas className="tp-canvas" aria-hidden="true" />
            </div>
          </div>
          <p className="tp-sr" aria-live="polite" data-tp-live />
        </div>
      </div>
    </div>
  );
}
