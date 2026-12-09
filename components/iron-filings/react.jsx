// React: <IronFilings /> — wraps the vanilla module (copy script.js as iron-filings.js and js/core.js as core.js, fix the import path).
// Any button inside with data-if-pole becomes a magnet; data-if-primary is where the field rests.
import { useEffect, useRef } from "react";
import mountIronFilings from "./iron-filings.js";

export function IronFilings({ title = "Make the whole page", ctas = [["start", "Start building"], ["demo", "Book a demo"]] }) {
  const ref = useRef(null);
  useEffect(() => mountIronFilings(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-iron-filings ma-scene">
        <canvas className="if-canvas" aria-hidden="true" />
        <div className="if-ui">
          <header className="if-nav" data-if-block="">
            <span className="if-logo"><span className="if-logo-mark" aria-hidden="true" />fieldnotes</span>
            <nav className="if-links" aria-label="Demo navigation">
              <button type="button" className="if-link" data-if-pole="docs" data-if-label="docs">Docs</button>
              <button type="button" className="if-link" data-if-pole="pricing" data-if-label="pricing">Pricing</button>
            </nav>
          </header>
          <div className="if-hero">
            <p className="if-eyebrow" data-if-block="">Fig. 07 — Magnetic field UI</p>
            <h3 className="if-title" data-if-block="">{title} <em>point</em> at&nbsp;the&nbsp;thing.</h3>
            <p className="if-lede" data-if-block="">Every button is a magnet. Hover one and the filings swing round to face it.</p>
            <div className="if-ctas">
              {ctas.map(([id, label], i) => (
                <button key={id} type="button" className={`if-btn ${i === 0 ? "if-btn-primary" : "if-btn-ghost"}`} data-if-pole={id} data-if-label={label.toLowerCase()} {...(i === 0 ? { "data-if-primary": "" } : {})}>
                  {label}{i === 0 && <span className="if-arrow" aria-hidden="true"> →</span>}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="if-help" data-if-pole="help" data-if-label="help" aria-label="Help">?</button>
        </div>
        <div className="ma-scene-meta bl if-cap" aria-hidden="true"><span><b>Iron filings</b> · <i>tap the paper to shake them</i></span></div>
        <div className="ma-scene-meta br" aria-hidden="true"><span className="ma-label if-readout"><span className="if-dot" /><span data-if-readout>pole · start</span></span></div>
        <p className="if-sr" aria-live="polite" data-if-live="" />
      </div>
    </div>
  );
}
