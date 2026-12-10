// <FoldingRulerBreadcrumb onNavigate={({ path, depth }) => router.push("/" + path.join("/"))} />
// Same markup + class names as demo.html so style.css works unchanged. The hinge physics is the vanilla mount() from
// script.js (copy it next to this file as ./folding-ruler-breadcrumb.js, with ../../js/core.js as ./core.js); it builds
// the segments and folder rows and fires `fr:navigate` on the host.
import { useEffect, useRef } from "react";
import mountRuler from "./folding-ruler-breadcrumb.js";

export function FoldingRulerBreadcrumb({ onNavigate }) {
  const ref = useRef(null);
  const cb = useRef(onNavigate);
  cb.current = onNavigate;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountRuler(el);
    const host = el.querySelector(".ma-folding-ruler-breadcrumb");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("fr:navigate", fn);
    return () => { host.removeEventListener("fr:navigate", fn); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-folding-ruler-breadcrumb ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 603<span className="fr-long"> — Folding ruler breadcrumb</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-fr-meta>unfolded · 0.4 m</span></div>
        <div className="fr-card">
          <div className="fr-head">
            <p className="fr-eyebrow">Studio drive · folders</p>
            <h3 className="fr-title">The path, <em>measured in folders.</em></h3>
          </div>
          <nav className="fr-bench" aria-label="Breadcrumb" data-fr-bench>
            <ol className="fr-rule" data-fr-rule />
          </nav>
          <div className="fr-browser">
            <div className="fr-where">
              <p className="ma-label" data-fr-depth>level 02</p>
              <h4 className="fr-here" data-fr-here />
              <button type="button" className="fr-up" data-fr-up>{"\u2191"} Up a level</button>
            </div>
            <ul className="fr-list" data-fr-list aria-label="Folders here" />
          </div>
          <div className="fr-caption">
            <span className="fr-cap"><b>Folding rule</b> · <i>you are exactly this deep</i></span>
            <span className="ma-label fr-keys">open a folder · tap a segment</span>
          </div>
          <p className="fr-sr" aria-live="polite" data-fr-live />
        </div>
      </div>
    </div>
  );
}
