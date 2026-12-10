// <WaxSeal monogram="M" onSealed={() => sendTransfer()} onCancel={() => {}} />
// Same markup + class names as demo.html so style.css works unchanged. The pour/stamp physics are the vanilla
// mount() from script.js (copy it next to this file as ./wax-seal.js); it fires `ws:sealed` and `ws:cancel` on the host.
import { useEffect, useRef } from "react";
import mountWaxSeal from "./wax-seal.js";

export function WaxSeal({ monogram = "M", title = "₹48,200", to = "to Studio Marlow", body = "Once sealed, this goes out tonight and cannot be recalled.", onSealed, onCancel }) {
  const ref = useRef(null);
  const cbs = useRef({ onSealed, onCancel });
  cbs.current = { onSealed, onCancel };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountWaxSeal(el);
    const host = el.querySelector(".ma-wax-seal");
    const a = () => cbs.current.onSealed?.(), b = () => cbs.current.onCancel?.();
    host.addEventListener("ws:sealed", a); host.addEventListener("ws:cancel", b);
    return () => { host.removeEventListener("ws:sealed", a); host.removeEventListener("ws:cancel", b); cleanup(); };
  }, [monogram]);
  return (
    <div ref={ref}>
      <div className="ma-wax-seal ma-scene" data-monogram={monogram}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 30<span className="ws-long"> — Wax seal confirm</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ws-readout>unsealed</span></div>
        <div className="ws-card">
          <article className="ws-letter">
            <p className="ws-eyebrow">Transfer · pending</p>
            <p className="ws-big">{title} <em>{to}</em></p>
            <p className="ws-body">{body}</p>
            <div className="ws-rule" aria-hidden="true" />
            <div className="ws-stage">
              <canvas className="ws-canvas" aria-hidden="true" />
              <button type="button" className="ws-hit" data-ws-hit aria-label="Hold to seal and send" aria-describedby="ws-hint" />
            </div>
          </article>
          <div className="ws-caption">
            <span className="ws-cap"><b>Seal</b> · <i>nobody un-melts wax</i></span>
            <span className="ma-label ws-keys" id="ws-hint" data-ws-hint>hold · space · enter</span>
            <button type="button" className="ws-btn" data-ws-break hidden>Break seal</button>
          </div>
          <p className="ws-sr" aria-live="polite" data-ws-live />
        </div>
      </div>
    </div>
  );
}
