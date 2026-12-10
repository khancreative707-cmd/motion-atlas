// <ButtonSew onConfirm={() => placeOrder()} />  — press and hold the cloth to sew the button on and confirm.
// Same markup + class names as demo.html so style.css works unchanged. Needle, thread and button are the vanilla
// mount() from script.js (copy it next to this file as ./button-sew.js); it returns its cleanup.
import { useEffect, useRef } from "react";
import mountSew from "./button-sew.js";

export function ButtonSew({ rows = [["Sleeves", "−1.5 cm"], ["Hem", "−3 cm"], ["Buttons", "horn, ×4"]], total = "€ 86.00", onConfirm }) {
  const ref = useRef(null);
  const cb = useRef(onConfirm);
  cb.current = onConfirm;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountSew(el);
    const h = () => cb.current?.();
    el.addEventListener("bs:confirm", h);
    return () => { el.removeEventListener("bs:confirm", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-button-sew ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 565<span className="bs-long"> — Button sew</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-bs-readout>loose · 0 / 6 stitches</span></div>
        <div className="bs-card">
          <div className="bs-grid">
            <div className="bs-copy">
              <p className="bs-eyebrow">Alterations · order 0412</p>
              <h3 className="bs-title">Overcoat, <em>made to fit.</em></h3>
              <ul className="bs-rows">
                {rows.map(([k, v]) => <li key={k}><span>{k}</span><i /><b>{v}</b></li>)}
                <li className="bs-total"><span>Total</span><i /><b>{total}</b></li>
              </ul>
              <p className="bs-done" data-bs-done aria-hidden="true">Sewn on. <em>Order confirmed.</em></p>
              <button type="button" className="bs-reset" data-bs-reset hidden>Unpick</button>
            </div>
            <div className="bs-cloth" data-bs-cloth>
              <canvas className="bs-canvas" data-bs-canvas aria-hidden="true" />
              <button type="button" className="bs-hold" data-bs-hold>
                <span className="bs-hold-label" data-bs-label>Hold to sew it on</span>
              </button>
              <span className="bs-help">Press and hold to confirm the order; let go early and the stitches pull out.</span>
            </div>
          </div>
          <div className="bs-caption">
            <span className="bs-cap"><b>Button</b> · <i>a confirm that takes six stitches</i></span>
            <span className="ma-label bs-keys">hold · space</span>
          </div>
          <p className="bs-sr" aria-live="polite" data-bs-live />
        </div>
      </div>
    </div>
  );
}
