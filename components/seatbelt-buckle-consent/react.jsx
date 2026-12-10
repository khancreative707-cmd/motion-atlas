// <SeatbeltConsent on={false} onChange={({ on }) => setConsent(on)} />
// Same markup + class names as demo.html so style.css works unchanged. Retractor, slot, latch and ELR physics are the
// vanilla mount() from script.js (copy it next to this file as ./seatbelt-buckle-consent.js).
import { useEffect, useRef } from "react";
import mountSeatbelt from "./seatbelt-buckle-consent.js";

export function SeatbeltConsent({ on = false, onChange, label = "Share crash reports" }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountSeatbelt(el);
    const host = el.querySelector(".ma-seatbelt-buckle-consent");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("sc:change", h);
    return () => { host.removeEventListener("sc:change", h); cleanup(); };
  }, []);
  useEffect(() => { ref.current?.querySelector(".ma-seatbelt-buckle-consent")?.__sc?.set(on); }, [on]);
  return (
    <div ref={ref}>
      <div className="ma-seatbelt-buckle-consent ma-scene" data-sc data-on={String(on)}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 531<span className="sc-long"> — Seatbelt consent</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sc-readout>unbuckled · off</span></div>
        <div className="sc-card">
          <p className="sc-eyebrow">Privacy · diagnostics</p>
          <h3 className="sc-title">Buckle up to <em>share crash reports.</em></h3>
          <p className="sc-sub">Anonymous stack traces, no keystrokes, deleted after 30 days. Read the <a href="#" data-sc-policy>short version</a>.</p>
          <div className="sc-rig" data-sc-rig role="switch" tabIndex={0} aria-checked={on} aria-label={label}>
            <svg className="sc-svg" viewBox="0 0 640 200" data-sc-svg aria-hidden="true"><g data-sc-art /></svg>
          </div>
          <div className="sc-row">
            <p className="sc-state"><span className="sc-dot" aria-hidden="true" /><span data-sc-state>Not sharing</span></p>
            <button type="button" className="sc-release" data-sc-release hidden>Press to release</button>
            <span className="ma-label sc-hint">drag the plate · space</span>
          </div>
          <div className="sc-caption"><span className="sc-cap"><b>Consent</b> · <i>click means yes, the same way it does in a car</i></span><span className="ma-label" data-sc-meta>webbing 0 cm</span></div>
          <p className="sc-sr" aria-live="polite" data-sc-live />
        </div>
      </div>
    </div>
  );
}
