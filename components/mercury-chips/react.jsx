// <MercuryChips filters={["Motion","Type","Photography"]} active={["Motion"]} onChange={(active) => setQuery(active)} />
// Same markup + class names as demo.html so style.css works unchanged. The mercury field and bead physics are the
// vanilla mount() from script.js (copy it next to this file as ./mercury-chips.js); it returns its cleanup.
import { useEffect, useRef } from "react";
import mountMercury from "./mercury-chips.js";

export function MercuryChips({ filters = ["Motion", "Type", "Photography", "3D", "Print", "Brand", "Sound", "Web"], active = ["Motion", "Type"], onChange }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountMercury(el);
    const group = el.querySelector("[data-mc-chips]");
    const fn = () => requestAnimationFrame(() => onChange?.([...group.querySelectorAll('[aria-pressed="true"]')].map((b) => b.textContent.trim())));
    group.addEventListener("click", fn);
    return () => { group.removeEventListener("click", fn); cleanup(); };
  }, [filters.join("|")]);
  return (
    <div ref={ref}>
      <div className="ma-mercury-chips ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 287<span className="mc-long"> — Mercury chips</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-mc-readout>{active.length} merged · 0 moving</span></div>
        <div className="mc-card">
          <div className="mc-head">
            <div>
              <p className="mc-eyebrow">Archive · 1,204 works</p>
              <h3 className="mc-title">Filter, <em>fluidly.</em></h3>
            </div>
            <p className="mc-count"><span data-mc-count>—</span><span className="ma-label">results</span></p>
          </div>
          <div className="mc-pool" data-mc-pool>
            <span className="ma-label mc-zone mc-zone-a">Active</span>
            <span className="ma-label mc-zone mc-zone-b" data-mc-zone-b>All filters</span>
            <span className="mc-empty" data-mc-empty>tap a bead to pour it in</span>
            <canvas className="mc-canvas" data-mc-canvas aria-hidden="true" />
            <div className="mc-chips" role="group" aria-label="Filters" data-mc-chips>
              {filters.map((f) => <button key={f} type="button" className="mc-chip" aria-pressed={active.includes(f) ? "true" : "false"}>{f}</button>)}
            </div>
          </div>
          <div className="mc-caption">
            <span className="mc-cap"><b>Mercury</b> · <i>it only ever wanted to be one drop</i></span>
            <button type="button" className="mc-clear" data-mc-clear>Shake apart</button>
          </div>
          <p className="mc-sr" aria-live="polite" data-mc-live />
        </div>
      </div>
    </div>
  );
}
export default MercuryChips;
