// <GarageDoorRoller onChange={({ open, percent }) => open && track("revealed")}>…your reveal…</GarageDoorRoller>
// Same markup + class names as demo.html so style.css works unchanged. The door physics is the vanilla mount() from
// script.js (copy it next to this file as ./garage-door-roller.js, with ../../js/core.js as ./core.js); it builds the
// panels, drives the handle/remote and fires `gd:change` on the host.
import { useEffect, useRef } from "react";
import mountDoor from "./garage-door-roller.js";

export function GarageDoorRoller({ onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountDoor(el);
    const host = el.querySelector(".ma-garage-door-roller");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("gd:change", fn);
    return () => { host.removeEventListener("gd:change", fn); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-garage-door-roller ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 607<span className="gd-long"> — Garage door roller</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-gd-meta>shut · 0%</span></div>
        <div className="gd-card">
          <div className="gd-head">
            <div>
              <p className="gd-eyebrow">Unit 7 · drop 03 · 12.12.26</p>
              <h3 className="gd-title">Lift the door <em>to see what’s new.</em></h3>
            </div>
            <button type="button" className="gd-remote" data-gd-remote aria-label="Open the door"><span className="gd-led" /><span data-gd-remote-t>Open</span></button>
          </div>
          <div className="gd-bay">
            <div className="gd-header" aria-hidden="true"><span>unit 07</span><span className="gd-light" data-gd-light /></div>
            <div className="gd-opening" data-gd-opening>
              <div className="gd-behind" data-gd-behind inert="">
                <div className="gd-shot" data-gd-shot />
                <div className="gd-reveal">
                  <p className="ma-label">now in · limited run</p>
                  <h4 className="gd-drop">Chrome <em>collection</em></h4>
                  <p className="gd-copy">Twelve pieces in liquid steel. Doors open Saturday at ten; this one opened early for you.</p>
                  <button type="button" className="gd-cta">Join the queue</button>
                </div>
              </div>
              <div className="gd-door" data-gd-door aria-hidden="true" />
              <div className="gd-handle" data-gd-handle role="slider" tabIndex={0} aria-label="Garage door, percent open" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i /></div>
            </div>
            <div className="gd-floor" aria-hidden="true" />
          </div>
          <div className="gd-caption">
            <span className="gd-cap"><b>Sectional door</b> · <i>suspense, panel by panel</i></span>
            <span className="ma-label gd-keys">drag the handle · press the remote</span>
          </div>
          <p className="gd-sr" aria-live="polite" data-gd-live />
        </div>
      </div>
    </div>
  );
}
