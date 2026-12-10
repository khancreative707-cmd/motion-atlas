// <AwningCrank onChange={({ extension }) => extension === 1 && track("terrace opened")} />
// Same markup + class names as demo.html so style.css works unchanged. The crank/worm-gear physics is the vanilla
// mount() from script.js (copy it next to this file as ./awning-crank.js, with ../../js/core.js as ./core.js); put
// your own content inside .aw-under. It fires `aw:change` on the host when the crank stops.
import { useEffect, useRef } from "react";
import mountAwning from "./awning-crank.js";

export function AwningCrank({ onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountAwning(el);
    const host = el.querySelector(".ma-awning-crank");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("aw:change", fn);
    return () => { host.removeEventListener("aw:change", fn); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-awning-crank ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 609<span className="aw-long"> — Awning crank</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-aw-meta>rolled · 0%</span></div>
        <div className="aw-card">
          <div className="aw-head">
            <div>
              <p className="aw-eyebrow">Café Chaatos · the terrace</p>
              <h3 className="aw-title">Wind out the awning <em>for the details.</em></h3>
            </div>
            <button type="button" className="aw-toggle" data-aw-toggle>Open terrace</button>
          </div>
          <div className="aw-front">
            <div className="aw-wall" aria-hidden="true"><span>chaatos</span><span className="aw-dot"></span><span>est. 2024</span></div>
            <div className="aw-scene">
              <div className="aw-cassette" aria-hidden="true" />
              <div className="aw-3d" aria-hidden="true">
                <div className="aw-fabric" data-aw-fabric><div className="aw-valance" data-aw-valance /></div>
              </div>
              <div className="aw-shop" data-aw-shop aria-hidden="true" />
              <div className="aw-shade" data-aw-shade aria-hidden="true" />
              <div className="aw-under" data-aw-under role="region" aria-label="Terrace details" aria-hidden="true">
                <p className="ma-label">under the awning · 24 seats</p>
                <ul className="aw-rows">
                  <li><span>Terrace hours</span><b>08:00 – 23:00</b></li>
                  <li><span>Today</span><b>masala chai · pav bhaji</b></li>
                  <li><span>Heaters</span><b>after 19:00</b></li>
                  <li><span>Dogs</span><b>welcome, obviously</b></li>
                </ul>
              </div>
            </div>
            <div className="aw-crank" data-aw-crank role="slider" tabIndex={0} aria-label="Awning crank, percent extended" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
              <svg viewBox="-60 -60 120 120" aria-hidden="true">
                <circle className="aw-gearbox" r="22" /><circle className="aw-ring" r="46" />
                <g data-aw-arm><rect className="aw-arm" x="-4" y="-46" width="8" height="46" rx="4" /><circle className="aw-hub" r="9" /><circle className="aw-grip" cy="-46" r="9" /></g>
              </svg>
              <span className="ma-label aw-turns" data-aw-turns>0.0 / 4 turns</span>
            </div>
          </div>
          <div className="aw-caption">
            <span className="aw-cap"><b>Awning crank</b> · <i>shade, earned by hand</i></span>
            <span className="ma-label aw-keys">turn the crank · ← →</span>
          </div>
          <p className="aw-sr" aria-live="polite" data-aw-live />
        </div>
      </div>
    </div>
  );
}
