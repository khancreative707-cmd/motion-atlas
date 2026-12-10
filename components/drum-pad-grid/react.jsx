// <DrumPadGrid bpm={112} onChange={({ lanes }) => setPattern(lanes)} />
// Same markup + class names as demo.html so style.css works unchanged. Pads, rubber physics, sequencer and opt-in kit
// are the vanilla mount() from script.js: copy it next to this file as ./drum-pad-grid.js.
// Drive haptics from the step event: host.addEventListener("pad:step", e => e.detail.hits.kick && navigator.vibrate?.(30)).
import { useEffect, useRef } from "react";
import mountDrumPads from "./drum-pad-grid.js";

export function DrumPadGrid({ bpm = 112, onChange, onStep }) {
  const ref = useRef(null);
  const cbs = useRef({ onChange, onStep });
  cbs.current = { onChange, onStep };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountDrumPads(el);
    const host = el.querySelector(".ma-drum-pad-grid");
    const c = (e) => cbs.current.onChange?.(e.detail), s = (e) => cbs.current.onStep?.(e.detail);
    host.addEventListener("pad:change", c); host.addEventListener("pad:step", s);
    return () => { host.removeEventListener("pad:change", c); host.removeEventListener("pad:step", s); cleanup(); };
  }, [bpm]);
  return (
    <div ref={ref}>
      <div className="ma-drum-pad-grid ma-scene" data-pad data-bpm={bpm}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 442<span className="pd-long"> — drum pad grid</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-pd-step>step 01 / 16</span></div>
        <div className="pd-card">
          <div className="pd-side">
            <p className="pd-eyebrow">Haptics · new message buzz</p>
            <h3 className="pd-title">Hit it <em>softly</em></h3>
            <p className="pd-vel"><span data-pd-vel>—</span><small>vel</small></p>
            <div className="pd-lanes" role="radiogroup" aria-label="Lane" data-pd-lanes />
            <div className="pd-row">
              <button type="button" className="pd-play" data-pd-play aria-pressed="false" aria-label="Play pattern">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path className="pd-i-play" d="M8 5.5v13l10.5-6.5z" fill="currentColor" /><g className="pd-i-pause" fill="currentColor"><rect x="7" y="5.5" width="3.6" height="13" rx="1" /><rect x="13.4" y="5.5" width="3.6" height="13" rx="1" /></g></svg>
              </button>
              <span className="pd-bpm" data-pd-bpm>{bpm} bpm</span>
              <button type="button" className="pd-clear" data-pd-clear>Clear lane</button>
              <button type="button" className="pd-sound" data-pd-sound aria-pressed="false"><span className="pd-sound-dot" aria-hidden="true" /><span data-pd-sound-label>Sound off</span></button>
            </div>
            <div className="pd-caption"><span className="pd-capt"><b>Pads</b> · <i>centre hits land hard, the rim whispers</i></span></div>
          </div>
          <div className="pd-unit">
            <div className="pd-grid" role="group" aria-label="Sixteen steps" data-pd-grid />
            <div className="pd-foot"><span>atlas · mpd-16</span><span className="pd-keys">1–4 · q–r · a–f · z–v</span></div>
          </div>
          <p className="pd-sr" aria-live="polite" data-pd-live />
        </div>
      </div>
    </div>
  );
}
export default DrumPadGrid;
