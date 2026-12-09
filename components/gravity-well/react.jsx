// React: <GravityWell items={[...]} /> — wraps the vanilla module (copy script.js as gravity-well.js and js/core.js as core.js, fix the import).
// items: [{ label, count, img?, hl? }] — an item with img renders as a photo tile, otherwise as a chip.
import { useEffect, useRef } from "react";
import mountGravityWell from "./gravity-well.js";

export function GravityWell({ items }) {
  const ref = useRef(null);
  useEffect(() => mountGravityWell(ref.current), [items.length]);
  return (
    <div ref={ref}>
      <div className="ma-gravity-well ma-scene">
        <header className="gw-head">
          <div>
            <p className="gw-eyebrow">Fig. 08 — Hold to orbit</p>
            <h3 className="gw-title">Press, hold, and let the <em>archive</em> drift.</h3>
          </div>
          <div className="gw-seg" role="group" aria-label="On release">
            <span className="gw-seg-label">on release</span>
            <button type="button" data-gw-mode="home" aria-pressed="true">Home</button>
            <button type="button" data-gw-mode="shuffle" aria-pressed="false">Shuffle</button>
          </div>
        </header>
        <div className="gw-field" tabIndex={0} aria-label="Tag field. Press and hold anywhere, or hold Space, to pull nearby tags into orbit; release to send them back.">
          <canvas className="gw-canvas" aria-hidden="true" />
          <ul className="gw-grid" role="list">
            {items.map((it) => (
              <li className="gw-slot" key={it.label}>
                {it.img ? (
                  <button type="button" className="gw-item gw-photo"><img src={it.img} alt="" width="84" height="84" draggable="false" /><span>{it.label}</span></button>
                ) : (
                  <button type="button" className={`gw-item gw-chip${it.hl ? " gw-chip-hl" : ""}`}>{it.label} <b>{it.count}</b></button>
                )}
              </li>
            ))}
          </ul>
          <div className="gw-well" aria-hidden="true">
            <span className="gw-ring r1" /><span className="gw-ring r2" /><span className="gw-ring r3" />
            <span className="gw-core" /><span className="gw-mass" data-gw-mass="">m 0.0</span>
          </div>
        </div>
        <div className="ma-scene-meta bl gw-cap" aria-hidden="true"><span><b>Gravity well</b> · <i>a shuffle button you can hold</i></span></div>
        <div className="ma-scene-meta br" aria-hidden="true"><span className="ma-label gw-readout"><span className="gw-dot" /><span data-gw-readout="">hold anywhere</span></span></div>
        <p className="gw-sr" aria-live="polite" data-gw-live="" />
      </div>
    </div>
  );
}
// Note: the vanilla module re-orders DOM nodes in Shuffle mode. In React, keep Shuffle off, or lift the new order into
// state from the module (read .gw-item order after release) and re-render, so React and the DOM agree.
