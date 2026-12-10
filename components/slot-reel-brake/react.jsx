// <SlotReelBrake onPick={({ name }) => setPlace(name)} onBook={({ name }) => book(name)} />
// Same markup + class names as demo.html so style.css works unchanged. The reel cylinder, spring lever, planned
// friction brake, detent bounce and seeded pick are the vanilla mount() from script.js — copy it next to this file
// as ./slot-reel-brake.js (edit SPOTS / the seed there). It fires `sr:pick` and `sr:book` and returns its cleanup.
import { useEffect, useRef } from "react";
import mountSlotReel from "./slot-reel-brake.js";

export function SlotReelBrake({ eyebrow = "Dinner · tonight, 8 pm", onPick, onBook }) {
  const ref = useRef(null);
  const cbs = useRef({ onPick, onBook });
  cbs.current = { onPick, onBook };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountSlotReel(el);
    const host = el.querySelector(".ma-slot-reel-brake");
    const p = (e) => cbs.current.onPick?.(e.detail), b = (e) => cbs.current.onBook?.(e.detail);
    host.addEventListener("sr:pick", p); host.addEventListener("sr:book", b);
    return () => { host.removeEventListener("sr:pick", p); host.removeEventListener("sr:book", b); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-slot-reel-brake ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 324<span className="sr-long"> — Slot reel brake</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sr-meta>reel · at rest</span></div>
        <div className="sr-card">
          <div className="sr-head">
            <p className="sr-eyebrow">{eyebrow}</p>
            <h3 className="sr-title">Can't decide? <em>Let the brake.</em></h3>
          </div>
          <div className="sr-result" data-sr-result>
            <p className="sr-kicker ma-label" data-sr-kicker>pull the lever</p>
            <p className="sr-pick" data-sr-pick>—</p>
            <p className="sr-sub ma-index" data-sr-sub>ten spots within 3 km</p>
          </div>
          <div className="sr-actions">
            <button type="button" className="sr-spin" data-sr-spin>Spin</button>
            <button type="button" className="sr-brake" data-sr-brake disabled>Brake</button>
            <button type="button" className="sr-book" data-sr-book disabled>Book a table</button>
          </div>
          <div className="sr-machine">
            <div className="sr-cab">
              <div className="sr-window" data-sr-window>
                <div className="sr-reel" data-sr-reel aria-hidden="true" />
                <span className="sr-shade" aria-hidden="true" />
                <span className="sr-payline" aria-hidden="true" />
              </div>
              <span className="sr-pawl" data-sr-pawl aria-hidden="true" />
              <span className="sr-shoe" data-sr-shoe aria-hidden="true"><i /></span>
            </div>
            <div className="sr-lever" data-sr-lever role="button" tabIndex={0} aria-label="Pull the lever to spin the reel (Space or Enter)">
              <span className="sr-slot" aria-hidden="true" />
              <span className="sr-arm" data-sr-arm aria-hidden="true"><i className="sr-ball" /></span>
            </div>
          </div>
          <div className="sr-caption">
            <span className="sr-cap"><b>Reel &amp; brake</b> · <i>chance, with a hand on the drum</i></span>
            <span className="ma-label sr-keys">pull the lever · space</span>
          </div>
          <p className="sr-sr" aria-live="polite" data-sr-live />
        </div>
      </div>
    </div>
  );
}
