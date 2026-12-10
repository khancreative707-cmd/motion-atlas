// <TableclothPull notes={[{ who: "Mira", what: "liked your board", when: "2m" }]} pinned={[{ label: "Invoice 0213", kind: "plate" }]} onClear={({ kept, lost }) => apply(kept, lost)} />
// Same markup + class names as demo.html so style.css works unchanged. The cloth chain and dish friction are the
// vanilla mount() from script.js (copy it next to this file as ./tablecloth-pull.js); it returns its cleanup.
import { useEffect, useRef } from "react";
import mountCloth from "./tablecloth-pull.js";

export function TableclothPull({ notes = [], pinned = [], onClear }) {
  const ref = useRef(null);
  const cb = useRef(onClear);
  cb.current = onClear;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountCloth(el);
    const h = (e) => cb.current?.(e.detail);
    el.addEventListener("tc:clear", h);
    return () => { el.removeEventListener("tc:clear", h); cleanup(); };
  }, [notes.length, pinned.length]);
  return (
    <div ref={ref}>
      <div className="ma-tablecloth-pull ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 566<span className="tc-long"> — Tablecloth pull</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-tc-readout>{notes.length} notifications · {pinned.length} pinned</span></div>
        <div className="tc-card">
          <div className="tc-head">
            <div>
              <p className="tc-eyebrow">Notifications · today</p>
              <h3 className="tc-title">Clear the table. <em>Mind the plates.</em></h3>
            </div>
            <div className="tc-actions">
              <button type="button" className="tc-btn tc-go" data-tc-clear>Clear all</button>
              <button type="button" className="tc-btn" data-tc-lay disabled>Lay the table</button>
            </div>
          </div>
          <div className="tc-table" data-tc-table>
            <canvas className="tc-canvas" data-tc-canvas aria-hidden="true" />
            <ul className="tc-notes" data-tc-notes aria-label="Notifications">
              {notes.map((n, i) => <li key={i}><b>{n.who}</b> {n.what} <i>{n.when}</i></li>)}
            </ul>
            <ul className="tc-pins" data-tc-pins aria-label="Pinned">
              {pinned.map((p, i) => <li key={i} data-kind={p.kind || "plate"}>{p.label}</li>)}
            </ul>
            <p className="tc-empty" aria-hidden="true">table’s clear. <em>suspiciously.</em></p>
            <button type="button" className="tc-tab" data-tc-tab aria-label="Tablecloth edge. Drag right: whip it fast to clear notifications and keep pinned items, pull slowly and everything comes off."><span aria-hidden="true">pull</span></button>
          </div>
          <div className="tc-caption">
            <span className="tc-cap"><b>Tablecloth</b> · <i>fast keeps the plates, slow loses them</i></span>
            <span className="ma-label tc-keys">whip the tab · enter</span>
          </div>
          <p className="tc-sr" aria-live="polite" data-tc-live />
        </div>
      </div>
    </div>
  );
}
