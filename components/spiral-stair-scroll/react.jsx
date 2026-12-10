// <SpiralStairScroll onLanding={({ index, title }) => track(title)} />
// Same markup + class names as demo.html so style.css works unchanged. The stair renderer and springs are the vanilla
// mount() from script.js (copy it next to this file as ./spiral-stair-scroll.js, with ../../js/core.js as ./core.js);
// it reads the article inside [data-st-view] and its [data-st-sec] sections. Swap the article for your own content.
import { useEffect, useRef } from "react";
import mountStair from "./spiral-stair-scroll.js";

export function SpiralStairScroll({ onLanding }) {
  const ref = useRef(null);
  const cb = useRef(onLanding);
  cb.current = onLanding;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountStair(el);
    const host = el.querySelector(".ma-spiral-stair-scroll");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("ss:landing", fn);
    return () => { host.removeEventListener("ss:landing", fn); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-spiral-stair-scroll ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 604<span className="st-long"> — Spiral stair scroll</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-st-meta>step 00 / 24</span></div>
        <div className="st-card">
          <div className="st-stair">
            <canvas className="st-canvas" data-st-canvas aria-hidden="true" />
            <nav className="st-landings" aria-label="Landings" data-st-nav />
          </div>
          <div className="st-read">
            <p className="st-eyebrow">Field guide · 6 min read</p>
            <div className="st-view" data-st-view tabIndex={0} role="region" aria-label="Article: a short guide to spiral stairs">
              <article className="st-article">
                <h3 className="st-title">A short guide <em>to going round in circles.</em></h3>
                <section data-st-sec="Treads"><h4>01 · Treads</h4><p>A spiral stair is a promise kept in wedges. Each tread is narrow at the post and generous at the rail, so you climb on the outside and the stair does the arithmetic. The going should be at least 220 mm where your foot actually lands, which is rarely where the architect drew it.</p><p>Count them on the way up. Everyone does. Twelve to a turn is polite; fourteen is ambitious; nine is a ladder with a good lawyer.</p></section>
                <section data-st-sec="Risers"><h4>02 · Risers</h4><p>The riser is the height you pay per step. Keep it under 220 mm and the same all the way up: the body forgives a steep stair long before it forgives an uneven one. One rogue riser and every guest trips in exactly the same place, forever.</p><p>Open risers look lighter and let light fall through, which is lovely until someone drops their keys.</p></section>
                <section data-st-sec="The newel"><h4>03 · The newel</h4><p>Everything hangs off the central post. It carries the treads, the turn, and most of the drama. A good newel is boring to look at and impossible to fault; a bad one hums when the neighbour walks up.</p><p>Steel, oak or poured concrete, the rule is the same: plumb, solid, and never the place to save money.</p></section>
                <section data-st-sec="Landings"><h4>04 · Landings</h4><p>A landing is a sentence break. It lets you stop, turn, look back at how far you came and decide whether the next floor is worth it. Long stairs without landings are run-on sentences with handrails.</p><p>Put one wherever the view changes. Put a plant on it if you must.</p></section>
                <section data-st-sec="Going down"><h4>05 · Going down</h4><p>Descending is where the design is tested. You look down the well, your hand finds the rail, and the stair either reassures you or it doesn't. The best ones you never think about. You arrive, a little dizzy, exactly where you meant to be.</p><p>That's the guide. You climbed twenty-four steps to read it. The view is better from here.</p></section>
              </article>
            </div>
          </div>
          <div className="st-caption">
            <span className="st-cap"><b>Spiral stair</b> · <i>progress, with a handrail</i></span>
            <span className="ma-label st-keys">scroll · drag the stair · pick a landing</span>
          </div>
          <p className="st-sr" aria-live="polite" data-st-live />
        </div>
      </div>
    </div>
  );
}
