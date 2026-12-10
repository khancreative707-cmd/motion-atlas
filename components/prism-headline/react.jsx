// <PrismHeadline words={["Every","colour","was","hiding","in","the"]} last="white." glass="atlas" />
// Same markup and class names as demo.html, so style.css works unchanged. The optics (ray tracing, springs,
// input, IntersectionObserver pause, cleanup) live in this folder's script.js: copy it next to this file and
// point its "../../js/core.js" import at your copy of core.js.
import { useEffect, useRef } from "react";
import mount from "./script.js";

export default function PrismHeadline({ words = ["Every", "colour", "was", "hiding", "in", "the"], last = "white.", glass = "atlas", lede = "Snell, Cauchy and Fresnel, traced live for every wavelength." }) {
  const ref = useRef(null);
  useEffect(() => mount(ref.current), [glass, words.join(" "), last]);
  const G = [["crown", "Crown"], ["flint", "Flint"], ["atlas", "Atlas ×8"]];
  return (
    <div ref={ref}>
      <div className="ma-prism-headline ma-scene" data-glass={glass}>
        <div className="ma-scene-meta tr"><span className="ma-label" data-ph-hint>Move the lamp · drag the prism</span></div>
        <header className="ph-head">
          <div className="ph-copy"><p className="ph-eyebrow">Optics bench</p><p className="ph-lede">{lede}</p></div>
          <div className="ph-side">
            <dl className="ph-read">
              <div><dt>θ in</dt><dd data-ph-i>—</dd></div>
              <div><dt>Deviation</dt><dd data-ph-d>—</dd></div>
              <div><dt>On</dt><dd data-ph-on>—</dd></div>
            </dl>
            <div className="ph-seg" role="group" aria-label="Glass">
              {G.map(([id, label]) => <button key={id} type="button" data-ph-glass={id} aria-pressed={id === glass}>{label}</button>)}
            </div>
          </div>
        </header>
        <div className="ph-bench" tabIndex={0} role="group" aria-roledescription="optics bench" aria-label="Prism and lamp. Arrow keys turn the prism and move the lamp; Enter aims the light at the headline.">
          <canvas className="ph-spec" aria-hidden="true" />
          <div className="ph-knock">
            <h3 className="ph-title">
              {words.map((w, i) => <span key={i}><span className="ph-w">{w}</span>{" "}</span>)}
              <span className="ph-w"><em>{last}</em></span>
            </h3>
          </div>
          <canvas className="ph-air" aria-hidden="true" />
          <span className="ph-lamp" aria-hidden="true" />
          <span className="ph-tag" aria-hidden="true">60° prism · <span data-ph-n /></span>
        </div>
        <p className="ph-sr" aria-live="polite" data-ph-live />
      </div>
    </div>
  );
}
