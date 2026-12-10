// <DenimRipReveal date="Sat 19.12" time="10:00" onReveal={() => track("drop_teaser")} />
// Same markup + class names as demo.html so style.css works unchanged. The weave and wear are the vanilla mount()
// from script.js (copy it next to this file as ./denim-rip-reveal.js); it returns its cleanup.
import { useEffect, useRef } from "react";
import mountDenim from "./denim-rip-reveal.js";

export function DenimRipReveal({ drop = "Drop 07", date = "Sat 19.12", time = "10:00", note = "96 pairs. Loom-state. No restock.", onReveal }) {
  const ref = useRef(null);
  const cb = useRef(onReveal);
  cb.current = onReveal;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountDenim(el);
    const h = () => cb.current?.();
    el.addEventListener("dr:reveal", h);
    return () => { el.removeEventListener("dr:reveal", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-denim-rip-reveal ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 569<span className="dr-long"> — Denim rip reveal</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-dr-readout>raw · 0% worn</span></div>
        <div className="dr-card">
          <div className="dr-head">
            <div>
              <p className="dr-eyebrow">{drop} · selvedge · 13.5 oz</p>
              <h3 className="dr-title">Wear it in <em>to find out.</em></h3>
            </div>
            <div className="dr-actions">
              <button type="button" className="dr-btn dr-go" data-dr-rip>Distress it</button>
              <button type="button" className="dr-btn" data-dr-mend disabled>Mend</button>
            </div>
          </div>
          <div className="dr-panel" data-dr-panel tabIndex={0} role="img" aria-label="Raw denim panel hiding the drop announcement. Rub across it to wear through.">
            <div className="dr-under" data-dr-under aria-hidden="true">
              <span className="ma-label dr-u-eyebrow">{drop}</span>
              <p className="dr-u-title">{date} <em>· {time}</em></p>
              <p className="dr-u-sub">{note}</p>
            </div>
            <canvas className="dr-canvas" data-dr-canvas aria-hidden="true" />
            <span className="dr-hint" aria-hidden="true">rub hard ←→</span>
          </div>
          <div className="dr-foot">
            <p className="dr-reveal" data-dr-reveal>{drop} lands <b>{date} · {time}</b>.</p>
            <button type="button" className="dr-notify" data-dr-notify disabled>Notify me</button>
          </div>
          <div className="dr-caption">
            <span className="dr-cap"><b>Denim</b> · <i>the warp gives first, the weft hangs on</i></span>
            <span className="ma-label dr-keys">rub · enter</span>
          </div>
          <p className="dr-sr" aria-live="polite" data-dr-live />
        </div>
      </div>
    </div>
  );
}
