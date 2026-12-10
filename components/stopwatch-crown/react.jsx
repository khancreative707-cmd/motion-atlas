// <StopwatchCrown beat={8} onLap={({ lap, split }) => save(lap, split)} />
// Same markup + class names as demo.html so style.css works unchanged. Escapement beats, the split (rattrapante) hand
// and the heart-cam reset are the vanilla mount() from script.js (copy it next to this file as ./stopwatch-crown.js).
import { useEffect, useRef } from "react";
import mountStopwatch from "./stopwatch-crown.js";

export function StopwatchCrown({ beat = 8, onLap, onStop }) {
  const ref = useRef(null);
  const cbs = useRef({ onLap, onStop });
  cbs.current = { onLap, onStop };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountStopwatch(el);
    const host = el.querySelector(".ma-stopwatch-crown");
    const a = (e) => cbs.current.onLap?.(e.detail), b = (e) => cbs.current.onStop?.(e.detail);
    host.addEventListener("sw:lap", a); host.addEventListener("sw:stop", b);
    return () => { host.removeEventListener("sw:lap", a); host.removeEventListener("sw:stop", b); cleanup(); };
  }, [beat]);
  return (
    <div ref={ref}>
      <div className="ma-stopwatch-crown ma-scene" data-sw-watch data-beat={beat}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 209<span className="sw-long"> — Stopwatch crown</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sw-readout>stopped</span></div>
        <div className="sw-card">
          <div className="sw-watch" tabIndex={0} role="timer" aria-label="00:00.0 elapsed" data-sw-face>
            <button type="button" className="sw-push sw-crown" data-sw-start aria-label="Start" aria-pressed="false"><i /></button>
            <button type="button" className="sw-push sw-split" data-sw-split aria-label="Split lap" aria-pressed="false"><i /></button>
            <button type="button" className="sw-push sw-reset" data-sw-reset aria-label="Reset"><i /></button>
            <svg className="sw-svg" viewBox="-120 -120 240 240" aria-hidden="true">
              <defs data-sw-defs />
              <g data-sw-dial />
              <g className="sw-sub-hand" data-sw-min><path d="M0 4 L-1.6 0 L0 -21 L1.6 0 Z" /><circle r="2.6" /></g>
              <g className="sw-split-hand" data-sw-splithand><path d="M0 22 L-1.8 0 L0 -94 L1.8 0 Z" /></g>
              <g className="sw-sec-hand" data-sw-sec><path d="M0 26 L-1.3 0 L0 -96 L1.3 0 Z" /><rect className="sw-sec-tip" x="-1.7" y="-96" width="3.4" height="16" rx="1" /><circle r="4.6" /></g>
              <circle className="sw-cap" r="2.2" />
            </svg>
            <div className="sw-crystal" aria-hidden="true" />
          </div>
          <div className="sw-side">
            <p className="sw-eyebrow">Intervals · 400 m repeats</p>
            <p className="sw-big" data-sw-time>00:00<small>.0</small></p>
            <p className="sw-state"><em data-sw-state>wound and waiting</em></p>
            <ol className="sw-laps" data-sw-laps aria-label="Laps" />
            <div className="sw-actions">
              <button type="button" className="sw-btn sw-btn-main" data-sw-start2>Start</button>
              <button type="button" className="sw-btn" data-sw-split2>Split</button>
              <button type="button" className="sw-btn" data-sw-reset2>Reset</button>
              <button type="button" className="sw-sound" data-sw-sound aria-pressed="false"><span className="sw-sound-dot" aria-hidden="true" /><span data-sw-sound-label>Tick off</span></button>
            </div>
            <div className="sw-caption">
              <span className="sw-cap"><b>Laps</b> · <i>one hand stops, the other keeps going</i></span>
              <span className="ma-label sw-keys">space · L · R</span>
            </div>
          </div>
          <p className="sw-sr" aria-live="polite" data-sw-live />
        </div>
      </div>
    </div>
  );
}
