// <JellyfishNav /> — a floating section menu carried on a swimming jellyfish's oral arms. Same markup + class names as demo.html.
// The jet-propulsion + verlet tentacle simulation is the vanilla mount() from script.js (copy it next to this file as ./jellyfish-nav.js; edit ITEMS there).
import { useEffect, useRef } from "react";
import mountJellyfish from "./jellyfish-nav.js";

export function JellyfishNav() {
  const ref = useRef(null);
  useEffect(() => mountJellyfish(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-jellyfish-nav ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 409<span className="jn-long"> — Jellyfish nav</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-jn-readout>swimming</span></div>
      
        <div className="jn-card">
          <div className="jn-water" data-jn-water>
            <canvas className="jn-canvas" data-jn-canvas aria-hidden="true" />
            <nav className="jn-nav" aria-label="Sections"><ul className="jn-items" role="list" data-jn-items /></nav>
            <div className="jn-page">
              <p className="jn-eyebrow" data-jn-eyebrow>01 · Home</p>
              <p className="jn-title" data-jn-title>A studio <em>under the surface.</em></p>
              <p className="jn-blurb" data-jn-blurb>We make quiet, careful things for loud companies.</p>
            </div>
            <span className="ma-label jn-hint" aria-hidden="true">come closer · it waits</span>
          </div>
          <div className="jn-caption">
            <span className="jn-cap"><b>Menu</b> · <i>it swims until you need it</i></span>
            <span className="ma-label jn-keys">Tab · ← → · Enter</span>
          </div>
          <p className="jn-live" aria-live="polite" data-jn-live />
        </div>
      </div>
    </div>
  );
}
