// <SpinningTopLoader duration={6500} onDone={() => showDownload()} ref={top} />   then  top.current.start(); top.current.progress(0.4, 1)
// Same markup + class names as demo.html so style.css works unchanged. The heavy-top integrator and the canvas drawing are the
// vanilla mount() from script.js (copy it next to this file as ./spinning-top-loader.js).
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import mountTop from "./spinning-top-loader.js";

export const SpinningTopLoader = forwardRef(function SpinningTopLoader({ duration = 6500, onDone }, apiRef) {
  const ref = useRef(null);
  const cb = useRef(onDone);
  cb.current = onDone;
  const api = () => ref.current?.querySelector(".ma-spinning-top-loader")?.__st;
  useImperativeHandle(apiRef, () => ({ start: () => api()?.start(), progress: (p, r) => api()?.progress(p, r), done: () => api()?.done() }), []);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountTop(el);
    const host = el.querySelector(".ma-spinning-top-loader");
    const h = () => cb.current?.();
    host.addEventListener("st:done", h);
    return () => { host.removeEventListener("st:done", h); cleanup(); };
  }, [duration]);
  return (
    <div ref={ref}>
      <div className="ma-spinning-top-loader ma-scene" data-st data-duration={duration}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 645<span className="st-long"> — Spinning top loader</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-st-meta>at rest</span></div>
        <div className="st-card">
          <div className="st-side">
            <p className="st-eyebrow">Export · launch-film.mp4</p>
            <h3 className="st-title">Working on it. <em>It's asleep, not stuck.</em></h3>
            <div className="st-prog">
              <div className="st-bar" data-st-bar role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-label="Export progress"><span data-st-fill /></div>
              <div className="st-row"><span className="st-pct" data-st-pct>0%</span><span className="ma-label" data-st-state>ready</span></div>
            </div>
            <dl className="st-stats">
              <div><dt>spin</dt><dd data-st-spin>0 rpm</dd></div>
              <div><dt>tilt</dt><dd data-st-tilt>0°</dd></div>
              <div><dt>precession</dt><dd data-st-prec>0 rpm</dd></div>
            </dl>
            <div className="st-actions">
              <button type="button" className="st-btn" data-st-start>Start export</button>
              <span className="ma-label st-keys">flick the top to make it wobble</span>
            </div>
            <div className="st-caption">
              <span className="st-cap"><b>Top loader</b> · <i>done is lying down</i></span>
              <span className="ma-label" data-st-file>1080p · 24 MB</span>
            </div>
          </div>
          <div className="st-stage"><canvas className="st-canvas" data-st-canvas aria-hidden="true" /></div>
          <p className="st-sr" aria-live="polite" data-st-live />
        </div>
      </div>
    </div>
  );
});
