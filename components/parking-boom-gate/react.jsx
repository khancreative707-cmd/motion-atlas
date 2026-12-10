// <BoomGateRateLimit capacity={4} rate={0.5} queue={3} onPass={({ id }) => {}} onReject={({ id }) => {}} />
// Same markup + class names as demo.html so style.css works unchanged. The boom, token bucket and car queue are the
// vanilla mount() from script.js (copy it next to this file as ./parking-boom-gate.js). Call ref.current.request()
// through the exposed host API (`host.__bg.request()`) for every real request.
import { useEffect, useRef } from "react";
import mountBoomGate from "./parking-boom-gate.js";

export function BoomGateRateLimit({ capacity = 4, rate = 0.5, queue = 3, onPass, onReject }) {
  const ref = useRef(null);
  const cbs = useRef({ onPass, onReject });
  cbs.current = { onPass, onReject };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountBoomGate(el);
    const host = el.querySelector(".ma-parking-boom-gate");
    const p = (e) => cbs.current.onPass?.(e.detail), r = (e) => cbs.current.onReject?.(e.detail);
    host.addEventListener("bg:pass", p); host.addEventListener("bg:reject", r);
    return () => { host.removeEventListener("bg:pass", p); host.removeEventListener("bg:reject", r); cleanup(); };
  }, [capacity, rate, queue]);
  return (
    <div ref={ref}>
      <div className="ma-parking-boom-gate ma-scene" data-bg data-capacity={capacity} data-rate={rate} data-queue={queue}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 525<span className="bg-long"> — Boom gate rate limit</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-bg-readout>gate · closed</span></div>
        <div className="bg-card">
          <div className="bg-head">
            <div><p className="bg-eyebrow">api.atlas · free plan</p><h3 className="bg-title">One at a time, <em>please.</em></h3></div>
            <div className="bg-stats">
              <p><span className="ma-label">tokens</span><b data-bg-tokens>{capacity} / {capacity}</b></p>
              <p><span className="ma-label">passed</span><b data-bg-passed>0</b></p>
              <p><span className="ma-label">429s</span><b data-bg-rejected>0</b></p>
            </div>
          </div>
          <div className="bg-scenewrap"><svg className="bg-svg" viewBox="0 -70 900 384" data-bg-svg aria-hidden="true"><g data-bg-art /></svg></div>
          <div className="bg-controls">
            <button type="button" className="bg-btn bg-primary" data-bg-send>Send request</button>
            <button type="button" className="bg-btn" data-bg-burst>Burst ×10</button>
            <button type="button" className="bg-btn" data-bg-upgrade aria-pressed="false">Upgrade · 4× rate</button>
          </div>
          <div className="bg-caption"><span className="bg-cap"><b>Rate limit</b> · <i>the barrier is polite, the counterweight is not</i></span><span className="ma-label" data-bg-meta>{rate} tokens/s · queue {queue}</span></div>
          <p className="bg-sr" aria-live="polite" data-bg-live />
        </div>
      </div>
    </div>
  );
}
