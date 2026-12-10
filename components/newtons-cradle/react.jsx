// <NewtonsCradle unread={2} auto={false} ref={api} onCount={(n) => setBadge(n)} />  then  api.current.push({ from: "Ana", text: "left a comment" })
// Same markup + class names as demo.html so style.css works unchanged. Pendulums, collisions and the delivery timing
// are the vanilla mount() from script.js (copy it next to this file as ./newtons-cradle.js).
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import mountCradle from "./newtons-cradle.js";

export const NewtonsCradle = forwardRef(function NewtonsCradle({ unread = 2, auto = false, onCount }, apiRef) {
  const ref = useRef(null);
  const cb = useRef(onCount);
  cb.current = onCount;
  useImperativeHandle(apiRef, () => ({
    push: (m) => ref.current?.querySelector(".ma-newtons-cradle")?.__nc?.push(m),
    clear: () => ref.current?.querySelector(".ma-newtons-cradle")?.__nc?.clear(),
  }), []);
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountCradle(el);
    const host = el.querySelector(".ma-newtons-cradle");
    const h = (e) => cb.current?.(e.detail.count);
    host.addEventListener("nc:count", h);
    return () => { host.removeEventListener("nc:count", h); cleanup(); };
  }, [unread, auto]);
  return (
    <div ref={ref}>
      <div className="ma-newtons-cradle ma-scene" data-nc-cradle data-unread={unread} data-auto={String(auto)}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 205<span className="nc-long"> — Newton's cradle inbox</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-nc-readout>{unread} unread</span></div>
        <div className="nc-card">
          <div className="nc-rig">
            <svg className="nc-svg" viewBox="0 0 420 300" role="button" tabIndex={0} aria-label={`Newton's cradle, ${unread} unread. Press to ping`} data-nc-svg>
              <defs data-nc-defs /><g data-nc-frame /><g data-nc-shadows /><g data-nc-strings className="nc-strings" /><g data-nc-balls />
            </svg>
          </div>
          <div className="nc-side">
            <div className="nc-top"><div>
              <p className="nc-eyebrow">Inbox · studio</p>
              <p className="nc-big"><span data-nc-count>{unread}</span> <em data-nc-word>unread, and counting</em></p>
            </div></div>
            <ol className="nc-list" data-nc-list aria-label="Messages" />
            <div className="nc-actions">
              <button type="button" className="nc-btn nc-btn-main" data-nc-ping>New message</button>
              <button type="button" className="nc-btn" data-nc-clear>Mark all read</button>
              <button type="button" className="nc-sound" data-nc-sound aria-pressed="false"><span className="nc-sound-dot" aria-hidden="true" /><span data-nc-sound-label>Clack off</span></button>
            </div>
            <div className="nc-caption"><span className="nc-cap"><b>Unread</b> · <i>momentum is conserved, attention isn't</i></span></div>
          </div>
          <p className="nc-sr" aria-live="polite" data-nc-live />
        </div>
      </div>
    </div>
  );
});
