// <SoapBubbleModal title="Small things, made lighter." onDismiss={() => markSeen("2.4")} />
// Same markup + class names as demo.html so style.css works unchanged. The film, wobble and pop are the vanilla
// mount() from script.js (copy it next to this file as ./soap-bubble-modal.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountSoapBubble from "./soap-bubble-modal.js";

export function SoapBubbleModal({ items = [["⌘K", "palette finds settings"], ["⇧D", "duplicates a row"]], onDismiss }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountSoapBubble(el);
    const pop = el.querySelector("[data-sb-pop]");
    const fn = () => onDismiss?.();
    pop.addEventListener("click", fn);
    return () => { pop.removeEventListener("click", fn); cleanup(); };
  }, [onDismiss]);
  return (
    <div ref={ref}>
      <div className="ma-soap-bubble-modal ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 281<span className="sb-long"> — Soap-bubble modal</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sb-readout>film · resting</span></div>
        <div className="sb-page" data-sb-page>
          <div className="sb-photo"><img data-sb-img alt="" width="267" height="480" decoding="async" /></div>
          <div className="sb-page-copy">
            <p className="sb-eyebrow">Release 2.4 · 10.12.26</p>
            <h3 className="sb-title">Small things, <em>made lighter.</em></h3>
            <p className="sb-sub">Eleven fixes, two new shortcuts and one modal that knows it shouldn't stick around.</p>
            <div className="sb-row">
              <button type="button" className="sb-open" data-sb-open aria-haspopup="dialog">What's new <span aria-hidden="true">→</span></button>
              <span className="ma-label sb-hint">blow one · drag it · pop it</span>
            </div>
          </div>
        </div>
        <div className="sb-scrim" data-sb-scrim aria-hidden="true" />
        <canvas className="sb-canvas" data-sb-canvas aria-hidden="true" />
        <div className="sb-bubble" data-sb-bubble role="dialog" aria-modal="true" hidden>
          <div className="sb-content">
            <p className="sb-b-eyebrow">What's new · 2.4</p>
            <h4 className="sb-b-title" data-sb-title>Lighter than <em>it looks.</em></h4>
            <ul className="sb-list">{items.map(([k, t]) => <li key={k}><span>{k}</span> {t}</li>)}</ul>
            <div className="sb-actions">
              <button type="button" className="sb-pop" data-sb-pop>Got it</button>
              <button type="button" className="sb-later" data-sb-later>Later</button>
            </div>
          </div>
        </div>
        <p className="sb-sr" aria-live="polite" data-sb-live />
      </div>
    </div>
  );
}
export default SoapBubbleModal;
