// <StickyNotePeel notes={[{ text: "Call the framer", meta: "before fri", tone: "lime" }]} onDone={({ text }) => complete(text)} />
// Same markup + class names as demo.html so style.css works unchanged. The peel, glue strands and flutter are the
// vanilla mount() from script.js (copy it next to this file as ./sticky-note-peel.js). It returns its cleanup.
import { useEffect, useRef } from "react";
import mountStickyNotes from "./sticky-note-peel.js";

const DEFAULT = [
  { text: "Call the framer about the oak edge", meta: "before fri", tone: "lime" },
  { text: "Return the long take", meta: "due 24.12", tone: "cream" },
  { text: "Water the fern. Properly this time.", meta: "every 3 days", tone: "ash" },
];

export function StickyNotePeel({ notes = DEFAULT, onDone }) {
  const ref = useRef(null);
  const cb = useRef(onDone);
  cb.current = onDone;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountStickyNotes(el);
    const h = (e) => cb.current?.(e.detail);
    el.addEventListener("sp:done", h);
    return () => { el.removeEventListener("sp:done", h); cleanup(); };
  }, [notes]);
  return (
    <div ref={ref}>
      <div className="ma-sticky-note-peel ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 247<span className="sp-long"> — Sticky-note peel</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-sp-readout>{notes.length} to do</span></div>
        <div className="sp-card">
          <div className="sp-head">
            <div>
              <p className="sp-eyebrow">Today · desk</p>
              <h3 className="sp-title">Done? <em>Peel it off.</em></h3>
            </div>
            <button type="button" className="sp-btn" data-sp-undo disabled>Stick it back</button>
          </div>
          <ul className="sp-board" data-sp-board aria-label="To-do notes. Peel a note off from its bottom edge to mark it done.">
            {notes.map((n, i) => (
              <li key={i} className="sp-slot" data-tone={n.tone}>
                <div className="sp-note" role="button" tabIndex={0} data-sp-note><span className="sp-txt">{n.text}</span><span className="sp-meta">{n.meta}</span></div>
              </li>
            ))}
          </ul>
          <p className="sp-empty" data-sp-empty>clear desk. <em>suspicious.</em></p>
          <div className="sp-caption">
            <span className="sp-cap"><b>Sticky note</b> · <i>the original swipe to dismiss</i></span>
            <span className="ma-label sp-keys">drag up from the bottom · enter</span>
          </div>
          <p className="sp-sr" aria-live="polite" data-sp-live />
        </div>
      </div>
    </div>
  );
}
