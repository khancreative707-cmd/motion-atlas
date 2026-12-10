// <PianoRollScroll releases={myReleases} onRelease={({ release }) => setActive(release)} />
// Same markup + class names as demo.html so style.css works unchanged. Roll momentum, pneumatic keys and the panel are
// the vanilla mount() from script.js: copy it next to this file as ./piano-roll-scroll.js.
// releases: [{ v: "v5.0", date: "11.08.26", title: "…", areas: { Sync: 4, Mobile: 2 } }]
import { useEffect, useRef } from "react";
import mountRoll from "./piano-roll-scroll.js";

export function PianoRollScroll({ releases, onRelease }) {
  const ref = useRef(null);
  const cb = useRef(onRelease);
  cb.current = onRelease;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountRoll(el);
    const host = el.querySelector(".ma-piano-roll-scroll");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("roll:release", h);
    return () => { host.removeEventListener("roll:release", h); cleanup(); };
  }, []);
  useEffect(() => { if (releases) ref.current?.querySelector(".ma-piano-roll-scroll")?.__roll?.setReleases(releases); }, [releases]);
  return (
    <div ref={ref}>
      <div className="ma-piano-roll-scroll ma-scene" data-roll>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 445<span className="pr-long"> — piano roll scroll</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-pr-count>01 / 14</span></div>
        <div className="pr-card">
          <div className="pr-machine">
            <canvas className="pr-canvas" data-pr-canvas aria-hidden="true" />
            <div className="pr-hit" data-pr-roll tabIndex={0} role="slider" aria-label="Changelog roll" aria-valuemin={1} aria-valuemax={14} aria-valuenow={1} />
          </div>
          <div className="pr-side">
            <p className="pr-eyebrow">Changelog · 2026<span className="pr-ep"> · punched monthly</span></p>
            <p className="pr-ver"><span data-pr-ver>v4.0</span><small data-pr-date>02.01.26</small></p>
            <h3 className="pr-title" data-pr-title>…</h3>
            <ul className="pr-areas" data-pr-areas />
            <div className="pr-row">
              <button type="button" className="pr-btn" data-pr-prev aria-label="Previous release"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="m15 6-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
              <button type="button" className="pr-btn" data-pr-next aria-label="Next release"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
              <button type="button" className="pr-pump" data-pr-pump aria-pressed="false">Hold to pump</button>
              <button type="button" className="pr-sound" data-pr-sound aria-pressed="false"><span className="pr-sound-dot" aria-hidden="true" /><span data-pr-sound-label>Sound off</span></button>
            </div>
            <div className="pr-caption">
              <span className="pr-capt"><b>Changelog</b> · <i>every release, played back in chords</i></span>
              <span className="ma-label pr-keys">scroll · drag the paper</span>
            </div>
          </div>
          <p className="pr-sr" aria-live="polite" data-pr-live />
        </div>
      </div>
    </div>
  );
}
export default PianoRollScroll;
