// <InkCommands onCommand={(name) => console.log(name)} />
// React wrapper for Ink Commands. Same markup and class names as demo.html, so style.css applies as-is.
// The ink engine + recognizer live in script.js / recognizer.js (vanilla, no deps); copy both next to this file
// along with core.js. To wire your own actions, edit act() in script.js or call recognize() from recognizer.js directly:
//   import { recognize } from "./recognizer.js";  recognize(points) -> { name: "circle"|"check"|"zigzag"|"arrow"|null, score }
import { useEffect, useRef } from "react";
import mount from "./script.js";

const GLYPHS = [
  { cmd: "circle", label: "Search", hint: "a circle", d: "M16 5c6.5 0 11 4.4 11 10.6S22.3 27 15.6 27 5 22 5 15.8C5 10 9 6.3 13.6 5.6" },
  { cmd: "check", label: "Done", hint: "a check", d: "M5 17.5l7.5 7.5L27 7" },
  { cmd: "zigzag", label: "Undo", hint: "a zigzag", d: "M4 22l6-12 6 12 6-12 6 12" },
  { cmd: "arrow", label: "Next", hint: "an arrow", d: "M4 16h23m-7-7 7 7-7 7" },
];

export function InkCommands({ title = "Don’t click.", word = "Write", onCommand }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mount(el);
    const obs = new MutationObserver(() => {
      const t = el.querySelector(".gg-read")?.textContent || "";
      const m = t.match(/(circle|check|zigzag|arrow)/i);
      if (m && onCommand) onCommand(m[1].toLowerCase());
    });
    obs.observe(el.querySelector(".gg-read"), { childList: true, subtree: true, characterData: true });
    return () => { obs.disconnect(); cleanup(); };
  }, [onCommand]);

  return (
    <div className="ma-gesture-glyphs ma-scene" ref={ref}>
      <canvas className="gg-ink" aria-hidden="true" />
      <div className="ma-scene-meta tl"><span className="ma-index">016 / 018</span><span className="ma-label gg-hide-sm">Ink commands</span></div>
      <div className="ma-scene-meta tr"><span className="gg-pen" aria-hidden="true" /><span className="ma-label gg-hint">Draw anywhere</span></div>
      <div className="gg-wrap">
        <section className="gg-intro">
          <p className="gg-eyebrow">Original — Gestures</p>
          <h3 className="gg-title">{title}<br /><em>{word}</em> it.</h3>
          <p className="gg-lede">Four glyphs, drawn anywhere, run the commands. Anything else gets a polite shrug and evaporates.</p>
          <div className="gg-legend" role="group" aria-label="Commands (keyboard alternative to drawing)">
            {GLYPHS.map((g) => (
              <button type="button" data-cmd={g.cmd} key={g.cmd}>
                <svg viewBox="0 0 32 32" aria-hidden="true"><path d={g.d} /></svg>
                <span><b>{g.label}</b><i>{g.hint}</i></span>
              </button>
            ))}
          </div>
        </section>
        <section className="gg-app" aria-label="Today — task list">
          <header className="gg-head">
            <div className="gg-search" aria-hidden="true">
              <svg viewBox="0 0 20 20"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M13 13l4 4" /></svg>
              <span className="gg-q" /><span className="gg-caret" /><span className="gg-ph">Search</span>
            </div>
            <span className="gg-hist ma-label">history <b>0</b></span>
          </header>
          <p className="gg-day"><span>Today</span><em>thu, 10.12.26</em><span className="gg-count ma-label">4 open</span></p>
          <ol className="gg-list" />
          <footer className="gg-foot"><span className="gg-dot" /><span className="gg-read">waiting for ink</span></footer>
        </section>
      </div>
      <p className="gg-live" aria-live="polite" />
    </div>
  );
}
export default InkCommands;
