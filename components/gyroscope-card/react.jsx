// <GyroscopeCard pinned onPin={({ pinned }) => save(pinned)} />
// Same markup + class names as demo.html so style.css works unchanged. The gyroscope equations, rotor spin-up/down
// and the CSS hand-off are the vanilla mount() from script.js (copy it next to this file as ./gyroscope-card.js).
import { useEffect, useRef } from "react";
import mountGyroCard from "./gyroscope-card.js";

export function GyroscopeCard({ pinned = true, onPin }) {
  const ref = useRef(null);
  const cb = useRef(onPin);
  cb.current = onPin;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountGyroCard(el);
    const host = el.querySelector(".ma-gyroscope-card");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("gc:pin", h);
    return () => { host.removeEventListener("gc:pin", h); cleanup(); };
  }, [pinned]);
  return (
    <div ref={ref}>
      <div className="ma-gyroscope-card ma-scene" data-gc-card data-pinned={String(pinned)}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 207<span className="gc-long"> — Gyroscope card</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-gc-readout>12 400 rpm · pinned</span></div>
        <div className="gc-wrap">
          <div className="gc-stagearea" data-gc-area>
            <div className="gc-shadow" data-gc-shadow aria-hidden="true" />
            <article className="gc-card" tabIndex={0} aria-label="Pinned card: Q4 roadmap. Arrow keys push it." data-gc-tile>
              <div className="gc-photo" data-gc-photo><span className="gc-pin" data-gc-pin>pinned</span>
                <div className="gc-rotor" aria-hidden="true"><div className="gc-rotor-disc" data-gc-rotor /><span className="gc-rotor-hub" /></div>
              </div>
              <div className="gc-body">
                <p className="gc-k">Board · roadmap</p>
                <h3 className="gc-title">Q4, <em>held steady</em></h3>
                <p className="gc-meta"><span>12 tasks</span><span>3 owners</span><span>due 19.12.26</span></p>
              </div>
              <span className="gc-sheen" data-gc-sheen aria-hidden="true" />
            </article>
          </div>
          <div className="gc-side">
            <p className="gc-eyebrow">Pinned items · gyro-stabilised</p>
            <p className="gc-big"><span data-gc-rpm>12 400</span><small>rpm</small></p>
            <p className="gc-state"><em data-gc-state>pinned, and it won't be pushed</em></p>
            <div className="gc-meter" aria-hidden="true"><i data-gc-bar /></div>
            <div className="gc-actions">
              <button type="button" className="gc-btn gc-btn-main" data-gc-toggle aria-pressed={pinned}>{pinned ? "Unpin" : "Pin it"}</button>
              <button type="button" className="gc-btn" data-gc-nudge>Give it a shove</button>
            </div>
            <div className="gc-caption">
              <span className="gc-cap"><b>Pin</b> · <i>push it and it goes sideways, on principle</i></span>
              <span className="ma-label gc-keys">drag · arrows</span>
            </div>
          </div>
          <p className="gc-sr" aria-live="polite" data-gc-live />
        </div>
      </div>
    </div>
  );
}
