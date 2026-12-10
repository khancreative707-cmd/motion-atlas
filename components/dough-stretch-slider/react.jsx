// <DoughStretchSlider />
// Same markup + class names as demo.html so style.css works unchanged. The dough physics are the vanilla mount() from
// script.js (copy it next to this file as ./dough-stretch-slider.js); read the value from the slider's aria-valuenow or
// the root's `doughSize.get()`.
import { useEffect, useRef } from "react";
import mountDough from "./dough-stretch-slider.js";

export function DoughStretchSlider({ onAdd }) {
  const ref = useRef(null);
  const cb = useRef(onAdd); cb.current = onAdd;
  useEffect(() => {
    const el = ref.current, cleanup = mountDough(el);
    const btn = el.querySelector("[data-ds-add]");
    const h = () => cb.current?.(el.querySelector(".ma-dough-stretch-slider").doughSize?.get());
    btn.addEventListener("click", h);
    return () => { btn.removeEventListener("click", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-dough-stretch-slider ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 481<span className="ds-long"> — Dough stretch slider</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ds-readout>strain 0.00</span></div>
        <div className="ds-card">
          <div className="ds-head">
            <div>
              <p className="ds-eyebrow">Order · Napoletana · 260 g ball · 48 h proof</p>
              <h3 className="ds-title">Stretch it <em>to size.</em></h3>
            </div>
            <dl className="ds-spec">
              <div><dt>Size</dt><dd><b data-ds-size>12″</b></dd></div>
              <div><dt>Crust</dt><dd data-ds-crust>3.2 mm</dd></div>
              <div><dt>Price</dt><dd data-ds-price>₹ 310</dd></div>
            </dl>
          </div>
          <div className="ds-board" data-ds-board>
            <canvas className="ds-canvas" data-ds-canvas aria-hidden="true" />
            <div className="ds-thumb" data-ds-thumb role="slider" tabIndex={0} aria-label="Pizza size" aria-valuemin={10} aria-valuemax={16} aria-valuenow={12} aria-valuetext="12 inch, 3.2 millimetre crust"><span className="ds-pill" data-ds-pill>12″</span></div>
          </div>
          <div className="ds-caption">
            <span className="ds-cap"><b>Dough</b> · <i>gluten has opinions about 17″</i></span>
            <span className="ds-actions">
              <span className="ma-label ds-keys">drag the dough · ← → · pull past 16″</span>
              <button type="button" className="ds-sound" role="switch" aria-checked="false" data-ds-sound><span className="ds-dot" aria-hidden="true" /><span data-ds-sound-label>Sound off</span></button>
              <button type="button" className="ds-btn" data-ds-add>Add to order</button>
            </span>
          </div>
          <p className="ds-sr" aria-live="polite" data-ds-live />
        </div>
      </div>
    </div>
  );
}
export default DoughStretchSlider;
