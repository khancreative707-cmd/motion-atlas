// <BridgeReveal open={false} onOpen={() => {}} onClose={() => {}}>{/* your hidden content */}</BridgeReveal>
// Same markup + class names as demo.html so style.css works unchanged. The barrier/lock sequence and leaf dynamics
// are the vanilla mount() from script.js (copy it next to this file as ./lift-bridge-reveal.js).
import { useEffect, useRef } from "react";
import mountBridge from "./lift-bridge-reveal.js";

export function BridgeReveal({ open = false, onOpen, onClose, code = "ATLAS-TIDE-07" }) {
  const ref = useRef(null);
  const cbs = useRef({ onOpen, onClose });
  cbs.current = { onOpen, onClose };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountBridge(el);
    const host = el.querySelector(".ma-lift-bridge-reveal");
    const a = () => cbs.current.onOpen?.(), b = () => cbs.current.onClose?.();
    host.addEventListener("lb:open", a); host.addEventListener("lb:close", b);
    return () => { host.removeEventListener("lb:open", a); host.removeEventListener("lb:close", b); cleanup(); };
  }, []);
  useEffect(() => { const api = ref.current?.querySelector(".ma-lift-bridge-reveal")?.__lb; if (api) open ? api.open() : api.close(); }, [open]);
  return (
    <div ref={ref}>
      <div className="ma-lift-bridge-reveal ma-scene" data-lb data-open={String(open)}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 527<span className="lb-long"> — Bascule bridge reveal</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-lb-readout>bridge · down · locked</span></div>
        <div className="lb-card">
          <div className="lb-head">
            <div><p className="lb-eyebrow">Members' drop · 14.03.27</p><h3 className="lb-title">Raise the bridge, <em>see the river.</em></h3></div>
            <p className="lb-angle"><b data-lb-angle>0°</b><span className="ma-label">leaf angle</span></p>
          </div>
          <div className="lb-view" data-lb-view role="slider" tabIndex={0} aria-label="Bridge leaves" aria-valuemin={0} aria-valuemax={80} aria-valuenow={0}>
            <div className="lb-river" data-lb-river inert="">
              <i className="lb-photo" data-img="ocean" />
              <div className="lb-reveal">
                <p className="lb-rk">drop 07 · 40 pieces</p>
                <p className="lb-rt">Tide <em>collection</em></p>
                <p className="lb-code"><span data-lb-code>{code}</span><button type="button" className="lb-copy" data-lb-copy>Copy code</button></p>
              </div>
              <span className="lb-boat" data-lb-boat aria-hidden="true" />
            </div>
            <div className="lb-bank lb-bl" aria-hidden="true" /><div className="lb-bank lb-br" aria-hidden="true" />
            <div className="lb-stage3d" aria-hidden="true">
              {[0, 1].map((i) => <div key={i} className={"lb-leaf " + (i ? "lb-lr" : "lb-ll")} data-lb-leaf={i}><span className="lb-lane" /><span className="lb-rail t" /><span className="lb-rail b" /><span className="lb-shade" /></div>)}
            </div>
            <span className="lb-lock" data-lb-lock aria-hidden="true" />
            <div className="lb-gate lb-gl" aria-hidden="true"><span className="lb-lamp" /><span className="lb-arm" data-lb-arm="0" /></div>
            <div className="lb-gate lb-gr" aria-hidden="true"><span className="lb-lamp" /><span className="lb-arm" data-lb-arm="1" /></div>
          </div>
          <div className="lb-controls">
            <button type="button" className="lb-btn lb-raise" data-lb-raise>Raise</button>
            <button type="button" className="lb-btn" data-lb-lower>Lower</button>
            <span className="lb-hint ma-label">hold to inch · drag a leaf</span>
          </div>
          <div className="lb-caption"><span className="lb-cap"><b>Reveal</b> · <i>two leaves, never quite in step</i></span><span className="ma-label" data-lb-meta>barriers up · lock in</span></div>
          <p className="lb-sr" aria-live="polite" data-lb-live />
        </div>
      </div>
    </div>
  );
}
