// <PaperAirplane placeholder="Dear editor…" onSent={({ text, count }) => post(text)} />
// Same markup + class names as demo.html so style.css works unchanged. The phugoid flight is the vanilla mount() from
// script.js (copy it next to this file as ./paper-airplane.js); it reads the textarea and fires `pa:sent` on landing.
import { useEffect, useRef } from "react";
import mountPaperAirplane from "./paper-airplane.js";

export function PaperAirplane({ placeholder = "Dear editor, regarding the thing you published…", initial = "", onSent }) {
  const ref = useRef(null);
  const cb = useRef(onSent);
  cb.current = onSent;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountPaperAirplane(el);
    const host = el.querySelector(".ma-paper-airplane");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("pa:sent", fn);
    return () => { host.removeEventListener("pa:sent", fn); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-paper-airplane ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 35<span className="pa-long"> — Paper airplane send</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-pa-count>00 sent</span></div>
        <div className="pa-stage" data-pa-stage>
          <div className="pa-outbox" data-pa-outbox><span className="ma-label">Outbox</span><b className="pa-slot" aria-hidden="true" /></div>
          <form className="pa-card" data-pa-form autoComplete="off">
            <label className="pa-head ma-label" htmlFor="pa-msg">To: the editor · <span data-pa-left>140</span> left</label>
            <textarea id="pa-msg" className="pa-field" data-pa-field rows={4} maxLength={140} placeholder={placeholder} defaultValue={initial} />
            <div className="pa-row">
              <span className="pa-status ma-label" data-pa-status role="status" aria-live="polite">Ready</span>
              <button type="submit" className="pa-send" data-pa-send><span>Send</span>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M3 11.5 21 3l-6 18-3.5-7z" fill="currentColor" /></svg></button>
            </div>
          </form>
          <canvas className="pa-canvas" aria-hidden="true" />
        </div>
        <div className="pa-caption"><span className="pa-cap"><b>Send</b> · <i>folded, not fired</i></span><span className="ma-label">enter on the button throws it</span></div>
      </div>
    </div>
  );
}
