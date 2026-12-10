// <WindUpToyTimer demo={60} onDone={({ minutes }) => logSession(minutes)} ref={toy} />   then  toy.current.wind(25)
// Same markup + class names as demo.html so style.css works unchanged. Spring/governor timekeeping, gait and drawing are the
// vanilla mount() from script.js (copy it next to this file as ./wind-up-toy-progress.js). Use demo={1} for real time.
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import mountWindUp from "./wind-up-toy-progress.js";

export const WindUpToyTimer = forwardRef(function WindUpToyTimer({ demo = 60, onDone }, apiRef) {
  const ref = useRef(null);
  const cb = useRef(onDone);
  cb.current = onDone;
  const api = () => ref.current?.querySelector(".ma-wind-up-toy-progress")?.__wt;
  useImperativeHandle(apiRef, () => ({ wind: (m) => api()?.wind(m), go: () => api()?.go(), hold: () => api()?.hold(), reset: () => api()?.reset() }), []);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountWindUp(el);
    const host = el.querySelector(".ma-wind-up-toy-progress");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("wt:done", h);
    return () => { host.removeEventListener("wt:done", h); cleanup(); };
  }, [demo]);
  return (
    <div ref={ref}>
      <div className="ma-wind-up-toy-progress ma-scene" data-wt data-demo={demo}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 647<span className="wt-long"> — Wind-up toy timer</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-wt-meta>unwound</span></div>
        <div className="wt-card">
          <div className="wt-side">
            <p className="wt-eyebrow">Focus · deep work</p>
            <h3 className="wt-title">Wind it up. <em>Then don't touch anything.</em></h3>
            <div className="wt-big"><span data-wt-left>0:00</span><em>left on the spring</em></div>
            <div className="wt-bar" data-wt-bar role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-label="Session progress"><span data-wt-fill /></div>
            <dl className="wt-stats">
              <div><dt>wound</dt><dd data-wt-wound>0 min</dd></div>
              <div><dt>walked</dt><dd data-wt-walked>0 min</dd></div>
              <div><dt>pace</dt><dd data-wt-pace>idle</dd></div>
            </dl>
            <div className="wt-actions">
              <button type="button" className="wt-btn wt-btn-main" data-wt-wind>Wind +5 min</button>
              <button type="button" className="wt-btn" data-wt-go>Hold</button>
              <button type="button" className="wt-btn" data-wt-reset>Reset</button>
            </div>
            <div className="wt-caption">
              <span className="wt-cap"><b>Wind-up timer</b> · <i>it always runs down</i></span>
              <span className="ma-label" data-wt-demo>demo · 1 min = 1 s</span>
            </div>
          </div>
          <div className="wt-stage"><canvas className="wt-canvas" data-wt-canvas tabIndex={0} role="group" aria-roledescription="wind-up toy" aria-label="Wind-up toy. Up arrow winds a quarter turn, Space holds or lets it walk." /></div>
          <p className="wt-sr" aria-live="polite" data-wt-live />
        </div>
      </div>
    </div>
  );
});
