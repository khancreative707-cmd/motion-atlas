// <AbacusCounter value={128} max={999} rate={24} unit="prints" onChange={(n) => setQty(n)} />
// Same markup + class names as demo.html so style.css works unchanged. Bead physics are the vanilla mount()
// from script.js (copy it next to this file as ./abacus-counter.js); it builds the rods and beads itself and
// fires `ac:change` with detail.value, which this wrapper forwards to onChange.
import { useEffect, useRef } from "react";
import mountAbacusCounter from "./abacus-counter.js";

const money = (n) => "$" + n.toLocaleString("en-US");

export function AbacusCounter({ value = 128, max = 999, rate = 24, unit = "prints", label = "Number of prints", onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountAbacusCounter(el);
    const frame = el.querySelector("[data-ac-frame]");
    const h = (e) => cb.current?.(e.detail.value);
    frame.addEventListener("ac:change", h);
    return () => { frame.removeEventListener("ac:change", h); cleanup(); };
  }, [value, max, rate, unit]);
  const one = unit.replace(/s$/, "");
  return (
    <div ref={ref}>
      <div className="ma-abacus-counter ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 20<span className="ac-long"> — Abacus counter</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ac-readout>3 rods · at rest</span></div>
        <div className="ac-card">
          <div className="ac-frame-wrap">
            <div className="ac-frame" data-ac-frame data-value={value} data-max={max} data-rate={rate} data-unit={unit}
              role="spinbutton" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}
              aria-valuetext={`${value} ${value === 1 ? one : unit}${rate ? `, ${money(value * rate)}` : ""}`}>
              <div className="ac-rods" aria-hidden="true" />
              <div className="ac-beam" aria-hidden="true" />
            </div>
            <div className="ac-places" aria-hidden="true"><span>H</span><span>T</span><span>O</span></div>
          </div>
          <div className="ac-side">
            <p className="ac-eyebrow">Order · archival gallery {unit}</p>
            <p className="ac-big"><span className="ac-num" data-ac-num>{value}</span> <em data-ac-unit>{value === 1 ? one : unit}</em></p>
            {rate ? <p className="ac-total"><span className="ac-total-n" data-ac-total>{money(value * rate)}</span> <span className="ma-label">at ${rate} a {one}</span></p> : null}
            <p className="ac-hint">Upper beads count five, lower beads count one. Push them <em>to the beam</em> to count.</p>
            <div className="ac-caption">
              <span className="ac-cap"><b>Quantity</b> · <i>count it out, like your nani did</i></span>
              <span className="ma-label ac-keys">tap · drag · ↑ ↓</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
