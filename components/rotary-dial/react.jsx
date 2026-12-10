// <RotaryDial pin="1969" length={4} onEntry={({ pin, ok }) => ok && unlock()} />
// Same markup + class names as demo.html so style.css works unchanged. The plate/governor physics are the vanilla
// mount() from script.js (copy it next to this file as ./rotary-dial.js); it fires `rd:entry` once LENGTH digits are in.
import { useEffect, useRef } from "react";
import mountRotaryDial from "./rotary-dial.js";

export function RotaryDial({ pin = "1969", length = 4, onEntry }) {
  const ref = useRef(null);
  const cb = useRef(onEntry);
  cb.current = onEntry;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountRotaryDial(el);
    const root = el.querySelector("[data-rd-root]");
    const h = (e) => cb.current?.(e.detail);
    root.addEventListener("rd:entry", h);
    return () => { root.removeEventListener("rd:entry", h); cleanup(); };
  }, [pin, length]);
  return (
    <div ref={ref}>
      <div className="ma-rotary-dial ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 23<span className="rd-long"> — Rotary dial PIN</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-rd-readout>0 / {length}</span></div>
        <div className="rd-card" data-rd-root data-pin={pin} data-length={length}>
          <div className="rd-head">
            <div>
              <p className="rd-eyebrow">Vault · enter code</p>
              <p className="rd-slots" data-rd-slots aria-hidden="true"><b /><b /><b /><b /></p>
            </div>
            <em className="rd-state" data-rd-state>dial a digit</em>
          </div>
          <div className="rd-stage">
            <div className="rd-dial" data-rd-dial role="group" tabIndex={0} aria-label="Rotary dial. Type 0 to 9 to dial a digit, Backspace to delete.">
              <div className="rd-plate" data-rd-plate aria-hidden="true" />
              <div className="rd-face" aria-hidden="true" />
              <div className="rd-stop" aria-hidden="true" />
              <div className="rd-hub" aria-hidden="true"><span data-rd-hub>·</span></div>
            </div>
          </div>
          <div className="rd-caption">
            <span className="rd-cap"><b>Vault</b> · <i>1969, obviously</i></span>
            <span className="ma-label rd-keys">drag a hole · 0–9 · ⌫</span>
          </div>
          <p className="rd-sr" aria-live="polite" data-rd-live />
        </div>
      </div>
    </div>
  );
}
