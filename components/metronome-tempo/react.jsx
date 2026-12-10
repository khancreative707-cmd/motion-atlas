// <MetronomeTempo bpm={96} beats={4} onChange={({ bpm }) => setTempo(bpm)} onBeat={({ accent }) => flash(accent)} />
// Same markup + class names as demo.html so style.css works unchanged. The pendulum, scale and escapement are the
// vanilla mount() from script.js (copy it next to this file as ./metronome-tempo.js).
import { useEffect, useRef } from "react";
import mountMetronome from "./metronome-tempo.js";

export function MetronomeTempo({ bpm = 96, beats = 4, onChange, onBeat }) {
  const ref = useRef(null);
  const cbs = useRef({ onChange, onBeat });
  cbs.current = { onChange, onBeat };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountMetronome(el);
    const host = el.querySelector(".ma-metronome-tempo");
    const a = (e) => cbs.current.onChange?.(e.detail), b = (e) => cbs.current.onBeat?.(e.detail);
    host.addEventListener("mt:change", a); host.addEventListener("mt:beat", b);
    return () => { host.removeEventListener("mt:change", a); host.removeEventListener("mt:beat", b); cleanup(); };
  }, [bpm, beats]);
  return (
    <div ref={ref}>
      <div className="ma-metronome-tempo ma-scene" data-mt-metronome data-bpm={bpm} data-beats={beats}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 202<span className="mt-long"> — Metronome tempo</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-mt-readout>♩ = {bpm}</span></div>
        <div className="mt-card">
          <div className="mt-stage">
            <svg className="mt-svg" viewBox="0 0 300 400" role="slider" tabIndex={0} aria-label="Tempo: drag the weight" aria-valuemin={40} aria-valuemax={208} aria-valuenow={bpm} data-mt-svg>
              <defs data-mt-defs />
              <g data-mt-case />
              <g data-mt-scale className="mt-scale" />
              <g data-mt-rod className="mt-rodg">
                <rect className="mt-rod" x="147.6" y="34" width="4.8" height="300" rx="2.4" />
                <g data-mt-weight className="mt-weight">
                  <path className="mt-wbody" d="M134 -2 L166 -2 L171 24 L129 24 Z" />
                  <rect className="mt-windex" x="128" y="-3.5" width="44" height="3" rx="1.5" />
                  <circle className="mt-wscrew" cx="150" cy="12" r="3" />
                </g>
              </g>
              <circle className="mt-pivot" cx="150" cy="330" r="7" />
              <circle className="mt-lamp" data-mt-lamp cx="150" cy="362" r="5" />
            </svg>
          </div>
          <div className="mt-side">
            <p className="mt-eyebrow">Practice · étude no. 4</p>
            <p className="mt-big"><span data-mt-bpm>{bpm}</span><small>bpm</small></p>
            <p className="mt-name"><em data-mt-name>andante</em><span className="mt-gloss" data-mt-gloss>at a walking pace</span></p>
            <ol className="mt-beats" aria-label="Beats in the bar" data-mt-beats />
            <div className="mt-actions">
              <button type="button" className="mt-play" data-mt-play aria-pressed="false" aria-label="Start metronome">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path className="mt-i-play" d="M8 5.5v13l10.5-6.5z" fill="currentColor" /><g className="mt-i-pause" fill="currentColor"><rect x="7" y="5.5" width="3.6" height="13" rx="1" /><rect x="13.4" y="5.5" width="3.6" height="13" rx="1" /></g></svg>
              </button>
              <button type="button" className="mt-tap" data-mt-tap>Tap tempo</button>
              <button type="button" className="mt-sound" data-mt-sound aria-pressed="false"><span className="mt-sound-dot" aria-hidden="true" /><span data-mt-sound-label>Click off</span></button>
            </div>
            <div className="mt-caption">
              <span className="mt-cap"><b>Tempo</b> · <i>slide the weight, not a number</i></span>
              <span className="ma-label mt-keys">drag · ↑ ↓ · tap</span>
            </div>
          </div>
          <p className="mt-sr" aria-live="polite" data-mt-live />
        </div>
      </div>
    </div>
  );
}
