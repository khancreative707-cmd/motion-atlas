// <ZoetropeLoader onEvent={(type) => type === "zl:done" && toast("Uploaded")} />
// Same markup + class names as demo.html so style.css works unchanged. The drum flywheel, shutter + persistence and the
// (simulated) transfer are the vanilla mount() from script.js — copy it next to this file as ./zoetrope-loader.js and
// drive its prog[] from your real upload. onEvent receives "zl:done"; the effect returns mount()'s cleanup.
import { useEffect, useRef } from "react";
import mount from "./zoetrope-loader.js";

export function ZoetropeLoader({ onEvent }) {
  const ref = useRef(null);
  const cb = useRef(onEvent);
  cb.current = onEvent;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mount(el);
    const host = el.firstElementChild;
    const h = (e) => cb.current?.(e.type, e.detail);
    const types = ["zl:done"];
    types.forEach((t) => host.addEventListener(t, h));
    return () => { types.forEach((t) => host.removeEventListener(t, h)); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-zoetrope-loader ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 328<span className="zl-long"> — Zoetrope loader</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-zl-meta>0.0 rev/s · 0 fps</span></div>
      
        <div className="zl-card">
          <div className="zl-head">
            <p className="zl-eyebrow">Upload · 3 files</p>
            <h3 className="zl-title">Work turns the drum, <em>the drum does the rest.</em></h3>
          </div>
      
          <ul className="zl-files" data-zl-files>
            <li><span className="zl-fn">site-survey.pdf</span><span className="zl-fs ma-index">4.2 MB</span><i className="zl-bar"><i /></i></li>
            <li><span className="zl-fn">facade-west.raw</span><span className="zl-fs ma-index">38 MB</span><i className="zl-bar"><i /></i></li>
            <li><span className="zl-fn">notes-12-10.md</span><span className="zl-fs ma-index">12 KB</span><i className="zl-bar"><i /></i></li>
          </ul>
      
          <div className="zl-read">
            <p className="zl-pct"><span data-zl-pct>00</span><small>%</small></p>
            <p className="zl-state ma-label" data-zl-state>idle · drum at rest</p>
          </div>
      
          <div className="zl-actions">
            <button type="button" className="zl-go" data-zl-go>Start upload</button>
            <button type="button" className="zl-reset" data-zl-reset>Reset</button>
          </div>
      
          <div className="zl-stage">
            <div className="zl-drum" data-zl-drum role="img" aria-label="Zoetrope drum: its speed follows the upload"><canvas data-zl-canvas aria-hidden="true" /></div>
            <div className="zl-eye"><canvas data-zl-view aria-hidden="true" /><span className="zl-eye-lbl ma-label">through the slit</span></div>
          </div>
      
          <div className="zl-caption">
            <span className="zl-cap"><b>Zoetrope</b> · <i>too slow and you see the gaps</i></span>
            <span className="ma-label zl-keys">flick the drum</span>
          </div>
          <p className="zl-sr" aria-live="polite" data-zl-live />
        </div>
      </div>
    </div>
  );
}
