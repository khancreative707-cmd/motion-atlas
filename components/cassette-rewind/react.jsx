// <CassetteRewind /> — conserved-tape media timeline.
// Same markup + class names as demo.html so style.css works unchanged. The physics (reel radii, inertia, counter) is
// the vanilla mount() from script.js (copy it next to this file as ./cassette-rewind.js). To drive a real <audio>,
// fork mount() and replace `pos` with audio.currentTime and the wind modes with playbackRate / currentTime seeks.
import { useEffect, useRef } from "react";
import mountCassette from "./cassette-rewind.js";

const hub = "M0-14V-6M12-7 5-3M12 7 5 3M0 14V6M-12 7-5 3M-12-7-5-3";
export function CassetteRewind({ title = "Voice memo · side A" }) {
  const ref = useRef(null);
  useEffect(() => mountCassette(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-cassette-rewind ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 39<span className="cr-long"> — Cassette rewind timeline</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-cr-readout>0:00 / 3:34</span></div>
        <div className="cr-card">
          <div className="cr-head">
            <div>
              <p className="cr-eyebrow">{title}</p>
              <p className="cr-big"><span data-cr-time>0:00</span> <em data-cr-chapter>Intro, ish</em></p>
            </div>
            <div className="cr-counter" aria-hidden="true" data-cr-counter />
          </div>
          <div className="cr-deck" data-cr-tape role="slider" tabIndex={0} aria-label="Tape position" aria-valuemin={0} aria-valuemax={214} aria-valuenow={0} aria-valuetext="0 seconds of 3:34">
            <svg className="cr-svg" viewBox="0 0 400 250" aria-hidden="true" focusable="false">
              <rect className="cr-body" x="6" y="6" width="388" height="238" rx="16" />
              <rect className="cr-label" x="38" y="22" width="324" height="72" rx="8" />
              <text className="cr-label-t" x="52" y="50">SIDE A · 90 MIN</text>
              <text className="cr-label-s" x="52" y="78">things I said to myself</text>
              <rect className="cr-win" x="96" y="104" width="208" height="74" rx="37" />
              <g><circle className="cr-pack" data-cr-packL cx="150" cy="141" r="28" /><g className="cr-hub" data-cr-hubL transform="translate(150 141)"><circle r="14" className="cr-hubc" /><path d={hub} /></g></g>
              <g><circle className="cr-pack" data-cr-packR cx="250" cy="141" r="16" /><g className="cr-hub" data-cr-hubR transform="translate(250 141)"><circle r="14" className="cr-hubc" /><path d={hub} /></g></g>
              <path className="cr-run" data-cr-run d="M150 169 L250 157" />
              <path className="cr-trap" d="M70 244 L100 206 H300 L330 244Z" />
            </svg>
            <div className="cr-marks" data-cr-marks aria-hidden="true" />
          </div>
          <div className="cr-keys" role="group" aria-label="Transport">
            <button type="button" className="cr-key" data-cr-rew aria-pressed="false">« <span>Rew</span></button>
            <button type="button" className="cr-key cr-play" data-cr-play aria-pressed="false">▶ <span>Play</span></button>
            <button type="button" className="cr-key" data-cr-ff aria-pressed="false">» <span>FF</span></button>
            <button type="button" className="cr-key" data-cr-stop>■ <span>Stop</span></button>
          </div>
          <p className="cr-sr" aria-live="polite" data-cr-live />
        </div>
      </div>
    </div>
  );
}
