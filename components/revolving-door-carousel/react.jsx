// <RevolvingDoorCarousel onChange={({ index, id, title }) => setArea(id)} />
// Same markup + class names as demo.html so style.css works unchanged. The door physics is the vanilla mount() from
// script.js (copy it next to this file as ./revolving-door-carousel.js, with ../../js/core.js as ./core.js); it draws
// the plan and fires `rd:change` (parked) and `rd:enter` (Step inside) on the host.
import { useEffect, useRef } from "react";
import mountDoor from "./revolving-door-carousel.js";

export function RevolvingDoorCarousel({ onChange, onEnter }) {
  const ref = useRef(null);
  const cbs = useRef({ onChange, onEnter });
  cbs.current = { onChange, onEnter };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountDoor(el);
    const host = el.querySelector(".ma-revolving-door-carousel");
    const ch = (e) => cbs.current.onChange?.(e.detail), en = (e) => cbs.current.onEnter?.(e.detail);
    host.addEventListener("rd:change", ch); host.addEventListener("rd:enter", en);
    return () => { host.removeEventListener("rd:change", ch); host.removeEventListener("rd:enter", en); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-revolving-door-carousel ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 601<span className="rd-long"> — Revolving door</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-rd-meta>0.0 rpm</span></div>
        <div className="rd-card">
          <div className="rd-plan" data-rd-plan role="group" aria-roledescription="carousel" aria-label="Four ways in. Drag a wing or use the arrow keys" tabIndex={0}>
            <svg viewBox="-200 -200 400 400" aria-hidden="true" data-rd-svg />
          </div>
          <div className="rd-info">
            <p className="rd-eyebrow">Hotel lobby · four ways in</p>
            <p className="rd-count ma-index" data-rd-count>01 / 04</p>
            <div className="rd-copy" data-rd-copy>
              <h3 className="rd-title" data-rd-title />
              <p className="rd-line" data-rd-line />
              <p className="rd-meta ma-label" data-rd-roommeta />
            </div>
            <div className="rd-actions">
              <button type="button" className="rd-round" data-rd-prev aria-label="Previous compartment">{"\u2190"}</button>
              <button type="button" className="rd-round" data-rd-next aria-label="Next compartment">{"\u2192"}</button>
              <button type="button" className="rd-go" data-rd-go>Step inside</button>
            </div>
          </div>
          <div className="rd-caption">
            <span className="rd-cap"><b>Revolving door</b> · <i>always open, never letting the cold in</i></span>
            <span className="ma-label rd-keys">push a wing · ← →</span>
          </div>
          <p className="rd-sr" aria-live="polite" data-rd-live />
        </div>
      </div>
    </div>
  );
}
