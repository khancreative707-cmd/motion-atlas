// <ClawMachinePicker onPick={({ id, label, how }) => applyTemplate(id)} ref={claw} />   then  claw.current.move(200); claw.current.drop()
// Same markup + class names as demo.html so style.css works unchanged. Gantry, cable pendulum, grip/slip and the card bodies are
// the vanilla mount() from script.js (copy it next to this file as ./claw-machine-picker.js and edit PRIZES there).
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import mountClaw from "./claw-machine-picker.js";

export const ClawMachinePicker = forwardRef(function ClawMachinePicker({ onPick }, apiRef) {
  const ref = useRef(null);
  const cb = useRef(onPick);
  cb.current = onPick;
  const api = () => ref.current?.querySelector(".ma-claw-machine-picker")?.__cm;
  useImperativeHandle(apiRef, () => ({ move: (x) => api()?.move(x), drop: () => api()?.drop() }), []);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountClaw(el);
    const host = el.querySelector(".ma-claw-machine-picker");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("cm:pick", h);
    return () => { host.removeEventListener("cm:pick", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-claw-machine-picker ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 648<span className="cm-long"> — Claw machine picker</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-cm-meta>insert coin · free play</span></div>
        <div className="cm-card">
          <div className="cm-side">
            <p className="cm-eyebrow">New site · pick a starter</p>
            <h3 className="cm-title">Choose a template. <em>Or let the claw.</em></h3>
            <div className="cm-won" data-cm-won>
              <p className="ma-label cm-kicker" data-cm-kicker>nothing in the chute yet</p>
              <p className="cm-pick" data-cm-pick>—</p>
            </div>
            <ul className="cm-list" data-cm-list aria-label="Templates" />
            <div className="cm-actions">
              <button type="button" className="cm-btn cm-btn-main" data-cm-drop>Drop claw</button>
              <a className="cm-btn" href="#use" data-cm-use aria-disabled="true">Use template</a>
            </div>
            <div className="cm-caption">
              <span className="cm-cap"><b>Claw picker</b> · <i>grip not guaranteed</i></span>
              <span className="ma-label" data-cm-tries>0 tries</span>
            </div>
          </div>
          <div className="cm-cab">
            <canvas className="cm-canvas" data-cm-canvas tabIndex={0} role="group" aria-roledescription="claw machine" aria-label="Claw machine. Left and right arrows move the claw, Space drops it." />
            <div className="cm-pad" aria-hidden="true"><span className="ma-label">drag to steer · tap to drop</span></div>
          </div>
          <p className="cm-sr" aria-live="polite" data-cm-live />
        </div>
      </div>
    </div>
  );
});
