// <TapeReelDelay onChange={({ index, state }) => setHeadline(state)} />
// Same markup + class names as demo.html so style.css works unchanged. Capstan servo, reel inertia, tension arms and
// the echo monitor are the vanilla mount() from script.js: copy it next to this file as ./tape-reel-delay.js.
// Push your own states with ref.current.querySelector(".ma-tape-reel-delay").__tape.record({ text, label }).
import { useEffect, useRef } from "react";
import mountTape from "./tape-reel-delay.js";

export function TapeReelDelay({ onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountTape(el);
    const host = el.querySelector(".ma-tape-reel-delay");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("tape:change", h);
    return () => { host.removeEventListener("tape:change", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-tape-reel-delay ma-scene" data-tape>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 443<span className="tr-long"> — tape reel delay</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-tr-take>take 05 / 05</span></div>
        <div className="tr-card">
          <p className="tr-eyebrow">Editor · history<span className="tr-ep"> · 3 heads, feedback 0.5</span></p>
          <div className="tr-monitor" aria-hidden="true" data-tr-monitor>
            <div className="tr-layer is-main" data-k="0" />
            {[1, 2, 3].map((k) => <div key={k} className="tr-layer" data-k={k} />)}
          </div>
          <div className="tr-edit">
            <label className="tr-field"><span className="ma-label">Headline</span><input type="text" className="tr-input" data-tr-input maxLength={34} autoComplete="off" spellCheck={false} aria-label="Headline text, Enter records a take" /></label>
            <div className="tr-actions">
              <button type="button" data-tr-act="italic">Italic</button>
              <button type="button" data-tr-act="upper">Shout</button>
              <button type="button" data-tr-act="marker">Marker</button>
              <button type="button" data-tr-act="shorter">Shorter</button>
            </div>
            <div className="tr-hist">
              <button type="button" className="tr-undo" data-tr-undo aria-label="Undo"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 7 4 12l5 5M4.5 12H14a5 5 0 0 1 0 10h-2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Undo</button>
              <button type="button" className="tr-redo" data-tr-redo aria-label="Redo">Redo<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="m15 7 5 5-5 5M19.5 12H10a5 5 0 0 0 0 10h2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
              <button type="button" className="tr-sound" data-tr-sound aria-pressed="false"><span className="tr-sound-dot" aria-hidden="true" /><span data-tr-sound-label>Sound off</span></button>
            </div>
          </div>
          <div className="tr-deck">
            <canvas className="tr-canvas" data-tr-canvas aria-hidden="true" />
            <div className="tr-deck-hit" data-tr-deck tabIndex={0} role="slider" aria-label="Tape, scrub through takes" aria-valuemin={1} aria-valuemax={5} aria-valuenow={5} />
          </div>
          <div className="tr-caption">
            <span className="tr-capt"><b>Undo</b> · <i>every mistake gets three encores</i></span>
            <span className="ma-label tr-keys">drag the tape · ⌘Z</span>
          </div>
          <p className="tr-sr" aria-live="polite" data-tr-live />
        </div>
      </div>
    </div>
  );
}
export default TapeReelDelay;
