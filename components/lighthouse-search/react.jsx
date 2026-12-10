// <LighthouseSearch items={[{ title, tag, date, keywords }]} period={9} onPick={({ id, title }) => …} />
// Renders the same markup as demo.html (style.css works unchanged); the beam, phosphor charge, combobox keys,
// parking, offscreen pause and cleanup live in this folder's script.js — copy it beside this file and point its
// "../../js/core.js" import at your copy of core.js.
import { useEffect, useRef } from "react";
import mount from "./script.js";

export default function LighthouseSearch({ items, period = 9, onPick, title = "Find it", aside = "in the dark." }) {
  const ref = useRef(null);
  const cb = useRef(onPick); cb.current = onPick;
  useEffect(() => {
    const cleanup = mount(ref.current);
    const host = ref.current.querySelector(".ma-lighthouse-search");
    const fn = (e) => cb.current && cb.current(e.detail);
    host.addEventListener("lh:pick", fn);
    return () => { host.removeEventListener("lh:pick", fn); cleanup(); };
  }, [items, period]);
  return (
    <div ref={ref}>
      <div className="ma-lighthouse-search ma-scene" data-period={period}>
        <div className="lh-sea">
          <canvas className="lh-beam" aria-hidden="true" />
          <aside className="lh-side">
            <p className="lh-eyebrow">Library · {items.length} files</p>
            <h3 className="lh-title">{title} <em>{aside}</em></h3>
            <label className="lh-field">
              <input type="text" className="lh-input" placeholder="Search files…" autoComplete="off" spellCheck={false} role="combobox" aria-expanded="true" aria-autocomplete="list" aria-label="Search files" />
              <span className="lh-count" data-lh-count>{items.length}</span>
            </label>
            <svg className="lh-tower" viewBox="0 0 120 220" aria-hidden="true">
              <path d="M44 214 L52 74 H68 L76 214 Z" className="lh-body" />
              <path d="M40 74 H80 M42 74 V68 H78 V74" className="lh-gal" />
              <rect x="50" y="46" width="20" height="22" rx="1.5" className="lh-room" />
              <path d="M47 46 L60 33 L73 46 Z M60 33 V27" className="lh-roof" />
              <circle cx="60" cy="57" r="3.2" className="lh-lamp" />
            </svg>
          </aside>
          <ul className="lh-list" role="listbox" aria-label="Files">
            {items.map((it, i) => (
              <li key={it.title} className="lh-row" role="option" aria-selected="false" data-k={it.keywords || ""}>
                <span className="lh-i">{String(i + 1).padStart(2, "0")}</span><span className="lh-t">{it.title}</span>
                <span className="lh-lead" aria-hidden="true" /><span className="lh-tag">{it.tag}</span><span className="lh-d">{it.date}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="lh-foot"><span className="lh-status" data-lh-status /></div>
        <span data-lh-hint hidden />
        <p className="lh-sr" aria-live="polite" data-lh-live />
      </div>
    </div>
  );
}
