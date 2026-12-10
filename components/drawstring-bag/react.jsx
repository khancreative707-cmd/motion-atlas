// <DrawstringBag items={["Linen shirt", "Film camera"]} label="6 packed" onToggle={(open) => save(open)} />
// Same markup + class names as demo.html so style.css works unchanged. The cord, lock, seams and gathers are the
// vanilla mount() from script.js (copy it next to this file as ./drawstring-bag.js); it returns its cleanup.
import { useEffect, useRef } from "react";
import mountBag from "./drawstring-bag.js";

export function DrawstringBag({ items = [], label, title = "Packed?", aside = "Pull the cord.", onToggle }) {
  const ref = useRef(null);
  const cb = useRef(onToggle);
  cb.current = onToggle;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountBag(el);
    const btn = el.querySelector("[data-db-toggle]");
    const mo = new MutationObserver(() => cb.current?.(btn.getAttribute("aria-expanded") === "true"));
    mo.observe(btn, { attributes: true, attributeFilter: ["aria-expanded"] });
    return () => { mo.disconnect(); cleanup(); };
  }, [items.length]);
  return (
    <div ref={ref}>
      <div className="ma-drawstring-bag ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 561<span className="db-long"> — Drawstring bag</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-db-readout>open · {items.length} items</span></div>
        <div className="db-card">
          <div className="db-head">
            <div>
              <p className="db-eyebrow">Weekend · lisbon 14.12</p>
              <h3 className="db-title">{title} <em>{aside}</em></h3>
            </div>
            <p className="db-note">the toggle locks. <em>squeeze it to open.</em></p>
          </div>
          <div className="db-stage" data-db-stage>
            <canvas className="db-canvas" data-db-canvas aria-hidden="true" />
            <ul className="db-list" data-db-list aria-label="Packing list">
              {items.map((t, i) => <li key={i}><span>{t}</span><i>{String(i + 1).padStart(2, "0")}</i></li>)}
            </ul>
            <span className="db-tag" data-db-tag aria-hidden="true">{label ?? `${items.length} packed`}</span>
            <button type="button" className="db-toggle" data-db-toggle aria-expanded="true" aria-label="Cord lock. Pull down to cinch the bag closed; press to open.">
              <span className="db-toggle-in" aria-hidden="true" />
            </button>
          </div>
          <div className="db-caption">
            <span className="db-cap"><b>Drawstring</b> · <i>a collapse you can feel</i></span>
            <span className="ma-label db-keys">drag the toggle · ↓ ↑ · enter</span>
          </div>
          <p className="db-sr" aria-live="polite" data-db-live />
        </div>
      </div>
    </div>
  );
}
