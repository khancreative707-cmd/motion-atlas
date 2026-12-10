// <RolodexContacts onPick={(c) => openThread(c.email)} />
// Same markup + class names as demo.html so style.css works unchanged. The wheel, its flywheel + per-card flop
// physics and the card DOM are the vanilla mount() from script.js (copy it next to this file as
// ./rolodex-contacts.js; edit its DATA array for your contacts). It owns its loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountRolodex from "./rolodex-contacts.js";

export function RolodexContacts({ title = "Flick to", aside = "find anyone.", onPick }) {
  const ref = useRef(null);
  const cb = useRef(onPick);
  cb.current = onPick;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountRolodex(el);
    const h = (e) => cb.current?.(e.detail);
    el.addEventListener("rx:pick", h);
    return () => { el.removeEventListener("rx:pick", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-rolodex-contacts ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 242<span className="rx-long"> — Rolodex contacts</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-rx-readout>01 / 20</span></div>
        <div className="rx-card">
          <div className="rx-side">
            <p className="rx-eyebrow">Contacts · 20 cards</p>
            <h3 className="rx-title">{title} <em>{aside}</em></h3>
            <div className="rx-now"><span className="ma-label">On top</span><b data-rx-name>—</b><span className="rx-role" data-rx-role /></div>
            <div className="rx-actions">
              <button type="button" className="rx-btn rx-btn-main" data-rx-pick>Message</button>
              <span className="ma-label rx-keys">drag · ↑ ↓ · type a letter</span>
            </div>
          </div>
          <div className="rx-stage" data-rx-stage>
            <div className="rx-viewport" role="listbox" tabIndex={0} aria-label="Contacts wheel. Drag or use arrow keys to flip cards; type a letter to jump." data-rx-list>
              <div className="rx-wheel" data-rx-wheel />
            </div>
            <div className="rx-base" aria-hidden="true">
              <span className="rx-knob rx-knob-l" /><span className="rx-rod" /><span className="rx-knob rx-knob-r" /><span className="rx-foot" />
            </div>
          </div>
          <div className="rx-caption">
            <span className="rx-cap"><b>Rolodex</b> · <i>contacts, with a satisfying flop</i></span>
            <span className="ma-label">20 cards · A–Z</span>
          </div>
          <p className="rx-sr" aria-live="polite" data-rx-live />
        </div>
      </div>
    </div>
  );
}
