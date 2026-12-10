// <ShipTelegraph order={4} speeds={[-4, -2, -1, 0, 1, 2, 4]} onAnswer={({ speed }) => video.playbackRate = speed} />
// Same markup + class names as demo.html so style.css works unchanged. The lever, detent, answer pointer and
// transport physics are the vanilla mount() from script.js (copy it next to this file as ./ship-telegraph.js).
// st:order fires when the handle lands in a notch, st:answer when the engine room confirms it.
import { useEffect, useRef } from "react";
import mountShipTelegraph from "./ship-telegraph.js";

const NAMES = ["Full astern", "Half astern", "Slow astern", "Stop", "Slow ahead", "Half ahead", "Full ahead"];

export function ShipTelegraph({ order = 4, speeds = [-4, -2, -1, 0, 1, 2, 4], onOrder, onAnswer }) {
  const ref = useRef(null);
  const cbs = useRef({ onOrder, onAnswer });
  cbs.current = { onOrder, onAnswer };
  const key = speeds.join(",");
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountShipTelegraph(el);
    const host = el.querySelector(".ma-ship-telegraph");
    const a = (e) => cbs.current.onOrder?.(e.detail), b = (e) => cbs.current.onAnswer?.(e.detail);
    host.addEventListener("st:order", a); host.addEventListener("st:answer", b);
    return () => { host.removeEventListener("st:order", a); host.removeEventListener("st:answer", b); cleanup(); };
  }, [order, key]);
  return (
    <div ref={ref}>
      <div className="ma-ship-telegraph ma-scene" data-st-telegraph data-order={order} data-speeds={key}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 201<span className="st-long"> — Ship's telegraph shuttle</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-st-readout>answered</span></div>
        <div className="st-card">
          <div className="st-dialwrap">
            <svg className="st-dial" viewBox="0 0 440 290" role="slider" tabIndex={0} aria-label="Shuttle speed" aria-valuemin={0} aria-valuemax={6} aria-valuenow={order} data-st-dial>
              <defs data-st-defs />
              <g data-st-face />
              <g className="st-answer" data-st-answer><path d="M220 250 L216 160 L220 146 L224 160 Z" /></g>
              <g className="st-bell" data-st-bell transform="translate(58 271)">
                <circle className="st-ring" r="10" /><circle className="st-ring st-ring2" r="10" />
                <path className="st-bell-body" d="M-9 6 C-9 -2 -7 -9 0 -9 C7 -9 9 -2 9 6 Z" /><circle className="st-bell-clap" cy="8" r="2.4" />
              </g>
              <g className="st-handle" data-st-handle>
                <path className="st-arm" d="M213 250 L216 40 L224 40 L227 250 Z" />
                <rect className="st-grip" x="207" y="6" width="26" height="44" rx="13" />
                <rect className="st-grip-hl" x="212" y="11" width="6" height="30" rx="3" />
              </g>
              <circle className="st-hub" cx="220" cy="250" r="24" /><circle className="st-hub-in" cx="220" cy="250" r="8" />
            </svg>
          </div>
          <div className="st-side">
            <p className="st-eyebrow">Edit · shuttle · reel 02</p>
            <h3 className="st-title"><span data-st-name>{NAMES[order]}</span> <em data-st-rate>{speeds[order]}×</em></h3>
            <p className="st-status"><span className="st-dot" aria-hidden="true" /><span data-st-status>engine room answered</span></p>
            <div className="st-reel" aria-hidden="true"><div className="st-strip" data-st-strip /><span className="st-gate" /></div>
            <div className="st-tc"><span className="ma-label">tc</span><b data-st-tc>00:01:24:00</b><span className="ma-label" data-st-speed>1.00×</span></div>
            <div className="st-row">
              <button type="button" className="st-sound" data-st-sound aria-pressed="false"><span className="st-sound-dot" aria-hidden="true" /><span data-st-sound-label>Bell off</span></button>
              <span className="ma-label st-keys">J · K · L</span>
            </div>
            <div className="st-caption"><span className="st-cap"><b>Shuttle</b> · <i>nothing moves till the engine room says so</i></span></div>
          </div>
          <p className="st-sr" aria-live="polite" data-st-live />
        </div>
      </div>
    </div>
  );
}
