// <VuMeter source="voice" gain={0} onLevel={({ vu, state }) => setHint(state)} />
// Same markup + class names as demo.html so style.css works unchanged. The needle ballistics, synthesized demo
// programme and opt-in monitor are the vanilla mount() from script.js (copy it next to this file as ./vu-meter.js).
// To meter a real input, grab the host and call host.__vu.feed(rms) each frame (linear, 1 = 0 VU).
import { useEffect, useRef } from "react";
import mountVuMeter from "./vu-meter.js";

export function VuMeter({ source = "voice", gain = 0, onLevel, level }) {
  const ref = useRef(null);
  const cb = useRef(onLevel);
  cb.current = onLevel;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountVuMeter(el);
    const host = el.querySelector(".ma-vu-meter");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("vu:level", h);
    return () => { host.removeEventListener("vu:level", h); cleanup(); };
  }, [source, gain]);
  useEffect(() => { if (level !== undefined) ref.current?.querySelector(".ma-vu-meter")?.__vu?.feed(level); }, [level]);
  const srcs = [["voice", "Voice"], ["drums", "Drums"], ["room", "Room tone"]];
  return (
    <div ref={ref}>
      <div className="ma-vu-meter ma-scene" data-vu-meter data-source={source} data-gain={gain}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 200<span className="vu-long"> — VU meter</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-vu-readout>−∞ vu</span></div>
        <div className="vu-card">
          <div className="vu-head">
            <div>
              <p className="vu-eyebrow">Input · mic check<span className="vu-take"> · take 03</span></p>
              <p className="vu-big"><span data-vu-num>−20</span><small>vu</small> <em data-vu-state>standing by</em></p>
            </div>
            <div className="vu-btns">
              <button type="button" className="vu-sound" data-vu-sound aria-pressed="false"><span className="vu-sound-dot" aria-hidden="true" /><span data-vu-sound-label>Monitor off</span></button>
              <button type="button" className="vu-play" data-vu-play aria-pressed="false" aria-label="Play demo signal">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path className="vu-i-play" d="M8 5.5v13l10.5-6.5z" fill="currentColor" /><g className="vu-i-pause" fill="currentColor"><rect x="7" y="5.5" width="3.6" height="13" rx="1" /><rect x="13.4" y="5.5" width="3.6" height="13" rx="1" /></g></svg>
              </button>
            </div>
          </div>
          <div className="vu-housing">
            <div className="vu-window" tabIndex={0} role="img" aria-label="VU meter, tap to knock the needle" data-vu-window>
              <div className="vu-face-bg" aria-hidden="true" />
              <svg className="vu-face" viewBox="0 0 400 220" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
                <g className="vu-scale" data-vu-scale />
                <text className="vu-brand" x="200" y="150" textAnchor="middle">VU</text>
                <text className="vu-sub" x="200" y="168" textAnchor="middle">atlas · 600 Ω</text>
                <g data-vu-shadow className="vu-needle-shadow"><line x1="200" y1="246" x2="200" y2="40" /></g>
                <g data-vu-needle className="vu-needle"><line x1="200" y1="258" x2="200" y2="38" /><line className="vu-cw" x1="200" y1="258" x2="200" y2="270" /></g>
              </svg>
              <div className="vu-cover" aria-hidden="true"><span className="vu-screw" /></div>
              <div className="vu-glass" aria-hidden="true" />
              <div className="vu-lamp" aria-hidden="true"><i /><span>peak</span></div>
            </div>
          </div>
          <div className="vu-controls">
            <div className="vu-src" role="radiogroup" aria-label="Demo programme">
              {srcs.map(([k, label]) => (
                <button key={k} type="button" role="radio" aria-checked={k === source} tabIndex={k === source ? 0 : -1} data-vu-src={k}>{label}</button>
              ))}
            </div>
            <label className="vu-gain"><span className="ma-label">Gain</span>
              <input type="range" min="-12" max="12" step="1" defaultValue={gain} data-vu-gain />
              <output className="vu-gain-out" data-vu-gain-out>+0 dB</output>
            </label>
          </div>
          <div className="vu-caption">
            <span className="vu-cap"><b>Gain</b> · <i>aim for the zero, not the ceiling</i></span>
            <span className="ma-label vu-keys">play · gain · tap the glass</span>
          </div>
          <p className="vu-sr" aria-live="polite" data-vu-live />
        </div>
      </div>
    </div>
  );
}
