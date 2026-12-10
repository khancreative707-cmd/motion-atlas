// <MarbleRunSteps done={1} onProgress={({ done, at }) => save(done)} ref={api} />   then  api.current.set(2, true)
// Same markup + class names as demo.html so style.css works unchanged. The board, gates, marble physics and the checklist
// are the vanilla mount() from script.js (copy it next to this file as ./marble-run-steps.js and edit STEPS there).
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import mountMarbleRun from "./marble-run-steps.js";

export const MarbleRunSteps = forwardRef(function MarbleRunSteps({ done = 1, onProgress }, apiRef) {
  const ref = useRef(null);
  const cb = useRef(onProgress);
  cb.current = onProgress;
  const api = () => ref.current?.querySelector(".ma-marble-run-steps")?.__mr;
  useImperativeHandle(apiRef, () => ({ set: (i, v) => api()?.set(i, v), reset: () => api()?.reset() }), []);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountMarbleRun(el);
    const host = el.querySelector(".ma-marble-run-steps");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("mr:progress", h);
    return () => { host.removeEventListener("mr:progress", h); cleanup(); };
  }, [done]);
  return (
    <div ref={ref}>
      <div className="ma-marble-run-steps ma-scene" data-mr data-done={done}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 642<span className="mr-long"> — Marble run steps</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-mr-meta>at gate 02</span></div>
        <div className="mr-card">
          <div className="mr-side">
            <p className="mr-eyebrow">Setup · new workspace</p>
            <h3 className="mr-title">Five gates to ship. <em>Gravity does the rest.</em></h3>
            <div className="mr-meter" data-mr-meter role="progressbar" aria-valuemin={0} aria-valuemax={5} aria-valuenow={done} aria-label="Setup progress"><span data-mr-fill /></div>
            <ol className="mr-steps" data-mr-steps />
            <div className="mr-caption">
              <span className="mr-cap"><b>Marble run</b> · <i>progress with momentum</i></span>
              <button type="button" className="mr-reset" data-mr-reset>Reset run</button>
            </div>
          </div>
          <div className="mr-board"><canvas className="mr-canvas" data-mr-canvas aria-hidden="true" /></div>
          <p className="mr-sr" aria-live="polite" data-mr-live />
        </div>
      </div>
    </div>
  );
});
