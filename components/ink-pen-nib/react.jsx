// <InkPenNib onSign={({ svg, typed, at }) => save(svg ?? typed, at)} />
// Same markup + class names as demo.html so style.css works unchanged. The nib / ink physics are the vanilla mount()
// from script.js (copy it next to this file as ./ink-pen-nib.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountInkPen from "./ink-pen-nib.js";

export function InkPenNib({ onSign }) {
  const ref = useRef(null);
  const cb = useRef(onSign); cb.current = onSign;
  useEffect(() => {
    const el = ref.current, cleanup = mountInkPen(el);
    const h = (e) => cb.current?.(e.detail);
    el.addEventListener("pn:sign", h);
    return () => { el.removeEventListener("pn:sign", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-ink-pen-nib ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 490<span className="pn-long"> — Ink pen nib</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-pn-readout>nib at rest</span></div>
      
        <div className="pn-card">
          <div className="pn-head">
            <div>
              <p className="pn-eyebrow">Lease · Flat 4B, 12 Atlas Row · page 6 of 6</p>
              <h3 className="pn-title">Sign it <em>like you mean it.</em></h3>
            </div>
            <dl className="pn-meta">
              <div><dt>Tenant</dt><dd>R. Mehta</dd></div>
              <div><dt>Term</dt><dd>12 months</dd></div>
            </dl>
          </div>
          <div className="pn-sheet" data-pn-sheet>
            <canvas className="pn-canvas" data-pn-canvas role="img" aria-label="Signature pad: draw with a fountain pen. Press harder or write slower on downstrokes for thicker lines." />
            <div className="pn-line" aria-hidden="true"><span>×</span><i></i><b data-pn-date>signed · —</b></div>
            <div className="pn-stamp" data-pn-stamp aria-hidden="true">Signed <span data-pn-stamp-t></span></div>
          </div>
          <div className="pn-typed">
            <label className="ma-label" data-pn-label>Or type your name</label>
            <input className="pn-input" data-pn-input type="text" autoComplete="name" placeholder="Your full name" />
          </div>
          <div className="pn-caption">
            <span className="pn-cap"><b>Fountain pen</b> · <i>flex on the way down, hairline on the way up</i></span>
            <span className="pn-actions">
              <button type="button" className="pn-ghost" data-pn-clear>Blot &amp; clear</button>
              <button type="button" className="pn-btn" data-pn-sign>Sign lease</button>
            </span>
          </div>
          <p className="pn-sr" aria-live="polite" data-pn-live />
        </div>
      </div>
    </div>
  );
}
export default InkPenNib;
