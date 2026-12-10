// <PotteryWheel onChange={(hours) => save(hours)} />
// Same markup + class names as demo.html so style.css works unchanged. The wheel physics are the vanilla mount() from
// script.js (copy it next to this file as ./pottery-wheel.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountPotteryWheel from "./pottery-wheel.js";

export function PotteryWheel({ onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange); cb.current = onChange;
  useEffect(() => {
    const el = ref.current, cleanup = mountPotteryWheel(el);
    const live = el.querySelector("[data-pw-live]"), api = el.querySelector(".ma-pottery-wheel").potteryWheel;
    const mo = new MutationObserver(() => { if (/Wheel stopped|Recentred/.test(live.textContent)) cb.current?.(api.hours()); });
    mo.observe(live, { childList: true, characterData: true, subtree: true });
    return () => { mo.disconnect(); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-pottery-wheel ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 486<span className="pw-long"> — Pottery wheel</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-pw-readout>wheel still · 0 rpm</span></div>
      
        <div className="pw-card">
          <div className="pw-copy">
            <p className="pw-eyebrow">Focus budget · 40 h · week 51</p>
            <h3 className="pw-title">Throw <em>your week.</em></h3>
            <p className="pw-sub">Press the clay in on a day and the hours rise into its neighbours. Nothing is added, nothing is lost.</p>
            <ol className="pw-days" data-pw-days />
            <p className="pw-total"><span className="pw-chip" data-pw-total>40.0 h</span><span className="ma-label">clay is conserved</span></p>
            <div className="pw-actions">
              <button type="button" className="pw-go" data-pw-spin>Kick the wheel</button>
              <button type="button" className="pw-ghost" data-pw-reset>Recentre</button>
            </div>
          </div>
          <div className="pw-rig" data-pw-rig>
            <canvas className="pw-canvas" data-pw-canvas aria-hidden="true" />
            <div className="pw-hit" data-pw-hit role="slider" tabIndex={0} aria-label="Clay profile: ↑ ↓ choose a day, ← press in, → pull out" aria-valuemin={0} aria-valuemax={40} aria-valuenow={6} aria-valuetext="Monday 6.0 hours" />
          </div>
          <div className="pw-caption">
            <span className="pw-cap"><b>Wheel</b> · <i>a budget you can get your hands dirty in</i></span>
            <span className="ma-label pw-keys">press the spinning clay · ↑ ↓ day · ← →</span>
          </div>
          <p className="pw-sr" aria-live="polite" data-pw-live />
        </div>
      </div>
    </div>
  );
}
export default PotteryWheel;
