// <OilSlickHover onReserve={(reserved) => cart.toggle("drop-07", reserved)} />
// Same markup + class names as demo.html so style.css works unchanged. The film flow and interference colours are the
// vanilla mount() from script.js (copy it next to this file as ./oil-slick-hover.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountOilSlick from "./oil-slick-hover.js";

export function OilSlickHover({ onReserve }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountOilSlick(el);
    const buy = el.querySelector("[data-os-buy]");
    const fn = () => onReserve?.(buy.getAttribute("aria-pressed") === "true");
    buy.addEventListener("click", fn);
    return () => { buy.removeEventListener("click", fn); cleanup(); };
  }, [onReserve]);
  return (
    <div ref={ref}>
      <div className="ma-oil-slick-hover ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 291<span className="os-long"> — Oil-slick hover</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-os-readout>film · calm</span></div>
        <div className="os-wrap">
          <article className="os-card" data-os-card tabIndex={0}>
            <div className="os-slick" data-os-slick>
              <canvas className="os-canvas" data-os-canvas aria-hidden="true" />
              <span className="os-tag ma-label">Drop 07 · 1 of 40</span>
            </div>
            <div className="os-body">
              <p className="os-eyebrow">Garage editions · print</p>
              <h3 className="os-title" data-os-title>Rain on <em>the forecourt.</em></h3>
              <p className="os-desc" data-os-desc>Giclée print of a petrol rainbow, 50 × 70 cm. Hover to stir the film — no two looks are the same.</p>
              <div className="os-foot">
                <span className="os-price">€ 140</span>
                <button type="button" className="os-buy" data-os-buy aria-pressed="false">Reserve</button>
              </div>
            </div>
          </article>
          <div className="os-caption">
            <span className="os-cap"><b>Oil slick</b> · <i>a rainbow nobody asked for</i></span>
            <span className="ma-label os-keys">hover · drag · focus + ← → ↑ ↓</span>
          </div>
        </div>
        <p className="os-sr" aria-live="polite" data-os-live />
      </div>
    </div>
  );
}
export default OilSlickHover;
