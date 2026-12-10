// <TrafficLightCheckout checkMs={900} onChange={({ step, state }) => {}} onComplete={() => {}} />
// Same markup + class names as demo.html so style.css works unchanged. Filament lamps, coupled pendulum heads and
// the step logic are the vanilla mount() from script.js (copy it next to this file as ./traffic-light-steps.js).
// For your own validation call host.__tl.set(step, "red" | "amber" | "green").
import { useEffect, useRef } from "react";
import mountTrafficLight from "./traffic-light-steps.js";

export function TrafficLightCheckout({ checkMs = 900, onChange, onComplete }) {
  const ref = useRef(null);
  const cbs = useRef({ onChange, onComplete });
  cbs.current = { onChange, onComplete };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountTrafficLight(el);
    const host = el.querySelector(".ma-traffic-light-steps");
    const a = (e) => cbs.current.onChange?.(e.detail), b = () => cbs.current.onComplete?.();
    host.addEventListener("tl:change", a); host.addEventListener("tl:complete", b);
    return () => { host.removeEventListener("tl:change", a); host.removeEventListener("tl:complete", b); cleanup(); };
  }, [checkMs]);
  return (
    <div ref={ref}>
      <div className="ma-traffic-light-steps ma-scene" data-tl data-check-ms={checkMs}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 526<span className="tl-long"> — Traffic light checkout</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-tl-readout>1 red · 2 red · 3 red</span></div>
        <div className="tl-card">
          <div className="tl-head"><p className="tl-eyebrow">Checkout · atlas supply · 1 item</p><h3 className="tl-title">Wait for <em>the green.</em></h3></div>
          <div className="tl-span"><svg className="tl-svg" viewBox="0 0 900 266" data-tl-svg aria-hidden="true"><g data-tl-art /></svg></div>
          <div className="tl-steps">
            <section className="tl-step" role="group" data-step="0" aria-label="Step 1, bag">
              <p className="tl-k"><span>01</span> bag</p>
              <div className="tl-item"><i className="tl-thumb" data-img="sculpture" /><div><b>Field notebook</b><span>dot grid · A5</span></div></div>
              <div className="tl-qty"><button type="button" className="tl-mini" data-tl-dec aria-label="One fewer">−</button><output data-tl-qty>2</output><button type="button" className="tl-mini" data-tl-inc aria-label="One more">+</button><span className="tl-price" data-tl-price>₹1,240</span></div>
              <button type="button" className="tl-btn" data-tl-confirm>Looks right</button>
              <p className="tl-note" data-tl-note="0">confirm the bag to start</p>
            </section>
            <section className="tl-step" role="group" data-step="1" aria-label="Step 2, address">
              <p className="tl-k"><span>02</span> deliver to</p>
              <label className="tl-field"><span>Pincode</span><input data-tl-pin type="text" inputMode="numeric" maxLength={6} placeholder="572104" autoComplete="postal-code" /></label>
              <p className="tl-note" data-tl-note="1">waiting for the bag</p>
            </section>
            <section className="tl-step" role="group" data-step="2" aria-label="Step 3, pay">
              <p className="tl-k"><span>03</span> pay</p>
              <p className="tl-total"><span>total</span><b data-tl-total>₹1,240</b></p>
              <button type="button" className="tl-btn tl-pay" data-tl-pay>Pay with UPI</button>
              <p className="tl-note" data-tl-note="2">waiting for an address</p>
            </section>
          </div>
          <div className="tl-caption"><span className="tl-cap"><b>Signals</b> · <i>amber means we're looking, not that you're wrong</i></span><span className="ma-label" data-tl-meta>0 / 3 green</span></div>
          <p className="tl-sr" aria-live="polite" data-tl-live />
        </div>
      </div>
    </div>
  );
}
