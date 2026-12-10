// <AccordionFile onSelect={({ index, key }) => router.push(`/${key}`)} />
// Same markup + class names as demo.html so style.css works unchanged. The boards, gussets, tabs and pages are
// built by the vanilla mount() from script.js (copy it next to this file as ./accordion-file.js; edit SECTIONS).
// It owns its loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountAccordionFile from "./accordion-file.js";

export function AccordionFile({ onSelect }) {
  const ref = useRef(null);
  const cb = useRef(onSelect);
  cb.current = onSelect;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountAccordionFile(el);
    const h = (e) => cb.current?.(e.detail);
    el.addEventListener("af:select", h);
    return () => { el.removeEventListener("af:select", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-accordion-file ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 250<span className="af-long"> — Accordion file</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-af-readout>02 / 05 · work</span></div>
      
        <div className="af-card">
          <div className="af-head">
            <div>
              <p className="af-eyebrow">Studio · filed, mostly</p>
              <h3 className="af-title">Tabs that <em>open the file.</em></h3>
            </div>
            <span className="ma-label af-keys">click a tab · ← → · home / end</span>
          </div>
      
          <div className="af-stage" data-af-stage>
            <div className="af-world" data-af-world>
              <div className="af-tabs" role="tablist" aria-label="Sections" data-af-tabs />
            </div>
          </div>
      
          <div className="af-caption">
            <span className="af-cap"><b>Expanding file</b> · <i>navigation with a gusset</i></span>
            <span className="ma-label">5 pockets · 1 open</span>
          </div>
          <p className="af-sr" aria-live="polite" data-af-live />
        </div>
      </div>
    </div>
  );
}
