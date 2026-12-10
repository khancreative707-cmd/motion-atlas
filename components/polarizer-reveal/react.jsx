// <PolarizerReveal secret="K7Q4-9XRM-2D" angle={45} onReveal={() => …} onHide={() => …} />
// Same markup and class names as demo.html (style.css works unchanged). The Malus/Jones optics, filter drag/turn,
// keys, offscreen pause and cleanup live in this folder's script.js — copy it beside this file and point its
// "../../js/core.js" import at your copy. The secret is only drawn on canvas, never rendered as DOM text.
import { useEffect, useRef } from "react";
import mount from "./script.js";

export default function PolarizerReveal({ secret, angle = 45, label = "Recovery code", onReveal, onHide }) {
  const ref = useRef(null);
  const cbs = useRef({ onReveal, onHide }); cbs.current = { onReveal, onHide };
  useEffect(() => {
    const cleanup = mount(ref.current);
    const host = ref.current.querySelector(".ma-polarizer-reveal");
    const r = () => cbs.current.onReveal && cbs.current.onReveal(), h = () => cbs.current.onHide && cbs.current.onHide();
    host.addEventListener("pr:reveal", r); host.addEventListener("pr:hide", h);
    return () => { host.removeEventListener("pr:reveal", r); host.removeEventListener("pr:hide", h); cleanup(); };
  }, [secret, angle]);
  return (
    <div ref={ref}>
      <div className="ma-polarizer-reveal ma-scene" data-secret={secret} data-angle={angle}>
        <span data-pr-hint hidden />
        <div className="pr-wrap">
          <div className="pr-copy">
            <dl className="pr-read">
              <div><dt>Filter</dt><dd data-pr-ang>{angle}°</dd></div>
              <div><dt>Card</dt><dd data-pr-tb>50%</dd></div>
              <div><dt>Ink</dt><dd data-pr-ti>50%</dd></div>
            </dl>
            <div className="pr-meter" aria-hidden="true"><i data-pr-meter /><span>contrast</span></div>
            <button type="button" className="pr-copybtn" data-pr-copy disabled><span data-pr-copy-t>Copy code</span></button>
          </div>
          <div className="pr-stage">
            <div className="pr-card">
              <div className="pr-card-photo" aria-hidden="true" />
              <p className="pr-card-k">{label}</p>
              <div className="pr-secret" aria-hidden="true" />
              <canvas className="pr-mul" aria-hidden="true" />
              <canvas className="pr-glass" aria-hidden="true" />
              <div className="pr-filter" tabIndex={0} role="slider" aria-label="Polarizing filter angle" aria-valuemin={0} aria-valuemax={180} aria-valuenow={angle}>
                <span className="pr-tab" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
        <p className="pr-sr" aria-live="polite" data-pr-live />
      </div>
    </div>
  );
}
