// <DimmerKnobTheme onChange={({ level, on, theme }) => setTheme(theme)} />
// Same markup + class names as demo.html so style.css works unchanged. The knob physics is the vanilla mount() from
// script.js (copy it next to this file as ./dimmer-knob-theme.js, with ../../js/core.js as ./core.js). It writes the
// continuous brightness to --dk-t on the host and fires `dk:change` when the knob settles.
import { useEffect, useRef } from "react";
import mountDimmer from "./dimmer-knob-theme.js";

export function DimmerKnobTheme({ onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountDimmer(el);
    const host = el.querySelector(".ma-dimmer-knob-theme");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("dk:change", fn);
    return () => { host.removeEventListener("dk:change", fn); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-dimmer-knob-theme ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 605<span className="dk-long"> — Dimmer knob theme</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-dk-meta>level 03 · dusk</span></div>
        <div className="dk-card">
          <div className="dk-wall">
            <p className="dk-eyebrow">Appearance · dial it in</p>
            <div className="dk-plate">
              <svg className="dk-scale" viewBox="-100 -100 200 200" aria-hidden="true" data-dk-scale />
              <div className="dk-knob" data-dk-knob role="slider" tabIndex={0} aria-label="Brightness" aria-valuemin="0" aria-valuemax="10" aria-valuenow="3">
                <div className="dk-crown"><i className="dk-mark" /></div>
              </div>
              <span className="dk-screw a" aria-hidden="true" /><span className="dk-screw b" aria-hidden="true" />
            </div>
            <div className="dk-readout"><span className="dk-big" data-dk-level>03</span><span className="dk-name" data-dk-name>dusk</span></div>
          </div>
          <div className="dk-preview" data-dk-preview aria-hidden="true">
            <div className="dk-glow" />
            <div className="dk-app">
              <div className="dk-bar"><span className="dk-dot" /><span className="dk-bar-t">journal.app</span><span className="dk-pill">synced</span></div>
              <p className="dk-date">Thu · 10.12.26</p>
              <h3 className="dk-title">Evening notes, <em>written by lamplight.</em></h3>
              <p className="dk-body">The light is the setting. Turn it down for the late shift, up for the morning, and stop wherever your eyes are happiest.</p>
              <div className="dk-rows"><span>Contrast</span><b data-dk-contrast>—</b><span>Lamp</span><b data-dk-lamp>—</b></div>
            </div>
          </div>
          <div className="dk-caption">
            <span className="dk-cap"><b>Dimmer theme</b> · <i>somewhere between dark mode and a bad decision</i></span>
            <span className="ma-label dk-keys">turn the knob · push to switch</span>
          </div>
          <p className="dk-sr" aria-live="polite" data-dk-live />
        </div>
      </div>
    </div>
  );
}
