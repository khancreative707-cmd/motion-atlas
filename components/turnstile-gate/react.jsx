// <TurnstileGate onEvent={(type, detail) => type === "tg:pass" && setStep(detail.step)} />
// Same markup + class names as demo.html so style.css works unchanged. The indexing cam, ratchet, solenoid lock and
// step panel are the vanilla mount() from script.js — copy it next to this file as ./turnstile-gate.js (edit TASKS).
// onEvent receives "tg:unlock" and "tg:pass" (detail.step); the effect returns mount()'s cleanup.
import { useEffect, useRef } from "react";
import mount from "./turnstile-gate.js";

export function TurnstileGate({ onEvent }) {
  const ref = useRef(null);
  const cb = useRef(onEvent);
  cb.current = onEvent;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mount(el);
    const host = el.firstElementChild;
    const h = (e) => cb.current?.(e.type, e.detail);
    const types = ["tg:unlock", "tg:pass"];
    types.forEach((t) => host.addEventListener(t, h));
    return () => { types.forEach((t) => host.removeEventListener(t, h)); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-turnstile-gate ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 331<span className="tg-long"> — Turnstile gate</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-tg-meta>counter 000 · locked</span></div>
      
        <div className="tg-card">
          <div className="tg-head">
            <p className="tg-eyebrow">New workspace · setup</p>
            <h3 className="tg-title">One person, <em>one step, one click.</em></h3>
          </div>
      
          <ol className="tg-steps" data-tg-steps>
            <li><span className="tg-n">01</span><div><b>Name the workspace</b><small>so invites know where they're going</small></div></li>
            <li><span className="tg-n">02</span><div><b>Invite one teammate</b><small>work is better witnessed</small></div></li>
            <li><span className="tg-n">03</span><div><b>Pick a home view</b><small>board, list or calendar</small></div></li>
            <li><span className="tg-n">04</span><div><b>You're through</b><small>the gate stays open behind you</small></div></li>
          </ol>
      
          <div className="tg-task" data-tg-task>
            <p className="tg-task-q" data-tg-q>Name the workspace</p>
            <div className="tg-task-row">
              <span className="tg-task-v" data-tg-v>studio-khan</span>
              <button type="button" className="tg-done" data-tg-done>Done · unlock</button>
            </div>
          </div>
      
          <div className="tg-stage">
            <svg className="tg-svg" viewBox="0 0 420 330" aria-hidden="true">
              <rect className="tg-plate" x="4" y="4" width="412" height="322" rx="24" />
              <g data-tg-layer />
            </svg>
            <span className="tg-hit" data-tg-hit role="button" tabIndex={0} aria-label="Turnstile: push to pass to the next step" />
          </div>
      
          <div className="tg-caption">
            <span className="tg-cap"><b>Turnstile</b> · <i>no tailgating your own onboarding</i></span>
            <span className="ma-label tg-keys">push the arm · enter</span>
          </div>
          <p className="tg-sr" aria-live="polite" data-tg-live />
        </div>
      </div>
    </div>
  );
}
