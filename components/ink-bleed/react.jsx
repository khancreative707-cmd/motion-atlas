// React: <InkBleed /> — wraps the vanilla simulation (copy script.js next to this file as ink-bleed.js and js/core.js as core.js,
// then change its import to "./core.js"). Same class names, so style.css works unchanged.
import { useEffect, useRef } from "react";
import mountInkBleed from "./ink-bleed.js";

export function InkBleed({ children = <>Ink remembers every <em>hesitation</em>.</>, paper = "cotton", caption = "it bleeds where you linger" }) {
  const ref = useRef(null);
  useEffect(() => mountInkBleed(ref.current), [paper]);
  return (
    <div ref={ref}>
      <div className="ma-ink-bleed ma-scene" data-paper={paper}>
        <div className="ma-scene-meta tl" aria-hidden="true"><span className="ma-index">001 / 018</span><span className="ma-label">Atlas original · wet ink</span></div>
        <div className="ma-scene-meta tr" aria-hidden="true"><span className="ib-live" /><span className="ma-label" data-ib-read>dry · 00%</span></div>
        <article className="ib-sheet">
          <canvas className="ib-fibres" aria-hidden="true" />
          <header className="ib-head">
            <span className="ib-eyebrow">Fig. 01 — iron gall on <span data-ib-papername>cotton rag, 300gsm</span></span>
            <span className="ib-folio">p. 001</span>
          </header>
          <div className="ib-type">
            <h3 className="ib-headline">{children}</h3>
            <canvas className="ib-ink" aria-hidden="true" />
          </div>
          <footer className="ib-foot">
            <p className="ib-cap"><b>Wet Ink</b> · <i>{caption}</i></p>
            <div className="ib-controls">
              <div className="ib-seg" role="group" aria-label="Paper">
                {["cotton", "laid", "blotter"].map((p) => (
                  <button key={p} type="button" data-paper={p} aria-pressed={p === paper}>{p}</button>
                ))}
              </div>
              <button type="button" className="ib-fresh" data-ib-fresh aria-label="New sheet"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg><span>New sheet</span></button>
            </div>
          </footer>
        </article>
        <p className="ib-hint ma-label" aria-hidden="true"><span className="ib-hint-fine">Linger on the words</span><span className="ib-hint-touch">Touch &amp; hold the words</span></p>
      </div>
    </div>
  );
}
