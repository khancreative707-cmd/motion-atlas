// <HammockCart products={[{ name: "Clay mug", price: 22, kg: 0.45, r: 21 }]} />
// Same markup + class names as demo.html so style.css works unchanged. The hammock + item physics is the vanilla
// mount() from script.js (copy it next to this file as ./hammock-cart.js); it returns its cleanup.
import { useEffect, useRef } from "react";
import mountHammock from "./hammock-cart.js";

export function HammockCart({ products = [] }) {
  const ref = useRef(null);
  useEffect(() => mountHammock(ref.current), [products.length]);
  return (
    <div ref={ref}>
      <div className="ma-hammock-cart ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 567<span className="hc-long"> — Hammock cart</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-hc-readout>empty · 0.0 kg</span></div>
        <div className="hc-card">
          <div className="hc-head">
            <div>
              <p className="hc-eyebrow">Shop · the slow weekend</p>
              <h3 className="hc-title">Your cart, <em>taking the weight.</em></h3>
            </div>
            <button type="button" className="hc-checkout" data-hc-checkout disabled>Checkout · <span data-hc-total>€0</span></button>
          </div>
          <div className="hc-shelf" data-hc-shelf role="group" aria-label="Add to cart">
            {products.map((p) => (
              <button key={p.name} type="button" data-hc-add data-name={p.name} data-price={p.price} data-kg={p.kg} data-r={p.r || 24}>+ {p.name} <i>€{p.price}</i></button>
            ))}
          </div>
          <div className="hc-stage" data-hc-stage>
            <canvas className="hc-canvas" data-hc-canvas aria-hidden="true" />
            <p className="hc-sag" aria-hidden="true">sag <b data-hc-sag>0.0</b> cm</p>
          </div>
          <ul className="hc-items" data-hc-items aria-label="In your cart" />
          <div className="hc-caption">
            <span className="hc-cap"><b>Hammock</b> · <i>the cart that admits it's heavy</i></span>
            <span className="ma-label hc-keys">drag items out · swing it</span>
          </div>
          <p className="hc-sr" aria-live="polite" data-hc-live />
        </div>
      </div>
    </div>
  );
}
