// <KnifeSliceReveal />  — edit the <li data-name data-desc data-meta> items for your own steps (one slice each).
// Same markup + class names as demo.html so style.css works unchanged. The cutting / toppling physics are the vanilla
// mount() from script.js (copy it next to this file as ./knife-slice-reveal.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountKnifeSlice from "./knife-slice-reveal.js";

export function KnifeSliceReveal() {
  const ref = useRef(null);
  useEffect(() => mountKnifeSlice(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-knife-slice-reveal ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 485<span className="ks-long"> — Knife slice reveal</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ks-readout>loaf whole · 0 / 4</span></div>
      
        <div className="ks-card">
          <div className="ks-head">
            <div className="ks-intro">
              <p className="ks-eyebrow">Bread service · tasting menu · 4 courses</p>
              <h3 className="ks-title">Cut to <em>the next course.</em></h3>
            </div>
            <article className="ks-panel" data-ks-panel>
              <p className="ks-pnum" data-ks-pnum>00 / 04</p>
              <p className="ks-pname" data-ks-pname>Still warm.</p>
              <p className="ks-pdesc" data-ks-pdesc>Saw the first slice off the loaf to see what&apos;s coming.</p>
              <p className="ks-pmeta" data-ks-pmeta>kitchen · ready</p>
            </article>
          </div>
      
          <div className="ks-stage" data-ks-stage>
            <canvas className="ks-canvas" data-ks-canvas tabIndex={0} role="button" aria-label="Cut the next slice. Drag back and forth on the loaf to saw, or press Enter to slice." />
          </div>
      
          <ol className="ks-list" data-ks-list>
            <li data-name="Burrata" data-desc="Blood orange, fennel pollen, a bitter leaf to argue with." data-meta="cold · 12 min"><span>01</span><b>—</b></li>
            <li data-name="Smoked dal" data-desc="Brown butter, curry leaf, a spoon you&apos;ll want to keep." data-meta="hot · 18 min"><span>02</span><b>—</b></li>
            <li data-name="Lamb shoulder" data-desc="Twelve hours, pickled shallot, the good flatbread." data-meta="hot · 25 min"><span>03</span><b>—</b></li>
            <li data-name="Cardamom bun" data-desc="Salted caramel, a little smoke, coffee if you insist." data-meta="sweet · 10 min"><span>04</span><b>—</b></li>
          </ol>
      
          <div className="ks-caption">
            <span className="ks-cap"><b>Bread knife</b> · <i>cuts on the draw, like gossip</i></span>
            <span className="ks-actions">
              <span className="ma-label ks-keys">saw on the loaf · enter slices</span>
              <button type="button" className="ks-btn" data-ks-auto>Slice it</button>
            </span>
          </div>
          <p className="ks-sr" aria-live="polite" data-ks-live />
        </div>
      </div>
    </div>
  );
}
export default KnifeSliceReveal;
