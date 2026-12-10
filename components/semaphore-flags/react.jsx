// <SemaphoreStatus status="degraded" onStatus={({ status }) => console.log(status)} />
// Same markup + class names as demo.html so style.css works unchanged. Arms, wires, levers and the interlock are
// the vanilla mount() from script.js (copy it next to this file as ./semaphore-flags.js); a prop change calls __sf.set.
import { useEffect, useRef } from "react";
import mountSemaphore from "./semaphore-flags.js";

export function SemaphoreStatus({ status = "degraded", onStatus }) {
  const ref = useRef(null);
  const cb = useRef(onStatus);
  cb.current = onStatus;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountSemaphore(el);
    const host = el.querySelector(".ma-semaphore-flags");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("sf:status", h);
    return () => { host.removeEventListener("sf:status", h); cleanup(); };
  }, []);
  useEffect(() => { ref.current?.querySelector(".ma-semaphore-flags")?.__sf?.set(status); }, [status]);
  return (
    <div ref={ref}>
      <div className="ma-semaphore-flags ma-scene" data-sf data-status={status}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 521<span className="sf-long"> — Semaphore status</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sf-readout>home · distant</span></div>
        <div className="sf-card">
          <div className="sf-signal"><svg className="sf-svg" viewBox="0 0 300 520" data-sf-svg><g data-sf-art /></svg></div>
          <div className="sf-side">
            <p className="sf-eyebrow">Status · atlas cloud · 10.12.26</p>
            <h3 className="sf-title" data-sf-title>Running, <em>carefully.</em></h3>
            <p className="sf-sub" data-sf-sub />
            <div className="sf-radios" role="radiogroup" aria-label="Service status" data-sf-radios>
              <button type="button" role="radio" className="sf-radio" data-v="operational"><span className="sf-k">all clear</span>Operational</button>
              <button type="button" role="radio" className="sf-radio" data-v="degraded"><span className="sf-k">caution</span>Degraded</button>
              <button type="button" role="radio" className="sf-radio" data-v="outage"><span className="sf-k">danger</span>Outage</button>
            </div>
            <ul className="sf-rows" data-sf-rows>
              <li><span>api</span><b data-row="0">clear</b></li>
              <li><span>checkout</span><b data-row="1">clear</b></li>
              <li><span>webhooks</span><b data-row="2">clear</b></li>
            </ul>
            <div className="sf-caption"><span className="sf-cap"><b>Semaphore</b> · <i>danger is just letting go</i></span><span className="ma-label">2 arms · 1 interlock</span></div>
          </div>
          <p className="sf-sr" aria-live="polite" data-sf-live />
        </div>
      </div>
    </div>
  );
}
