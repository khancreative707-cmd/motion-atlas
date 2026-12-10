// <EggTimerTwist onDone={() => notify("Eggs ready")} />
// Same markup + class names as demo.html so style.css works unchanged. The escapement / bell physics are the vanilla
// mount() from script.js (copy it next to this file as ./egg-timer-twist.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountEggTimer from "./egg-timer-twist.js";

export function EggTimerTwist({ onDone }) {
  const ref = useRef(null);
  const cb = useRef(onDone); cb.current = onDone;
  useEffect(() => {
    const el = ref.current, cleanup = mountEggTimer(el);
    const live = el.querySelector("[data-et-live]");
    const mo = new MutationObserver(() => { if (/Time's up/.test(live.textContent)) cb.current?.(); });
    mo.observe(live, { childList: true, characterData: true, subtree: true });
    return () => { mo.disconnect(); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-egg-timer-twist ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 482<span className="et-long"> — Egg timer twist</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-et-readout>unwound</span></div>
      
        <div className="et-card">
          <div className="et-copy">
            <p className="et-eyebrow">Breakfast · 2 eggs · rolling boil</p>
            <h3 className="et-title">Soft, jammy <em>or hard?</em></h3>
            <p className="et-time" data-et-time aria-hidden="true">00:00</p>
            <div className="et-presets" role="group" aria-label="Presets">
              <button type="button" className="et-chip" data-et-preset="4">Soft <span>4:00</span></button>
              <button type="button" className="et-chip" data-et-preset="6.5">Jammy <span>6:30</span></button>
              <button type="button" className="et-chip" data-et-preset="10">Hard <span>10:00</span></button>
            </div>
            <div className="et-actions">
              <button type="button" className="et-ff" data-et-ff aria-pressed="false">Hold to fast-forward</button>
              <button type="button" className="et-sound" role="switch" aria-checked="false" data-et-sound><span className="et-dot" aria-hidden="true" /><span data-et-sound-label>Sound off</span></button>
            </div>
          </div>
          <div className="et-rig" data-et-rig>
            <canvas className="et-canvas" data-et-canvas aria-hidden="true" />
            <div className="et-dial" data-et-dial role="slider" tabIndex={0} aria-label="Egg timer minutes, twist the top" aria-valuemin={0} aria-valuemax={60} aria-valuenow={0} aria-valuetext="Not set" />
          </div>
          <div className="et-caption">
            <span className="et-cap"><b>Egg timer</b> · <i>it ticks so you don&apos;t have to</i></span>
            <span className="ma-label et-keys">twist the top · ← → minutes · tap to hush</span>
          </div>
          <p className="et-sr" aria-live="polite" data-et-live />
        </div>
      </div>
    </div>
  );
}
export default EggTimerTwist;
