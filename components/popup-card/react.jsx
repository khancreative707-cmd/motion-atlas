// <PopupCard onOpen={() => track("invite_opened")} />
// Same markup + class names as demo.html so style.css works unchanged. The faces, the box-fold linkage and the
// leaf dynamics are the vanilla mount() from script.js (copy it next to this file as ./popup-card.js; edit its
// BUILDINGS array and the printed copy for your own card). It owns its loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountPopupCard from "./popup-card.js";

export function PopupCard({ eyebrow = "Invite · housewarming", onOpen }) {
  const ref = useRef(null);
  const cb = useRef(onOpen);
  cb.current = onOpen;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountPopupCard(el);
    const h = () => cb.current?.();
    el.addEventListener("pc:open", h);
    return () => { el.removeEventListener("pc:open", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-popup-card ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 244<span className="pc-long"> — Pop-up card</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-pc-readout>closed · 0°</span></div>
        <div className="pc-card">
          <div className="pc-head">
            <div>
              <p className="pc-eyebrow">{eyebrow}</p>
              <h3 className="pc-title">Lift the cover, <em>the street stands up.</em></h3>
            </div>
            <button type="button" className="pc-btn" data-pc-toggle>Open card</button>
          </div>
          <div className="pc-stage" role="slider" tabIndex={0} aria-label="Open the pop-up invitation" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-valuetext="Closed" data-pc-stage>
            <div className="pc-model" data-pc-model />
          </div>
          <div className="pc-caption">
            <span className="pc-cap"><b>Pop-up</b> · <i>paper engineering, 1 fold, 0 glue</i></span>
            <span className="ma-label pc-keys">drag up · ↑ ↓ · enter</span>
          </div>
          <p className="pc-sr" aria-live="polite" data-pc-live />
        </div>
      </div>
    </div>
  );
}
