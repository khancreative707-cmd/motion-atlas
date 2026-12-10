// <SpeedometerScroll max={1200} onPace={({ wpm, pace }) => track(pace)}>{yourArticle}</SpeedometerScroll>
// Same markup + class names as demo.html so style.css works unchanged. Words-per-minute measurement and the
// eddy-current needle are the vanilla mount() from script.js (copy it next to this file as ./speedometer-scroll.js).
import { useEffect, useRef } from "react";
import mountSpeedo from "./speedometer-scroll.js";

export function SpeedometerScroll({ max = 1200, read = "180,320", title = "Article", onPace, children }) {
  const ref = useRef(null);
  const cb = useRef(onPace);
  cb.current = onPace;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountSpeedo(el);
    const host = el.querySelector(".ma-speedometer-scroll");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("ss:pace", h);
    return () => { host.removeEventListener("ss:pace", h); cleanup(); };
  }, [max, read]);
  return (
    <div ref={ref}>
      <div className="ma-speedometer-scroll ma-scene" data-ss-gauge data-max={max} data-read={read}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 211<span className="ss-long"> — Speedometer scroll</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ss-readout>0 wpm · parked</span></div>
        <div className="ss-card">
          <div className="ss-view" tabIndex={0} role="region" aria-label={title} data-ss-view>
            <article className="ss-article">{children}</article>
          </div>
          <div className="ss-side">
            <div className="ss-dial" role="meter" aria-label="Reading speed" aria-valuemin={0} aria-valuemax={max} aria-valuenow={0} data-ss-meter>
              <svg className="ss-svg" viewBox="-110 -110 220 222" aria-hidden="true">
                <defs data-ss-defs />
                <g data-ss-face />
                <g className="ss-needle" data-ss-needle><path d="M-3 16 L-1 0 L0 -88 L1 0 L3 16 Z" /></g>
                <circle className="ss-hub" r="9" /><circle className="ss-hub-in" r="3" />
              </svg>
            </div>
            <p className="ss-big"><span data-ss-wpm>0</span><small>wpm</small> <em data-ss-pace>parked</em></p>
            <div className="ss-trip" aria-hidden="true">
              <span><b data-ss-pct>0%</b> read</span><span><b data-ss-words>0</b> words</span><span><b data-ss-left>—</b> left</span>
            </div>
            <div className="ss-caption"><span className="ss-cap"><b>Pace</b> · <i>it leans before it reads</i></span></div>
          </div>
          <p className="ss-sr" aria-live="polite" data-ss-live />
        </div>
      </div>
    </div>
  );
}
