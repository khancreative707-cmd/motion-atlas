// <HoneyDripText lead="Good things" honey="take time." />
// Same markup + class names as demo.html so style.css works unchanged. The drip physics are the vanilla mount() from
// script.js (copy it next to this file as ./honey-drip-text.js); it splits the honey word into letters and restores it on cleanup.
import { useEffect, useRef } from "react";
import mountHoneyDrip from "./honey-drip-text.js";

export function HoneyDripText({ lead = "Good things", honey = "take time.", eyebrow = "Raw · cold-pressed · batch 12", sub = "Wildflower honey from one hillside, jarred when it's ready and not a minute before." }) {
  const ref = useRef(null);
  useEffect(() => mountHoneyDrip(ref.current), [honey]);
  return (
    <div ref={ref}>
      <div className="ma-honey-drip-text ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 282<span className="hd-long"> — Honey drip text</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-hd-readout>η 60 Pa·s · 0 drops</span></div>
        <div className="hd-card" data-hd-card>
          <p className="hd-eyebrow">{eyebrow}</p>
          <h3 className="hd-title">{lead} <span className="hd-honey" data-hd-honey tabIndex={0} role="button" aria-roledescription="honey lettering" aria-label={`${honey} — Enter adds a dollop of honey, arrow keys pick the letter`} key={honey}>{honey}</span></h3>
          <div className="hd-foot">
            <p className="hd-sub">{sub}</p>
            <div className="hd-actions">
              <button type="button" className="hd-warm" data-hd-warm aria-pressed="false">Warm it up</button>
              <span className="ma-label hd-keys">hover to warm · tap a letter · pull a drip</span>
            </div>
          </div>
          <canvas className="hd-canvas" data-hd-canvas aria-hidden="true" />
          <div className="hd-caption">
            <span className="hd-cap"><b>Honey</b> · <i>viscosity is a personality</i></span>
            <span className="ma-label" data-hd-count>0 drops</span>
          </div>
          <p className="hd-sr" aria-live="polite" data-hd-live />
        </div>
      </div>
    </div>
  );
}
export default HoneyDripText;
