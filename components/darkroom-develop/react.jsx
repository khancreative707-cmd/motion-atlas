// <DarkroomDevelop src="/hero.jpg" alt="…" progress={0.4} onFixed={() => …} />
// Same markup and class names as demo.html (style.css works unchanged). The developer simulation, safelight,
// input, offscreen pause and cleanup live in this folder's script.js — copy it beside this file and point its
// "../../js/core.js" import at your copy of core.js. Pass progress from your loader; omit it to simulate.
import { useEffect, useRef } from "react";
import mount from "./script.js";

export default function DarkroomDevelop({ src, alt = "", progress, onFixed }) {
  const ref = useRef(null);
  const cb = useRef(onFixed); cb.current = onFixed;
  useEffect(() => {
    const cleanup = mount(ref.current);
    const host = ref.current.querySelector(".ma-darkroom-develop");
    const fn = (e) => cb.current && cb.current(e.detail);
    host.addEventListener("dr:fixed", fn);
    if (src) host.dispatchEvent(new CustomEvent("dr:load", { detail: { src, alt } }));
    return () => { host.removeEventListener("dr:fixed", fn); cleanup(); };
  }, [src]);
  useEffect(() => {
    if (progress == null) return;
    ref.current.querySelector(".ma-darkroom-develop").dispatchEvent(new CustomEvent("dr:progress", { detail: { p: progress } }));
  }, [progress]);
  return (
    <div ref={ref}>
      <div className="ma-darkroom-develop ma-scene" data-simulate={String(progress == null)}>
        <span data-dr-hint hidden />
        <div className="dr-wrap">
          <div className="dr-copy">
            <dl className="dr-read">
              <div><dt>Bath</dt><dd data-dr-stage>Developer</dd></div>
              <div><dt>Time</dt><dd data-dr-time>0:00.0</dd></div>
              <div><dt>Loaded</dt><dd data-dr-p>0%</dd></div>
            </dl>
            <div className="dr-ctrl">
              <button type="button" className="dr-btn dr-primary" data-dr-next>New sheet</button>
              <button type="button" className="dr-btn" data-dr-rock>Agitate</button>
            </div>
          </div>
          <figure className="dr-tray" tabIndex={0} role="img" aria-label="Developing photo" aria-busy="true">
            <canvas aria-hidden="true" />
            <span className="dr-bar" aria-hidden="true"><i data-dr-bar /></span>
          </figure>
        </div>
        <p className="dr-sr" aria-live="polite" data-dr-live />
      </div>
    </div>
  );
}
