// <SmokeType onSend={(wish) => save(wish)} />
// Same markup + class names as demo.html so style.css works unchanged. The smoke is the vanilla mount() from
// script.js (copy it next to this file as ./smoke-type.js); the real <input> keeps the value, so read it on submit.
import { useEffect, useRef } from "react";
import mountSmokeType from "./smoke-type.js";

export function SmokeType({ onSend, placeholder = "a quiet year, a loud summer" }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const form = el.querySelector("[data-st-form]"), input = el.querySelector("[data-st-input]");
    const fn = () => { const v = input.value.trim(); if (v) onSend?.(v); };
    form.addEventListener("submit", fn, true);   // capture: runs before mount() clears the field
    const cleanup = mountSmokeType(el);
    return () => { form.removeEventListener("submit", fn, true); cleanup(); };
  }, [onSend]);
  return (
    <div ref={ref}>
      <div className="ma-smoke-type ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 290<span className="st-long"> — Smoke type</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-st-readout>0 wisps · still air</span></div>
        <div className="st-card">
          <div className="st-head">
            <p className="st-eyebrow">Birthday card · for Noor · 05.01</p>
            <h3 className="st-title">Make a <em>wish.</em></h3>
            <p className="st-sub">Type it and the smoke writes it for you. Send it and it goes back up where wishes go.</p>
          </div>
          <form className="st-form" data-st-form>
            <div className="st-field" data-st-field>
              <canvas className="st-canvas" data-st-canvas aria-hidden="true" />
              <label className="st-sr" data-st-label>Your wish</label>
              <input className="st-input" data-st-input type="text" maxLength={26} autoComplete="off" spellCheck={false} placeholder={placeholder} />
              <span className="st-ember" aria-hidden="true" />
            </div>
            <div className="st-row">
              <span className="st-cap"><b>Smoke</b> · <i>the letters arrive the long way round</i></span>
              <button type="submit" className="st-send" data-st-send>Send it up</button>
            </div>
          </form>
          <ol className="st-sent" data-st-sent aria-label="Wishes sent" />
          <p className="st-sr" aria-live="polite" data-st-live />
        </div>
      </div>
    </div>
  );
}
export default SmokeType;
