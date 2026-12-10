// <VelvetBrushText from="mira" />  — brush the panel up to reveal the gift code pressed into the pile.
// Same markup + class names as demo.html so style.css works unchanged. The fibre field is the vanilla mount() from
// script.js (copy it next to this file as ./velvet-brush-text.js and set CODE there); it returns its cleanup.
import { useEffect, useRef } from "react";
import mountVelvet from "./velvet-brush-text.js";

export function VelvetBrushText({ from = "mira", date = "24.12.26", tone = "lime" }) {
  const ref = useRef(null);
  useEffect(() => mountVelvet(ref.current), [tone]);
  return (
    <div ref={ref}>
      <div className="ma-velvet-brush-text ma-scene" data-tone={tone}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 564<span className="vb-long"> — Velvet brush text</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-vb-readout>nap down · 0% brushed</span></div>
        <div className="vb-card">
          <div className="vb-head">
            <div>
              <p className="vb-eyebrow">Gift card · from {from} · {date}</p>
              <h3 className="vb-title">Something pressed <em>into the pile.</em></h3>
            </div>
            <div className="vb-actions">
              <button type="button" className="vb-btn vb-go" data-vb-reveal>Brush it up</button>
              <button type="button" className="vb-btn" data-vb-smooth>Smooth</button>
            </div>
          </div>
          <div className="vb-swatch" data-vb-swatch role="img" aria-label="Velvet panel. A gift code is pressed into the pile; brush upward against the nap to reveal it.">
            <canvas className="vb-canvas" data-vb-canvas aria-hidden="true" />
            <span className="vb-hint" aria-hidden="true">brush up ↑</span>
          </div>
          <p className="vb-code-row"><span className="ma-label">Code</span> <span className="vb-code" data-vb-code>••••-••</span> <button type="button" className="vb-copy" data-vb-copy disabled>Copy</button></p>
          <div className="vb-caption">
            <span className="vb-cap"><b>Velvet</b> · <i>against the grain, on purpose</i></span>
            <span className="ma-label vb-keys">brush with a finger · or the button</span>
          </div>
          <p className="vb-sr" aria-live="polite" data-vb-live />
        </div>
      </div>
    </div>
  );
}
