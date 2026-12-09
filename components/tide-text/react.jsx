// <TideText preset="404" />  ·  <TideText preset="hero" />
// Same markup + class names as demo.html so style.css works unchanged. The wave-equation engine is the
// vanilla mount() from script.js (copy it next to this file as ./tide-text.js); it builds the letters,
// runs the water, handles taps/scroll/presets and returns its own cleanup.
import { useEffect, useRef } from "react";
import mountTideText from "./tide-text.js";

export function TideText({ preset = "404", text = "lost at sea.", italic = "at,sea.",
  eyebrow = "Error 404 · page not found", body = "The page you wanted drifted off. Tap the water while you wait — the letters don’t mind.",
  cta = "Back to shore", href = "/" }) {
  const ref = useRef(null);
  useEffect(() => mountTideText(ref.current), [preset, text]);
  return (
    <div ref={ref}>
      <div className="ma-tide-text ma-scene" data-preset={preset}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 05<span className="tt-long"> — Floating type</span></span></div>
        <div className="ma-scene-meta tr tt-meta-tr">
          <div className="tt-seg" role="group" aria-label="Headline preset">
            <button type="button" data-tt-preset="404" aria-pressed={preset === "404"}>404</button>
            <button type="button" data-tt-preset="hero" aria-pressed={preset === "hero"}>Hero</button>
          </div>
        </div>
        <div className="tt-sea" data-tt-sea>
          <canvas className="tt-canvas" aria-hidden="true" />
          <h3 className="tt-word" data-tt-word data-italic={italic}>{text}</h3>
        </div>
        <div className="tt-foot">
          <p className="tt-eyebrow" data-tt-eyebrow>{eyebrow}</p>
          <p className="tt-body" data-tt-body>{body}</p>
          <a className="tt-cta" href={href} data-tt-cta><span data-tt-cta-label>{cta}</span>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg></a>
        </div>
        <div className="ma-scene-meta bl tt-hint"><span className="ma-label">Tap the water · scroll for swell</span></div>
        <div className="ma-scene-meta br"><span className="ma-index" data-tt-readout>sea state 1 · rippled</span></div>
      </div>
    </div>
  );
}
