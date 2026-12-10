// <CrankScroll />
// Same markup + class names as demo.html so style.css works unchanged (this wrapper renders the demo's notes; swap in
// your own content inside .cs-paper and mark headings with data-cs-h). The roll physics, crank flywheel and spools are
// the vanilla mount() from script.js — copy it next to this file as ./crank-scroll.js. It returns its cleanup.
import { useEffect, useRef } from "react";
import mountCrankScroll from "./crank-scroll.js";

export function CrankScroll() {
  const ref = useRef(null);
  useEffect(() => mountCrankScroll(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-crank-scroll ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 325<span className="cs-long"> — Crank scroll</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-cs-meta>1 turn = 88 px</span></div>
      
        <div className="cs-card">
          <div className="cs-side">
            <div className="cs-head">
              <p className="cs-eyebrow">Release notes · v4.2</p>
              <h3 className="cs-title">Read it <em>by the turn.</em></h3>
            </div>
            <div className="cs-mech">
              <svg className="cs-svg" viewBox="0 0 170 330" aria-hidden="true">
                <rect className="cs-plate" x="5" y="5" width="160" height="320" rx="22" />
                <g data-cs-layer />
              </svg>
              <span className="cs-hit" data-cs-crank role="slider" tabIndex={0} aria-label="Crank: turn clockwise to scroll the notes" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-valuetext="0% read" />
            </div>
            <div className="cs-progress">
              <p className="cs-pct"><span data-cs-pct>00</span><small>% read</small></p>
              <p className="cs-sec ma-index" data-cs-sec>1 of 5 · the short version</p>
            </div>
          </div>
      
          <div className="cs-reader">
            <span className="cs-spool cs-spool-top" aria-hidden="true" />
            <div className="cs-window" data-cs-window tabIndex={0} role="document" aria-label="Release notes, scroll with the crank, arrow keys or the wheel">
              <article className="cs-paper" data-cs-paper>
                <p className="cs-p-date">10.12.26 · build 4.2.0</p>
                <h4 data-cs-h>The short version</h4>
                <p>Sync is twice as fast on flaky networks, offline edits stop arguing with each other, and the editor finally remembers where you were. Nothing you rely on moved.</p>
                <p>If you read nothing else: update, restart once, carry on.</p>
                <h4 data-cs-h>Sync, rebuilt</h4>
                <p>We replaced the polling loop with a single long-lived stream. On a train between towers, changes now arrive in one piece instead of five. Conflict resolution happens per paragraph, not per document, so two people fixing two typos no longer produce a third version.</p>
                <figure className="cs-fig"><img data-cs-img alt="Brutalist building at blue hour" width="480" height="300" loading="lazy" decoding="async" /><figcaption className="ma-index">fig. 2 · the new sync stream, artist's impression</figcaption></figure>
                <h4 data-cs-h>The editor remembers</h4>
                <p>Close a note mid-sentence and come back next week: the caret, the scroll position and the undo history are where you left them. Undo now survives restarts, up to two hundred steps.</p>
                <p>Paste from a spreadsheet keeps the table. Paste from a website keeps the words and politely drops the fonts.</p>
                <h4 data-cs-h>Smaller things</h4>
                <p>Dark mode follows the sun if you ask it to. Exports name themselves after the note instead of "Untitled (14)". The search box ignores accents, so cafe finds café. Keyboard focus is always visible now; we're sorry it ever wasn't.</p>
                <p>Notifications batch into a single digest at the hour you choose instead of arriving like popcorn.</p>
                <h4 data-cs-h>Thanks</h4>
                <p>To the 312 people who sent crash logs, and the one person who sent a hand-drawn diagram of the bug. It was correct. It is framed.</p>
                <p className="cs-end">— end of roll —</p>
              </article>
            </div>
            <span className="cs-spool cs-spool-bot" aria-hidden="true" />
          </div>
      
          <div className="cs-caption">
            <span className="cs-cap"><b>Crank scroll</b> · <i>the roll gets faster as it gets fatter</i></span>
            <span className="ma-label cs-keys">turn the crank · wheel · ↑ ↓</span>
          </div>
          <p className="cs-sr" aria-live="polite" data-cs-live />
        </div>
      </div>
    </div>
  );
}
