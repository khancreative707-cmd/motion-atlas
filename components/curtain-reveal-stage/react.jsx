// <CurtainRevealStage open={isLoaded} tone="wine" title="Opening night." onOpen={() => track("hero_seen")} />
// Same markup + class names as demo.html so style.css works unchanged. The cloth, rail and tieback simulation is the
// vanilla mount() from script.js (copy it next to this file as ./curtain-reveal-stage.js); it returns its cleanup.
import { useEffect, useRef } from "react";
import mountCurtain from "./curtain-reveal-stage.js";

export function CurtainRevealStage({ open, tone = "wine", eyebrow = "Now showing · 12.12.26", title = "Opening", italic = "night.", sub = "The new collection, live on stage.", cta = "Take your seat", href = "#seats", onOpen }) {
  const ref = useRef(null);
  const cb = useRef(onOpen);
  cb.current = onOpen;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountCurtain(el);
    const host = el.querySelector(".ma-curtain-reveal-stage");
    const mo = new MutationObserver(() => { if (host.classList.contains("is-open")) cb.current?.(); });
    mo.observe(host, { attributes: true, attributeFilter: ["class"] });
    return () => { mo.disconnect(); cleanup(); };
  }, [tone]);
  // drive it from props: click the toggle when the requested state differs
  useEffect(() => {
    if (open === undefined) return;
    const btn = ref.current?.querySelector("[data-cr-toggle]");
    if (btn && (btn.getAttribute("aria-pressed") === "true") !== open) btn.click();
  }, [open]);
  return (
    <div ref={ref}>
      <div className="ma-curtain-reveal-stage ma-scene" data-tone={tone}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 560<span className="cr-long"> — Curtain reveal stage</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-cr-readout>house lights · 0% open</span></div>
        <div className="cr-card">
          <div className="cr-head">
            <div>
              <p className="cr-eyebrow">Launch · season 03</p>
              <h3 className="cr-title">Some heroes deserve <em>an entrance.</em></h3>
            </div>
            <button type="button" className="cr-btn" data-cr-toggle aria-pressed="false">Raise the curtain</button>
          </div>
          <div className="cr-stage" data-cr-stage>
            <div className="cr-hero" data-cr-hero inert="">
              <div className="cr-photo" data-cr-photo aria-hidden="true" />
              <div className="cr-hero-in">
                <span className="ma-label cr-hero-eyebrow">{eyebrow}</span>
                <p className="cr-hero-title">{title} <em>{italic}</em></p>
                <p className="cr-hero-sub">{sub}</p>
                <a className="cr-cta" href={href} data-cr-cta>{cta}</a>
              </div>
              <div className="cr-foot" aria-hidden="true" />
            </div>
            <canvas className="cr-canvas" data-cr-canvas aria-hidden="true" />
            <div className="cr-valance" aria-hidden="true" />
            <div className="cr-hit" data-cr-hit role="slider" tabIndex={0} aria-label="Stage curtain. Drag either half, or use arrow keys to open." aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-valuetext="closed" />
          </div>
          <div className="cr-caption">
            <span className="cr-cap"><b>Curtain</b> · <i>the original loading state</i></span>
            <span className="ma-label cr-keys">drag a half · ← → · enter</span>
          </div>
          <p className="cr-sr" aria-live="polite" data-cr-live />
        </div>
      </div>
    </div>
  );
}
