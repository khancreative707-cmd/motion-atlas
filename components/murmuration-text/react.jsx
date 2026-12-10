// <MurmurationText /> — a flock of starlings that writes your headline. Same markup + class names as demo.html so style.css works.
// The boids simulation is the vanilla mount() from script.js (copy it next to this file as ./murmuration-text.js, and core.js as ../../js/core.js or fix the import).
import { useEffect, useRef } from "react";
import mountMurmuration from "./murmuration-text.js";

export function MurmurationText({ words = ["launch", "gather", "home"] }) {
  const ref = useRef(null);
  useEffect(() => mountMurmuration(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-murmuration-text ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 400<span className="mt-long"> — Murmuration headline</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-mt-readout>swirling</span></div>
        <div className="mt-card">
          <div className="mt-head">
            <p className="mt-eyebrow">Dusk report · 17:42 · over the pier</p>
            <h3 className="mt-sr" data-mt-word>{words[0]}</h3>
          </div>
          <div className="mt-sky" data-mt-sky>
            <canvas className="mt-canvas" data-mt-canvas aria-hidden="true" />
            <span className="mt-horizon" aria-hidden="true" />
            <span className="ma-label mt-hint" aria-hidden="true">hover = hawk · tap = scatter</span>
          </div>
          <div className="mt-bar">
            <div className="mt-words" role="group" aria-label="Headline word" data-mt-words>
              {words.map((w, i) => <button key={w} type="button" className="mt-chip" data-word={w} aria-pressed={i === 0 ? "true" : "false"}>{w}</button>)}
            </div>
            <button type="button" className="mt-scatter" data-mt-scatter>Scatter</button>
          </div>
          <div className="mt-caption">
            <span className="mt-cap"><b>Murmuration</b> · <i>seven hundred starlings, one opinion</i></span>
            <span className="ma-label mt-count" data-mt-count>760 birds</span>
          </div>
          <p className="mt-live" aria-live="polite" data-mt-live />
        </div>
      </div>
    </div>
  );
}
