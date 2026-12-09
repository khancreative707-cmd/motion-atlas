// React: <BentoGrid> with FLIP between bento and masonry. Each card's first child is the counter-scaled wrapper.
import { useRef, useState } from "react";
import { flip } from "./bento-flip"; // copy flip() from script.js (export) into bento-flip.js

export function BentoGrid({ children }) {
  const ref = useRef(null);
  const [layout, setLayout] = useState("bento");

  const change = (next) => {
    if (next === layout) return;
    const cards = [...ref.current.querySelectorAll(".mbg-card")];
    // flip() measures, runs the change, measures again, then animates.
    flip(cards, () => { ref.current.dataset.layout = next; });
    setLayout(next);
  };

  return (
    <div ref={ref} className="ma-bento-grid" data-layout={layout}>
      <div className="mbg-top">
        <div className="mbg-title"><span className="mbg-k">Workspace</span><span className="mbg-h">This week at a glance</span></div>
        <div className="mbg-switch" role="radiogroup" aria-label="Layout">
          <span className="mbg-thumb" aria-hidden="true" />
          {["bento", "masonry"].map((l) => (
            <button key={l} type="button" role="radio" aria-checked={layout === l} onClick={() => change(l)}>{l[0].toUpperCase() + l.slice(1)}</button>
          ))}
        </div>
      </div>
      <div className="mbg-grid">{children /* <article className="mbg-card mbg-revenue" style={{"--mh":"250px"}}><div className="mbg-in">…</div></article> */}</div>
    </div>
  );
}
