// <CombinationDial combo="24-8-31" numbers={40} onUnlock={() => reveal()} onFail={() => log()}>
//   <p className="cd-note-body">your secret here</p>
// </CombinationDial>
// Same markup + class names as demo.html so style.css works unchanged. The dial physics, digit reading and door
// are the vanilla mount() from script.js (copy it next to this file as ./combination-dial.js); it fires
// cd:digit / cd:unlock / cd:fail / cd:lock on the root, which this wrapper forwards to props.
import { useEffect, useRef } from "react";
import mountCombinationDial from "./combination-dial.js";

export function CombinationDial({ combo = "24-8-31", numbers = 40, hint = true, label = "Private note · 040", children, onDigit, onUnlock, onFail, onLock }) {
  const ref = useRef(null);
  const cbs = useRef({});
  cbs.current = { onDigit, onUnlock, onFail, onLock };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountCombinationDial(el);
    const host = el.querySelector(".ma-combination-dial");
    const map = { "cd:digit": "onDigit", "cd:unlock": "onUnlock", "cd:fail": "onFail", "cd:lock": "onLock" };
    const h = (e) => cbs.current[map[e.type]]?.(e.detail);
    Object.keys(map).forEach((t) => host.addEventListener(t, h));
    return () => { Object.keys(map).forEach((t) => host.removeEventListener(t, h)); cleanup(); };
  }, [combo, numbers]);
  const parts = combo.split(/[^0-9]+/).filter(Boolean).slice(0, 3);
  const dirs = ["R", "L", "R"];
  return (
    <div ref={ref}>
      <div className="ma-combination-dial ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 24<span className="cd-long"> — Combination dial</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-cd-readout>locked · 00</span></div>
        <div className="cd-card">
          <div className="cd-safe" data-cd-safe data-combo={combo} data-numbers={numbers}>
            <div className="cd-vault" aria-hidden="true">
              <div className="cd-note" data-cd-note>
                <span className="ma-label cd-note-label">{label}</span>
                {children ?? <p className="cd-note-body">The spare key is under the <span className="cd-hl">fern</span>, not the doormat.</p>}
              </div>
            </div>
            <div className="cd-door" data-cd-door>
              <div className="cd-bolts" aria-hidden="true"><i /><i /><i /></div>
              <span className="cd-rivet r1" aria-hidden="true" /><span className="cd-rivet r2" aria-hidden="true" />
              <span className="cd-rivet r3" aria-hidden="true" /><span className="cd-rivet r4" aria-hidden="true" />
              <span className="cd-hinge h1" aria-hidden="true" /><span className="cd-hinge h2" aria-hidden="true" />
              {hint && (
                <div className="cd-postit" aria-hidden="true">
                  {parts.map((p, i) => <span key={i}>{p.padStart(2, "0")} {dirs[i]}</span>)}
                </div>
              )}
              <span className="cd-index" aria-hidden="true" />
              <div className="cd-dial" role="slider" tabIndex={0} aria-label="Combination dial" aria-valuemin={0} aria-valuemax={numbers - 1} aria-valuenow={0}>
                <canvas className="cd-face" aria-hidden="true" />
                <span className="cd-sheen" aria-hidden="true" />
              </div>
            </div>
          </div>
          <div className="cd-side">
            <p className="cd-eyebrow">Vault · private note</p>
            <h3 className="cd-title">Turn it <em>like you mean it.</em></h3>
            <div className="cd-now"><span className="ma-label">at</span><span className="cd-num" data-cd-num>00</span><span className="cd-dir" data-cd-dir>turn right</span></div>
            <ol className="cd-slots" aria-label="Combination entered">
              {dirs.map((d, i) => <li key={i} data-cd-slot><span className="ma-label">{d}</span><b>—</b></li>)}
            </ol>
            <div className="cd-actions">
              <button type="button" className="cd-btn cd-btn-main" data-cd-enter>Register</button>
              <button type="button" className="cd-btn" data-cd-reset>Clear</button>
            </div>
            <div className="cd-caption">
              <span className="cd-cap"><b>Combination</b> · <i>reverse to register</i></span>
              <span className="ma-label cd-keys">drag · ← → · enter</span>
            </div>
          </div>
          <p className="cd-sr" aria-live="polite" data-cd-live />
        </div>
      </div>
    </div>
  );
}
