// <KendamaConfirm action="Deploy v2.4.1" onConfirm={() => deploy()} onUndo={() => cancelDeploy()} ref={kd} />   then  kd.current.auto()
// Same markup + class names as demo.html so style.css works unchanged. The hand spring, string constraint, landing test and
// collisions are the vanilla mount() from script.js (copy it next to this file as ./kendama-confirm.js).
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import mountKendama from "./kendama-confirm.js";

export const KendamaConfirm = forwardRef(function KendamaConfirm({ action = "Deploy v2.4.1", onConfirm, onUndo }, apiRef) {
  const ref = useRef(null);
  const cbs = useRef({ onConfirm, onUndo });
  cbs.current = { onConfirm, onUndo };
  useImperativeHandle(apiRef, () => ({ auto: () => ref.current?.querySelector(".ma-kendama-confirm")?.__kd?.auto() }), []);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountKendama(el);
    const host = el.querySelector(".ma-kendama-confirm");
    const c = (e) => cbs.current.onConfirm?.(e.detail), u = () => cbs.current.onUndo?.();
    host.addEventListener("kd:confirm", c); host.addEventListener("kd:undo", u);
    return () => { host.removeEventListener("kd:confirm", c); host.removeEventListener("kd:undo", u); cleanup(); };
  }, [action]);
  return (
    <div ref={ref}>
      <div className="ma-kendama-confirm ma-scene" data-kd data-action={action}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 649<span className="kd-long"> — Kendama confirm</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-kd-meta>awaiting a steady hand</span></div>
        <div className="kd-card">
          <div className="kd-side">
            <p className="kd-eyebrow">Production · acme-web</p>
            <h3 className="kd-title">Ship to everyone? <em>Land it to mean it.</em></h3>
            <dl className="kd-diff">
              <div><dt>release</dt><dd>v2.4.1</dd></div>
              <div><dt>commits</dt><dd>14</dd></div>
              <div><dt>reach</dt><dd>48k users</dd></div>
            </dl>
            <p className="kd-status" data-kd-status><span className="kd-dot" aria-hidden="true" /><span data-kd-status-text>not deployed · ball hanging</span></p>
            <div className="kd-actions">
              <button type="button" className="kd-btn kd-btn-main" data-kd-auto>Land it for me</button>
              <button type="button" className="kd-btn" data-kd-undo disabled>Knock it off</button>
            </div>
            <div className="kd-caption">
              <span className="kd-cap"><b>Kendama confirm</b> · <i>intent, demonstrated</i></span>
              <span className="ma-label" data-kd-tries>0 misses</span>
            </div>
          </div>
          <div className="kd-stage"><canvas className="kd-canvas" data-kd-canvas tabIndex={0} role="group" aria-roledescription="kendama" aria-label="Kendama. Drag to move the ken; jerk it up to land the ball on the spike. Enter performs the trick." /></div>
          <p className="kd-sr" aria-live="polite" data-kd-live />
        </div>
      </div>
    </div>
  );
});
