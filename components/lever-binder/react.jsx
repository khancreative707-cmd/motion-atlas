// <LeverBinder onEvent={(type, detail) => type === "lb:change" && savePack(detail.pages)} />
// Same markup + class names as demo.html so style.css works unchanged. The over-centre lever, rings, rigid-body pages
// and list twin are the vanilla mount() from script.js — copy it next to this file as ./lever-binder.js (edit DOCS
// there). onEvent receives "lb:change" (detail.pages) and "lb:send"; the effect returns mount()'s cleanup.
import { useEffect, useRef } from "react";
import mount from "./lever-binder.js";

export function LeverBinder({ onEvent }) {
  const ref = useRef(null);
  const cb = useRef(onEvent);
  cb.current = onEvent;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mount(el);
    const host = el.firstElementChild;
    const h = (e) => cb.current?.(e.type, e.detail);
    const types = ["lb:change", "lb:send"];
    types.forEach((t) => host.addEventListener(t, h));
    return () => { types.forEach((t) => host.removeEventListener(t, h)); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-lever-binder ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 326<span className="lb-long"> — Lever binder</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-lb-meta>rings · closed</span></div>
      
        <div className="lb-card">
          <div className="lb-head">
            <p className="lb-eyebrow">Proposal pack · client copy</p>
            <h3 className="lb-title">Open the rings <em>to change the pack.</em></h3>
          </div>
      
          <div className="lb-index">
            <p className="lb-sub ma-label"><span>in the binder</span><span data-lb-count>4 pages</span></p>
            <ol className="lb-list" data-lb-in />
            <p className="lb-sub ma-label"><span>loose</span><span data-lb-loose>2 sheets</span></p>
            <ul className="lb-list" data-lb-out />
          </div>
      
          <div className="lb-actions">
            <button type="button" className="lb-toggle" role="switch" aria-checked="false" data-lb-toggle>Lift lever</button>
            <button type="button" className="lb-send" data-lb-send>Send pack</button>
          </div>
      
          <div className="lb-stage" data-lb-stage>
            <div className="lb-world" data-lb-world>
              <svg className="lb-under" viewBox="0 0 480 360" aria-hidden="true" data-lb-under />
              <div className="lb-pages" data-lb-pages />
              <svg className="lb-over" viewBox="0 0 480 360" aria-hidden="true" data-lb-over />
              <span className="lb-lever-hit" data-lb-lever aria-hidden="true" />
            </div>
          </div>
      
          <div className="lb-caption">
            <span className="lb-cap"><b>Lever arch</b> · <i>paperwork with a safety catch</i></span>
            <span className="ma-label lb-keys">lift the lever · drag a page</span>
          </div>
          <p className="lb-sr" aria-live="polite" data-lb-live />
        </div>
      </div>
    </div>
  );
}
