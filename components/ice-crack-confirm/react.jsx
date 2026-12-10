// <IceCrackConfirm onConfirm={() => deleteProject(id)} onUndo={() => restoreProject(id)} />
// Same markup + class names as demo.html so style.css works unchanged. The fracture and shatter are the vanilla mount()
// from script.js (copy it next to this file as ./ice-crack-confirm.js); it owns the loop and returns its cleanup.
import { useEffect, useRef } from "react";
import mountIce from "./ice-crack-confirm.js";

export function IceCrackConfirm({ name = "Atlas — v2", onConfirm, onUndo }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountIce(el);
    const pane = el.querySelector("[data-ic-pane]");
    const c = () => onConfirm?.(), u = () => onUndo?.();
    pane.addEventListener("ic:confirm", c); pane.addEventListener("ic:undo", u);
    return () => { pane.removeEventListener("ic:confirm", c); pane.removeEventListener("ic:undo", u); cleanup(); };
  }, [onConfirm, onUndo]);
  return (
    <div ref={ref}>
      <div className="ma-ice-crack-confirm ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 289<span className="ic-long"> — Ice-crack confirm</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ic-readout>stress 0% · intact</span></div>
        <div className="ic-card">
          <div className="ic-head">
            <p className="ic-eyebrow">Danger zone · project settings</p>
            <h3 className="ic-title">Break the <em>ice.</em></h3>
            <p className="ic-sub">Deleting <b>{name}</b> removes 214 files and 3 deploys. It's frozen on purpose: hold anywhere on the ice to break through.</p>
          </div>
          <div className="ic-pane" data-ic-pane tabIndex={0} role="button" aria-label={`Delete project ${name}. Hold to break the ice and confirm.`}>
            <div className="ic-under" data-ic-under>
              <span className="ic-under-dot" aria-hidden="true" />
              <span className="ic-under-text"><b>{name}</b> deleted</span>
              <button type="button" className="ic-undo" data-ic-undo tabIndex={-1}>Undo · refreeze</button>
            </div>
            <div className="ic-label" data-ic-label aria-hidden="true">
              <span className="ic-label-big">Delete project</span>
              <span className="ma-label">hold to break through</span>
            </div>
            <canvas className="ic-canvas" data-ic-canvas aria-hidden="true" />
          </div>
          <div className="ic-caption">
            <span className="ic-cap"><b>Ice</b> · <i>let go and it refreezes</i></span>
            <span className="ma-label ic-keys">hold · or hold space</span>
          </div>
          <p className="ic-sr" aria-live="polite" data-ic-live />
        </div>
      </div>
    </div>
  );
}
export default IceCrackConfirm;
