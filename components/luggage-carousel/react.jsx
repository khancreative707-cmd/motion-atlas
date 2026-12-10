// <LuggageCarousel every={2600} onClaim={({ name }) => download(name)} />
// Same markup + class names as demo.html so style.css works unchanged. Chute, toppling, belt friction and the list
// are the vanilla mount() from script.js (copy it next to this file as ./luggage-carousel.js). Push your own ready
// items with host.__lc.add({ name, size }) and set every={0} to turn off the simulation.
import { useEffect, useRef } from "react";
import mountCarousel from "./luggage-carousel.js";

export function LuggageCarousel({ every = 2600, onClaim }) {
  const ref = useRef(null);
  const cb = useRef(onClaim);
  cb.current = onClaim;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountCarousel(el);
    const host = el.querySelector(".ma-luggage-carousel");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("lc:claim", h);
    return () => { host.removeEventListener("lc:claim", h); cleanup(); };
  }, [every]);
  return (
    <div ref={ref}>
      <div className="ma-luggage-carousel ma-scene" data-lc data-every={every}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 530<span className="lc-long"> — Luggage carousel</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-lc-readout>belt 3 · stopped</span></div>
        <div className="lc-card">
          <div className="lc-head">
            <div><p className="lc-eyebrow">Exports · ready for pickup</p><h3 className="lc-title">Your files are on <em>belt 3.</em></h3></div>
            <button type="button" className="lc-btn" data-lc-belt aria-pressed="true">Stop belt</button>
          </div>
          <div className="lc-hall"><svg className="lc-svg" viewBox="0 0 600 352" data-lc-svg aria-hidden="true"><g data-lc-art /></svg></div>
          <ul className="lc-list" data-lc-list aria-label="Ready for pickup" />
          <div className="lc-caption"><span className="lc-cap"><b>Carousel</b> · <i>yours is always the last one out</i></span><span className="ma-label" data-lc-meta>0 on belt · 0 claimed</span></div>
          <p className="lc-sr" aria-live="polite" data-lc-live />
        </div>
      </div>
    </div>
  );
}
