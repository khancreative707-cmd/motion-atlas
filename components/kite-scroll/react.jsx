// <KiteScroll /> — reading progress as a kite on a line. Same markup + class names as demo.html so style.css works.
// The wind/line simulation is the vanilla mount() from script.js (copy it next to this file as ./kite-scroll.js);
// put your own article sections (data-ks-chapter) inside the .ks-read scroller.
import { useEffect, useRef } from "react";
import mountKite from "./kite-scroll.js";

export function KiteScroll() {
  const ref = useRef(null);
  useEffect(() => mountKite(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-kite-scroll ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 406<span className="ks-long"> — Kite reading progress</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ks-readout>0% · 12 m</span></div>
      
        <div className="ks-card">
          <div className="ks-sky" data-ks-sky>
            <canvas className="ks-canvas" data-ks-canvas aria-hidden="true" />
            <div className="ks-flags" data-ks-flags />
            <span className="ma-label ks-wind" aria-hidden="true" data-ks-wind>wind 12 km/h →</span>
          </div>
          <article className="ks-read" tabIndex={0} aria-label="Article: Reading the wind" data-ks-read>
            <p className="ks-eyebrow">Field notes · 6 min read</p>
            <h3 className="ks-title">Reading <em>the wind.</em></h3>
            <section data-ks-chapter="Launch">
              <h4>01 · Launch</h4>
              <p>Stand with your back to the wind and let the kite go from a friend’s hands, not your own. A kite does not want to rise; it wants to be pushed, and the push has to come from behind you.</p>
              <p>Pay out line slowly. If the kite dives, you gave it too much too soon. If it hangs there, nose up, you gave it too little and it is waiting for you to make a decision.</p>
            </section>
            <section data-ks-chapter="Climb">
              <h4>02 · Climb</h4>
              <p>Every metre of line is a metre of sag. Near the ground the wind is tired and lumpy; higher up it is steadier, which is why a kite that struggles at twenty metres often flies itself at sixty.</p>
              <p>Watch the line, not the kite. A line that bows downwind is carrying the wind’s weight. A line that goes slack means a lull is coming, and the kite will feel it a second later.</p>
            </section>
            <section data-ks-chapter="Gusts">
              <h4>03 · Gusts</h4>
              <p>Gusts arrive in a hurry and leave politely. When one hits, the kite surges and climbs toward the edge of the wind window; do nothing. Pulling now only steals the height the gust just gave you.</p>
              <p>In the lull after it, take two quick steps back. You are making your own wind, briefly, and that is often all it needs.</p>
            </section>
            <section data-ks-chapter="Land">
              <h4>04 · Land</h4>
              <p>Reel in while walking toward the kite, so the line never takes the full load. Let it come down to the side of the window where the pull is weakest, and catch it, do not let it land.</p>
              <p>Then wind the line properly, evenly, under a little tension. Tomorrow’s launch starts here.</p>
            </section>
            <p className="ks-end">— end · thanks for staying up there</p>
          </article>
          <div className="ks-caption">
            <span className="ks-cap"><b>Kite</b> · <i>the further you read, the more line you give it</i></span>
            <span className="ma-label ks-chap" data-ks-chap>01 / 04 · Launch</span>
          </div>
          <p className="ks-live" aria-live="polite" data-ks-live />
        </div>
      </div>
    </div>
  );
}
