// React: <SpacingScale /> — same markup and class names as demo.html; style.css does the rest.
// --k (ruler magnification) defaults to 2.3; measure .mss-scale with a ResizeObserver if you want it to fit exactly (see script.js).
import { useState } from "react";

const SCALE = [["0-5", 2], ["1", 4], ["2", 8], ["3", 12], ["4", 16], ["5", 20], ["6", 24], ["8", 32], ["10", 40], ["12", 48], ["16", 64], ["20", 80], ["24", 96], ["32", 128]];

export function SpacingScale() {
  const [active, setActive] = useState("4");
  const px = SCALE.find(([t]) => t === active)[1];
  const onKey = (e) => {
    const i = SCALE.findIndex(([t]) => t === active);
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); setActive(SCALE[Math.max(0, Math.min(SCALE.length - 1, i + d))][0]); }
  };
  return (
    <div className="ma-spacing-scale ma-scene" style={{ "--ma-spacing-scale-active": `var(--ma-space-${active})` }}>
      <div className="ma-scene-meta bl"><span className="ma-label">Active</span><code className="ma-index mss-token">--ma-space-{active}</code></div>
      <div className="mss-left">
        <p className="ma-label mss-kicker">Index · 14 steps · no 13px, ever</p>
        <h3 className="mss-title">Everything lands on <em>a</em> <span className="ma-hl">4px grid.</span></h3>
        <p className="mss-value" aria-live="polite"><b className="mss-value-px">{px}px</b><span>{px / 4} × 4px grid unit{px === 4 ? "" : "s"}</span></p>
        <aside className="mss-preview" aria-label="Preview of the active spacing token">
          <div className="mss-demo-card">
            <div className="mss-pad">
              <div className="mss-content">
                <img className="mss-thumb" src="/assets/img/forest-sm.webp" width="480" height="267" alt="" loading="lazy" decoding="async" />
                <span className="mss-copy"><b>Misty pines</b><i>dawn, allegedly</i></span>
              </div>
            </div>
            <span className="mss-label mss-label-pad">padding</span>
          </div>
          <div className="mss-gap-demo">
            <span className="mss-pill">Later</span><span className="mss-gap" aria-hidden="true" /><span className="mss-pill mss-pill-brand">Book it</span>
            <span className="mss-label mss-label-gap">gap</span>
          </div>
        </aside>
      </div>
      <div className="mss-ruler-panel">
        <ul className="mss-list" role="listbox" aria-label="Spacing tokens" aria-activedescendant={`mss-${active}`} onKeyDown={onKey}>
          {SCALE.map(([t, v]) => (
            <li key={t} id={`mss-${t}`} role="option" aria-selected={t === active} tabIndex={t === active ? 0 : -1}
              className={`mss-row${t === active ? " is-active" : ""}`} style={{ "--s": `var(--ma-space-${t})` }}
              onPointerEnter={() => setActive(t)} onClick={() => setActive(t)}>
              <span className="mss-name">space-{t.replace("-", ".")}</span>
              <span className="mss-track"><span className="mss-bar" /></span>
              <span className="mss-px"><b>{v}</b><span>px</span> <em>{v / 16}rem</em></span>
            </li>
          ))}
        </ul>
        <p className="mss-foot"><b>Ruler</b> · <i>bars drawn true to scale, then magnified</i></p>
      </div>
    </div>
  );
}
