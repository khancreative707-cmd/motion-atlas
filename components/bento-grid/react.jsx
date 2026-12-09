// React: <BentoGrid> — editorial bento ⇄ masonry with a spring FLIP. Each card's first child (.mbg-in) is the counter-scaled wrapper.
// Uses the same class names as style.css; photos come from /assets/img (swap in your own).
import { useRef, useState } from "react";
import { flip } from "./bento-flip"; // copy the exported flip() from script.js into bento-flip.js

const LABELS = { bento: "4 × 3 · dense", masonry: "3 cols · flow" };

export function BentoGrid({ title = "The week,", children }) {
  const ref = useRef(null);
  const [layout, setLayout] = useState("bento");

  const change = (next) => {
    if (next === layout) return;
    const cards = [...ref.current.querySelectorAll(".mbg-card")];
    flip(cards, () => { ref.current.dataset.layout = next; }); // measure → change → measure → animate
    setLayout(next);
  };
  const onKey = (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault(); change(layout === "bento" ? "masonry" : "bento");
  };

  return (
    <div ref={ref} className="ma-bento-grid ma-scene" data-layout={layout}>
      <div className="ma-scene-meta tl"><span className="ma-index">02</span><span className="ma-label">Bento — Foundations</span></div>
      <div className="ma-scene-meta bl"><span className="ma-label">Layout</span><span className="ma-index mbg-readout">{LABELS[layout]}</span></div>
      <div className="mbg-top">
        <div className="mbg-title">
          <p className="ma-label mbg-kicker">Index · 7 cards · 1 grid</p>
          <h3 className="mbg-h">{title} <em>mostly</em> <span className="ma-hl">on time.</span></h3>
        </div>
        <div className="mbg-switch" role="radiogroup" aria-label="Layout" onKeyDown={onKey}>
          <span className="mbg-thumb" aria-hidden="true" />
          {["bento", "masonry"].map((l) => (
            <button key={l} type="button" role="radio" aria-checked={layout === l} data-set={l} onClick={() => change(l)}>{l[0].toUpperCase() + l.slice(1)}</button>
          ))}
        </div>
      </div>
      <div className="mbg-grid">
        {children /* e.g.
        <article className="mbg-card mbg-photo mbg-hero" style={{ "--mh": "260px" }}>
          <div className="mbg-in">
            <img className="mbg-img" src="/assets/img/concrete.webp" alt="" loading="lazy" decoding="async" width="1280" height="543" />
            <span className="mbg-scrim" aria-hidden="true" />
            <header className="mbg-row mbg-on"><span className="ma-label">001 / 007</span></header>
            <div className="mbg-cap mbg-on"><p className="mbg-hero-h">Brutal light, <em>quiet rooms.</em></p><p className="mbg-caption"><b>Concrete</b> · <i>a building that never smiles</i></p></div>
          </div>
        </article> */}
      </div>
    </div>
  );
}
