// <TurntableScrub length={1080} onTime={({ time, rate }) => { audio.currentTime = time; }} />
// Same markup + class names as demo.html so style.css works unchanged. The deck physics (platter flywheel, slipmat
// friction, tonearm geometry, cue lever) is the vanilla mount() from script.js: copy it next to this file as
// ./turntable-scrub.js (it loads the label photo from ../../assets/img, adjust that path to your public folder).
import { useEffect, useRef } from "react";
import mountTurntable from "./turntable-scrub.js";

export function TurntableScrub({ length = 1080, onTime }) {
  const ref = useRef(null);
  const cb = useRef(onTime);
  cb.current = onTime;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountTurntable(el);
    const host = el.querySelector(".ma-turntable-scrub");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("tt:time", h);
    return () => { host.removeEventListener("tt:time", h); cleanup(); };
  }, [length]);
  return (
    <div ref={ref}>
      <div className="ma-turntable-scrub ma-scene" data-tt data-length={length}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 440<span className="tt-long"> — turntable scrub</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-tt-rpm>33⅓ rpm</span></div>
        <div className="tt-card">
          <div className="tt-deck">
            <div className="tt-plinth">
              <canvas className="tt-canvas" data-tt-canvas aria-hidden="true" />
              <div className="tt-hit-record" data-tt-record tabIndex={0} role="slider" aria-label="Record, drag to scrub finely" aria-valuemin={0} aria-valuemax={length} aria-valuenow={0} aria-valuetext="0:00" />
              <div className="tt-hit-arm" data-tt-arm tabIndex={0} role="slider" aria-label="Tonearm, seek" aria-valuemin={0} aria-valuemax={length} aria-valuenow={0} aria-valuetext="0:00, arm on rest" />
              <span className="tt-badge" aria-hidden="true">atlas<i>·</i>dd-1</span>
            </div>
          </div>
          <div className="tt-side">
            <p className="tt-eyebrow">Side A · episode 14<span className="tt-ep"> · 18 min</span></p>
            <h3 className="tt-title">The <em>slow</em> internet</h3>
            <p className="tt-time"><span data-tt-time>0:00</span><small>/ <span data-tt-len>18:00</span></small></p>
            <div className="tt-row">
              <button type="button" className="tt-play" data-tt-play aria-pressed="false" aria-label="Play">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path className="tt-i-play" d="M8 5.5v13l10.5-6.5z" fill="currentColor" /><rect className="tt-i-stop" x="6.5" y="6.5" width="11" height="11" rx="1.6" fill="currentColor" /></svg>
              </button>
              <div className="tt-state"><span className="tt-dot" aria-hidden="true" /><span data-tt-state>arm on rest</span></div>
              <span className="tt-pitch" data-tt-pitch>±0.0%</span>
              <button type="button" className="tt-sound" data-tt-sound aria-pressed="false"><span className="tt-sound-dot" aria-hidden="true" /><span data-tt-sound-label>Sound off</span></button>
            </div>
            <ol className="tt-chapters" data-tt-chapters />
            <div className="tt-caption">
              <span className="tt-cap"><b>Scrub</b> · <i>the arm finds the chapter, the record finds the word</i></span>
              <span className="ma-label tt-keys">drag arm · grab vinyl</span>
            </div>
          </div>
          <p className="tt-sr" aria-live="polite" data-tt-live />
        </div>
      </div>
    </div>
  );
}
export default TurntableScrub;
