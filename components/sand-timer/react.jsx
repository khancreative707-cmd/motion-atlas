// <SandTimer seconds={30} onDone={() => enableResend()} onResend={() => sendCode()} />
// Same markup + class names as demo.html so style.css works unchanged. The sand physics are the vanilla mount() from
// script.js (copy it next to this file as ./sand-timer.js); it fires `st:done`, `st:flip` and `st:resend` on the host.
import { useEffect, useRef } from "react";
import mountSandTimer from "./sand-timer.js";

export function SandTimer({ seconds = 30, phone = "••• 4821", onDone, onFlip, onResend }) {
  const ref = useRef(null);
  const cbs = useRef({ onDone, onFlip, onResend });
  cbs.current = { onDone, onFlip, onResend };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountSandTimer(el);
    const host = el.querySelector(".ma-sand-timer");
    const map = { "st:done": () => cbs.current.onDone?.(), "st:flip": () => cbs.current.onFlip?.(), "st:resend": () => cbs.current.onResend?.() };
    Object.entries(map).forEach(([k, f]) => host.addEventListener(k, f));
    return () => { Object.entries(map).forEach(([k, f]) => host.removeEventListener(k, f)); cleanup(); };
  }, [seconds]);
  return (
    <div ref={ref}>
      <div className="ma-sand-timer ma-scene" data-seconds={seconds}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 32<span className="st-long"> — Sand timer cooldown</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-st-readout>running</span></div>
        <div className="st-card">
          <div className="st-glasswrap">
            <canvas className="st-canvas" aria-hidden="true" />
            <button type="button" className="st-hit" data-st-flip aria-label="Turn the hourglass over" />
          </div>
          <div className="st-copy">
            <p className="st-eyebrow">Verification · code sent</p>
            <p className="st-time" data-st-time aria-label="Time left">0:30</p>
            <p className="st-body">We texted a six-digit code to <b>{phone}</b>. Another one can be sent once the glass runs out.</p>
            <div className="st-chips" role="group" aria-label="Glass size">
              {[10, 30, 90].map((s) => <button key={s} type="button" className="st-chip" data-st-secs={s} aria-pressed={s === seconds}>{s} s</button>)}
            </div>
            <button type="button" className="st-resend" data-st-resend disabled>Resend code</button>
          </div>
        </div>
        <div className="st-caption"><span className="st-cap"><b>Cooldown</b> · <i>patience, with a weight</i></span><span className="ma-label">tap glass to turn</span></div>
        <p className="st-sr" aria-live="polite" data-st-live />
      </div>
    </div>
  );
}
