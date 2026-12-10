// <FlipBook onEnd={() => markOnboarded()} />
// Same markup + class names as demo.html so style.css works unchanged. The page physics, projection and frame
// drawing are the vanilla mount() from script.js (copy it next to this file as ./flip-book.js; replace drawFrame()
// with your own frames). It owns its loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountFlipBook from "./flip-book.js";

export function FlipBook({ eyebrow = "Onboarding · 40 pages", lede = "A ball, briefly. Scroll inside the book and your thumb lets the pages go: slow is a frame at a time, fast is a film." }) {
  const ref = useRef(null);
  useEffect(() => mountFlipBook(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-flip-book ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 243<span className="fb-long"> — Flip-book</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-fb-readout>page 00 / 40</span></div>
        <div className="fb-card">
          <div className="fb-side">
            <p className="fb-eyebrow">{eyebrow}</p>
            <h3 className="fb-title">Scroll to <em>riffle.</em></h3>
            <p className="fb-lede">{lede}</p>
            <div className="fb-meter" aria-hidden="true"><span className="fb-meter-fill" data-fb-fill /></div>
            <div className="fb-actions">
              <button type="button" className="fb-btn fb-btn-main" data-fb-play>Riffle</button>
              <button type="button" className="fb-btn" data-fb-rewind>Rewind</button>
            </div>
          </div>
          <div className="fb-scroll" tabIndex={0} role="region" aria-label="Flip-book. Scroll to flip through the animation." data-fb-scroll>
            <div className="fb-track">
              <div className="fb-sticky">
                <canvas className="fb-canvas" aria-hidden="true" />
                <span className="fb-hint ma-label" data-fb-hint>scroll inside ↓</span>
              </div>
            </div>
          </div>
          <div className="fb-caption">
            <span className="fb-cap"><b>Flip-book</b> · <i>scroll speed is the frame rate</i></span>
            <span className="ma-label fb-keys">wheel · swipe · drag the corner</span>
          </div>
          <p className="fb-sr" aria-live="polite" data-fb-live />
        </div>
      </div>
    </div>
  );
}
