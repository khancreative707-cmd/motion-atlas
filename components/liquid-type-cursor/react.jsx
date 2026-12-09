// <MeltingLetters word="melt" words={["melt", "404", "oops"]} />
// React wrapper for Melting Letters. Same markup + class names as demo.html (style.css applies as-is);
// the heat/creep/drip simulation lives in script.js (vanilla, no deps) — copy it and core.js next to this file.
import { useEffect, useRef } from "react";
import mount from "./script.js";

export function MeltingLetters({ word = "melt", words = ["melt", "404", "oops"], caption = "it was like this when i found it" }) {
  const ref = useRef(null);
  useEffect(() => mount(ref.current), [word]);
  return (
    <div className="ma-liquid-type-cursor ma-scene" data-word={word} ref={ref} key={word}>
      <svg className="lt-defs" width="0" height="0" aria-hidden="true" focusable="false">
        <filter id="ma-liquid-type-cursor-goo" x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="b" />
          <feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" result="g" />
          <feComposite in="SourceGraphic" in2="g" operator="atop" />
        </filter>
      </svg>
      <div className="ma-scene-meta tl"><span className="ma-index">018 / 018</span><span className="ma-label lt-hide-sm">Melting letters</span></div>
      <div className="ma-scene-meta tr"><span className="lt-temp-dot" aria-hidden="true" /><span className="ma-label lt-temp">wax 21°c · solid</span></div>
      <div className="lt-stage" role="img" aria-label={word}>
        <canvas className="lt-word" aria-hidden="true" />
        <canvas className="lt-drip" aria-hidden="true" />
        <div className="lt-shelf" aria-hidden="true"><span /></div>
        <div className="lt-lamp" aria-hidden="true" />
      </div>
      <div className="lt-foot">
        <p className="lt-cap"><b>Melting letters</b> · <i>{caption}</i></p>
        <div className="lt-ctrl">
          <div className="lt-seg" role="group" aria-label="Word">
            {words.map((w) => <button type="button" data-word={w} aria-pressed={w === word} key={w}>{w}</button>)}
          </div>
          <button type="button" className="lt-heat" aria-pressed="false"><span className="lt-heat-dot" aria-hidden="true" /><span>Heat lamp</span></button>
        </div>
      </div>
    </div>
  );
}
export default MeltingLetters;
