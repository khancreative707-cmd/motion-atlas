// React: <SpacingScale /> — same markup and class names as demo.html; style.css does the rest.
import { useState } from "react";

const SCALE = [["0-5", 2], ["1", 4], ["2", 8], ["3", 12], ["4", 16], ["5", 20], ["6", 24], ["8", 32], ["10", 40], ["12", 48], ["16", 64], ["20", 80], ["24", 96], ["32", 128]];

export function SpacingScale() {
  const [active, setActive] = useState("4");
  const px = SCALE.find(([t]) => t === active)[1];
  return (
    <div className="ma-spacing-scale" style={{ "--ma-spacing-scale-active": `var(--ma-space-${active})` }}>
      <div className="mss-ruler-panel">
        <ul className="mss-list" role="listbox" aria-label="Spacing tokens">
          {SCALE.map(([t, v]) => (
            <li key={t} role="option" aria-selected={t === active} tabIndex={t === active ? 0 : -1}
              className={`mss-row${t === active ? " is-active" : ""}`} style={{ "--s": `var(--ma-space-${t})` }}
              onPointerEnter={() => setActive(t)} onClick={() => setActive(t)}>
              <span className="mss-name">space-{t.replace("-", ".")}</span>
              <span className="mss-track"><span className="mss-bar" /></span>
              <span className="mss-px"><b>{v}</b><span>px</span> <em>{v / 16}rem</em></span>
            </li>
          ))}
        </ul>
      </div>
      <aside className="mss-preview" aria-live="polite">
        <div className="mss-preview-head"><span className="mss-k">In use</span><code className="mss-token">--ma-space-{active}</code></div>
        <div className="mss-demo-card"><div className="mss-pad"><div className="mss-content"><span className="mss-avatar" /><span className="mss-lines"><span /><span /></span></div></div><span className="mss-label">padding</span></div>
        <div className="mss-gap-demo"><span className="mss-pill">Cancel</span><span className="mss-gap" /><span className="mss-pill mss-pill-brand">Continue</span></div>
        <div className="mss-stack" aria-hidden="true"><span /><span /><span /></div>
        <p className="mss-value"><b>{px}px</b> <span>· {px / 4} × 4px grid units</span></p>
      </aside>
    </div>
  );
}
