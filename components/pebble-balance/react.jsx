// <PebbleBalance /> — a to-do list stacked as a cairn of Housner rocking stones. Same markup + class names as demo.html so style.css works.
// The rocking physics is the vanilla mount() from script.js (copy it next to this file as ./pebble-balance.js; seed TASKS there or persist your own).
import { useEffect, useRef } from "react";
import mountCairn from "./pebble-balance.js";

export function PebbleBalance() {
  const ref = useRef(null);
  useEffect(() => mountCairn(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-pebble-balance ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 405<span className="pb-long"> — Pebble balance to-do</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-pb-readout>margin —</span></div>
        <div className="pb-card">
          <div className="pb-stage" data-pb-stage>
            <ul className="pb-stones" role="list" aria-label="Today's stones, top first" data-pb-stones />
            <span className="pb-ledge" aria-hidden="true" />
            <span className="ma-label pb-hint" aria-hidden="true">stone = done · rock = knock</span>
          </div>
          <div className="pb-side">
            <p className="pb-eyebrow">Today · <span data-pb-count>5 stones</span></p>
            <h3 className="pb-title">Finish things, <em>they settle.</em></h3>
            <form className="pb-form" data-pb-form>
              <label className="pb-sr" htmlFor="pb-input-x" data-pb-label>New task</label>
              <input className="pb-input" id="pb-input-x" data-pb-input type="text" maxLength={28} placeholder="add a stone…" autoComplete="off" />
              <button type="submit" className="pb-add">Stack it</button>
            </form>
            <div className="pb-state">
              <span className="pb-dot" data-pb-dot aria-hidden="true" /><span data-pb-state>steady</span>
              <button type="button" className="pb-clear" data-pb-clear>Clear done</button>
            </div>
            <div className="pb-later">
              <p className="pb-eyebrow">Later · <span data-pb-later-n>0</span></p>
              <ul className="pb-later-list" role="list" aria-label="Later" data-pb-later />
              <p className="pb-later-empty" data-pb-later-empty>Nothing slid off. Yet.</p>
            </div>
          </div>
          <div className="pb-caption">
            <span className="pb-cap"><b>Cairn</b> · <i>you can carry five things, maybe six</i></span>
            <span className="ma-label pb-keys">↑ ↓ · Enter = done</span>
          </div>
          <p className="pb-live" aria-live="polite" data-pb-live />
        </div>
      </div>
    </div>
  );
}
