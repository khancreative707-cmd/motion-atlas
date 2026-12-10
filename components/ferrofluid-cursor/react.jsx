// <FerrofluidCursor title="Bring it closer." onJoin={(joined) => api.waitlist(joined)} />
// Same markup + class names as demo.html so style.css works unchanged. The fluid simulation is the vanilla mount()
// from script.js (copy it next to this file as ./ferrofluid-cursor.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountFerrofluid from "./ferrofluid-cursor.js";

export function FerrofluidCursor({ eyebrow = "Waitlist · batch 07", sub = "Your pointer is a magnet. The fluid has opinions about it — and one of them is that you should join.", onJoin }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountFerrofluid(el);
    const btn = el.querySelector("[data-ff-cta]");
    const fn = () => onJoin?.(btn.getAttribute("aria-pressed") === "true");
    btn.addEventListener("click", fn);
    return () => { btn.removeEventListener("click", fn); cleanup(); };
  }, [onJoin]);
  return (
    <div ref={ref}>
      <div className="ma-ferrofluid-cursor ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 280<span className="ff-long"> — Ferrofluid cursor</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ff-readout>B 0.00 · 0 spikes</span></div>
        <div className="ff-card">
          <div className="ff-copy">
            <p className="ff-eyebrow">{eyebrow}</p>
            <h3 className="ff-title">Bring it <em>closer.</em></h3>
            <p className="ff-sub">{sub}</p>
            <p className="ff-state ma-label" data-ff-state>143 ahead of you</p>
          </div>
          <div className="ff-dish" data-ff-dish>
            <canvas className="ff-canvas" data-ff-canvas aria-hidden="true" />
            <button type="button" className="ff-cta" data-ff-cta aria-pressed="false">
              <span className="ff-cta-label" data-ff-label>Join</span>
            </button>
          </div>
          <div className="ff-caption">
            <span className="ff-cap"><b>Ferrofluid</b> · <i>attracted to you, specifically</i></span>
            <span className="ma-label ff-keys">hover · drag · tab ← → enter</span>
          </div>
          <p className="ff-sr" aria-live="polite" data-ff-live />
        </div>
      </div>
    </div>
  );
}
export default FerrofluidCursor;
