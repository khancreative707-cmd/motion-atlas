// <PendantLampSwitch onChange={({ on, theme }) => setTheme(theme)} />
// Same markup + class names as demo.html so style.css works unchanged. The rope physics is the vanilla mount() from
// script.js (copy it next to this file as ./pendant-lamp-switch.js, with ../../js/core.js as ./core.js); it draws the
// lamp SVG, writes --pl-t on the host and fires `pl:change` on every click of the switch.
import { useEffect, useRef } from "react";
import mountLamp from "./pendant-lamp-switch.js";

export function PendantLampSwitch({ onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountLamp(el);
    const host = el.querySelector(".ma-pendant-lamp-switch");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("pl:change", fn);
    return () => { host.removeEventListener("pl:change", fn); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-pendant-lamp-switch ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 611<span className="pl-long"> — Pendant lamp switch</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-pl-meta>lamp off · dark</span></div>
        <div className="pl-card">
          <div className="pl-room" data-pl-room>
            <svg viewBox="0 0 600 420" aria-hidden="true" data-pl-svg />
            <div className="pl-note">
              <p className="pl-date">Thu · 10.12.26 · 23:40</p>
              <h3 className="pl-title">Pull the chain. <em>Let there be theme.</em></h3>
              <p className="pl-body">Night owls keep it dark; the rest of us tug once and get on with the reading.</p>
            </div>
          </div>
          <div className="pl-bar">
            <button type="button" className="pl-switch" role="switch" aria-checked="false" data-pl-switch><span className="pl-led" /><span data-pl-switch-t>Lamp off · dark</span></button>
            <span className="pl-cap"><b>Pull-chain lamp</b> · <i>a dark mode that swings</i></span>
            <span className="ma-label pl-keys">pull the bead · shove the shade</span>
          </div>
          <p className="pl-sr" aria-live="polite" data-pl-live />
        </div>
      </div>
    </div>
  );
}
