// <SourdoughRise apiRef={ref} />  — ref.current.feed() when today's habit is logged, .nextDay() at midnight.
// Same markup + class names as demo.html so style.css works unchanged. The starter physics are the vanilla mount() from
// script.js (copy it next to this file as ./sourdough-rise.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountSourdough from "./sourdough-rise.js";

export function SourdoughRise({ apiRef }) {
  const ref = useRef(null);
  useEffect(() => {
    const cleanup = mountSourdough(ref.current);
    if (apiRef) apiRef.current = ref.current.querySelector(".ma-sourdough-rise").sourdough;
    return () => { if (apiRef) apiRef.current = null; cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-sourdough-rise ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 483<span className="sr-long"> — Sourdough rise</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sr-readout>×1.00 · resting</span></div>
      
        <div className="sr-card">
          <div className="sr-copy">
            <p className="sr-eyebrow">Habit · write 200 words a day</p>
            <h3 className="sr-title">Keep the <em>starter alive.</em></h3>
            <div className="sr-streak"><b data-sr-streak>11</b><span>day streak<br /><i data-sr-sub>not fed today</i></span></div>
            <ol className="sr-days" data-sr-days aria-label="Last 14 days" />
            <dl className="sr-rows">
              <div><dt>Best</dt><dd data-sr-best>14 days · ×1.96</dd></div>
              <div><dt>Rise today</dt><dd data-sr-rise>—</dd></div>
            </dl>
            <div className="sr-actions">
              <button type="button" className="sr-feed" data-sr-feed>Feed today</button>
              <button type="button" className="sr-next" data-sr-next>Skip to tomorrow</button>
            </div>
          </div>
          <div className="sr-rig" data-sr-rig>
            <canvas className="sr-canvas" data-sr-canvas role="img" aria-label="A jar of sourdough starter; its height shows the streak" />
          </div>
          <div className="sr-caption">
            <span className="sr-cap"><b>Starter</b> · <i>a streak that smells faintly of vinegar</i></span>
            <span className="ma-label sr-keys">1 day ≈ 6 s here · tap the jar to knock it</span>
          </div>
          <p className="sr-sr" aria-live="polite" data-sr-live />
        </div>
      </div>
    </div>
  );
}
export default SourdoughRise;
