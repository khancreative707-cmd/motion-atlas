// React: <GooeyMenu items={[{label, icon, onClick}]} />  (style.css classes; filter defs included)
import { useState } from "react";

export function GooeyMenu({ items }) {
  const [open, setOpen] = useState(false);
  const cls = (i) => `mgb-m${i}`;
  return (
    <div className="ma-gooey-blobs" style={{ minHeight: 260, display: "block", position: "relative" }}>
      <svg className="mgb-defs" width="0" height="0" aria-hidden="true">
        <filter id="ma-gooey-blobs-goo"><feGaussianBlur in="SourceGraphic" stdDeviation="10" result="b" />
          <feColorMatrix in="b" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="g" />
          <feComposite in="SourceGraphic" in2="g" operator="atop" /></filter>
      </svg>
      <div className={`mgb-menu${open ? " is-open" : ""}`} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
        <div className="mgb-menu-goo" aria-hidden="true">{items.map((_, i) => <i key={i} className={cls(i)} />)}<i className="mgb-mfab" /></div>
        <div className="mgb-menu-ui">
          {items.map((it, i) => (
            <button key={it.label} type="button" className={`mgb-item ${cls(i)}`} aria-label={it.label} tabIndex={open ? 0 : -1}
              onClick={() => { setOpen(false); it.onClick?.(); }}>{it.icon}</button>
          ))}
          <button type="button" className="mgb-fab" aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
      </div>
    </div>
  );
}
