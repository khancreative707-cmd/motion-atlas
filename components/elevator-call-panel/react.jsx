// <ElevatorCallPanel floor={0} onArrive={({ floor }) => setSection(floor)} />
// Same markup + class names as demo.html so style.css works unchanged. The collective controller, S-curve car,
// indicator needle and door operator are the vanilla mount() from script.js (copy it next to this file as ./elevator-call-panel.js).
import { useEffect, useRef } from "react";
import mountElevator from "./elevator-call-panel.js";

const FLOORS = [["G · lobby", "Come in,", "it's dry.", "hall"], ["1 · reception", "Badges, coffee,", "a plant.", "glass"], ["2 · studio", "Where the work", "gets loud.", "concrete"],
  ["3 · library", "Quiet floor,", "mostly.", "forest"], ["4 · showroom", "Touch everything,", "gently.", "silk"], ["5 · roof", "Bring a jacket", "after nine.", "stars"]];
const NAMES = ["lobby", "reception", "studio", "library", "showroom", "roof"];

export function ElevatorCallPanel({ floor = 0, onArrive, onCall }) {
  const ref = useRef(null);
  const cbs = useRef({ onArrive, onCall });
  cbs.current = { onArrive, onCall };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountElevator(el);
    const host = el.querySelector(".ma-elevator-call-panel");
    const a = (e) => cbs.current.onArrive?.(e.detail), c = (e) => cbs.current.onCall?.(e.detail);
    host.addEventListener("ec:arrive", a); host.addEventListener("ec:call", c);
    return () => { host.removeEventListener("ec:arrive", a); host.removeEventListener("ec:call", c); cleanup(); };
  }, [floor]);
  return (
    <div ref={ref}>
      <div className="ma-elevator-call-panel ma-scene" data-ec data-floor={floor}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 524<span className="ec-long"> — Elevator call panel</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ec-readout>car</span></div>
        <div className="ec-card">
          <div className="ec-shaft">
            <div className="ec-dialwrap">
              <svg className="ec-dial" viewBox="0 -14 300 134" aria-hidden="true"><g data-ec-dial /><g className="ec-needle" data-ec-needle><path d="M150 112 L147.5 40 L150 30 L152.5 40 Z" /><circle cx="150" cy="112" r="7" /></g></svg>
              <span className="ec-lantern ec-up" data-ec-up aria-hidden="true" /><span className="ec-lantern ec-down" data-ec-down aria-hidden="true" />
            </div>
            <div className="ec-frame">
              <div className="ec-floors" data-ec-floors>
                {FLOORS.map(([k, a, b, img], i) => <div key={k} className="ec-floor" data-floor={i} data-img={img}><p className="ec-fk">{k}</p><p className="ec-fl">{a} <em>{b}</em></p></div>)}
              </div>
              <div className="ec-door ec-dl" data-ec-dl /><div className="ec-door ec-dr" data-ec-dr />
              <button type="button" className="ec-gap" data-ec-gap aria-label="Put a hand in the doorway" />
            </div>
            <p className="ec-sill"><span data-ec-pos>G</span><span className="ma-label" data-ec-speed>0.00 m/s</span></p>
          </div>
          <div className="ec-side">
            <p className="ec-eyebrow">Atlas house · directory</p>
            <h3 className="ec-title">Which <em>floor?</em></h3>
            <div className="ec-cop" data-ec-cop>
              {[5, 4, 3, 2, 1, 0].map((f) => <button key={f} type="button" className="ec-btn" data-call={f} aria-pressed="false" aria-label={`Floor ${f || "G"}, ${NAMES[f]}`}>{f || "G"}</button>)}
              <button type="button" className="ec-btn ec-door-btn" data-ec-open aria-label="Open doors">◂▸</button>
              <button type="button" className="ec-btn ec-door-btn" data-ec-close aria-label="Close doors">▸◂</button>
            </div>
            <ul className="ec-queue" data-ec-queue aria-hidden="true" />
            <div className="ec-caption"><span className="ec-cap"><b>Lift</b> · <i>it takes everyone on the way up first</i></span><span className="ma-label" data-ec-meta>0 calls</span></div>
          </div>
          <p className="ec-sr" aria-live="polite" data-ec-live />
        </div>
      </div>
    </div>
  );
}
