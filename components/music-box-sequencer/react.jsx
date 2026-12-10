// <MusicBoxSequencer onChange={({ pins }) => saveChime(pins)} onNote={({ freq }) => myPlayer.ping(freq)} />
// Same markup + class names as demo.html so style.css works unchanged. The cylinder, comb, flywheel drum and opt-in
// synth are the vanilla mount() from script.js — copy it next to this file as ./music-box-sequencer.js. It fires
// `mb:change` (detail.pins: 16×8 booleans) and `mb:note` (step, note, freq) and returns its cleanup.
import { useEffect, useRef } from "react";
import mountMusicBox from "./music-box-sequencer.js";

export function MusicBoxSequencer({ eyebrow = "Alert chime · yours", onChange, onNote }) {
  const ref = useRef(null);
  const cbs = useRef({ onChange, onNote });
  cbs.current = { onChange, onNote };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountMusicBox(el);
    const host = el.querySelector(".ma-music-box-sequencer");
    const c = (e) => cbs.current.onChange?.(e.detail), n = (e) => cbs.current.onNote?.(e.detail);
    host.addEventListener("mb:change", c); host.addEventListener("mb:note", n);
    return () => { host.removeEventListener("mb:change", c); host.removeEventListener("mb:note", n); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-music-box-sequencer ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 323<span className="mb-long"> — Music box sequencer</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-mb-meta>step 01 / 16</span></div>
        <div className="mb-card">
          <div className="mb-head">
            <p className="mb-eyebrow">{eyebrow}</p>
            <h3 className="mb-title">Pin a tune, <em>let it play.</em></h3>
          </div>
          <div className="mb-score" data-mb-score aria-hidden="true" />
          <div className="mb-notes"><span className="ma-index" aria-hidden="true">steps 01–16 · notes c–e'</span><button type="button" className="mb-clear" data-mb-clear>Clear pins</button></div>
          <div className="mb-actions">
            <button type="button" className="mb-play" data-mb-play aria-pressed="false">Play</button>
            <div className="mb-tempo" role="group" aria-label="Tempo">
              <button type="button" data-mb-slow aria-label="Slower">−</button>
              <span className="ma-index" data-mb-bpm>96 bpm</span>
              <button type="button" data-mb-fast aria-label="Faster">+</button>
            </div>
            <button type="button" className="mb-sound" role="switch" aria-checked="false" data-mb-sound><span className="mb-sound-dot" aria-hidden="true" /><span data-mb-sound-label>Sound off</span></button>
          </div>
          <div className="mb-stage" data-mb-stage tabIndex={0} role="application" aria-roledescription="pin cylinder" aria-label="Music box cylinder, 16 steps by 8 notes. Arrow keys move the cursor, Space places or removes a pin, P plays or pauses.">
            <canvas className="mb-canvas" data-mb-canvas aria-hidden="true" />
          </div>
          <div className="mb-caption">
            <span className="mb-cap"><b>Music box</b> · <i>a ringtone with moving parts</i></span>
            <span className="ma-label mb-keys">tap the drum · drag to crank</span>
          </div>
          <p className="mb-sr" aria-live="polite" data-mb-live />
        </div>
      </div>
    </div>
  );
}
