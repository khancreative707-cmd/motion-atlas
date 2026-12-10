// <SlidingShoji onChange={({ index, id, title }) => setRoom(id)} />
// Same markup + class names as demo.html so style.css works unchanged. The panel physics is the vanilla mount() from
// script.js (copy it next to this file as ./sliding-shoji.js, with ../../js/core.js as ./core.js); it builds the tabs,
// bays and doors and fires `ss:change` on the host.
import { useEffect, useRef } from "react";
import mountShoji from "./sliding-shoji.js";

export function SlidingShoji({ onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountShoji(el);
    const host = el.querySelector(".ma-sliding-shoji");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("ss:change", fn);
    return () => { host.removeEventListener("ss:change", fn); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-sliding-shoji ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 600<span className="ss-long"> — Sliding shoji</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-ss-meta>bay 01 · open</span></div>
        <div className="ss-card">
          <div className="ss-head">
            <p className="ss-eyebrow">Ryokan stay · choose a room</p>
            <h3 className="ss-title">Slide a screen <em>to change rooms.</em></h3>
          </div>
          <div className="ss-house">
            <div className="ss-lintel" role="tablist" aria-label="Rooms" data-ss-tabs />
            <div className="ss-frame" data-ss-frame>
              <div className="ss-rooms" data-ss-rooms aria-hidden="true" />
              <div className="ss-track back" aria-hidden="true" />
              <div className="ss-track front" aria-hidden="true" />
              <div className="ss-panels" data-ss-panels aria-hidden="true" />
            </div>
            <div className="ss-sill" aria-hidden="true" />
          </div>
          <div className="ss-panel" role="tabpanel" data-ss-panel tabIndex={0}>
            <div className="ss-copy">
              <h4 className="ss-room" data-ss-room />
              <p className="ss-line" data-ss-line />
            </div>
            <div className="ss-side">
              <span className="ma-label" data-ss-roommeta />
              <button type="button" className="ss-book" data-ss-book>Hold this room</button>
            </div>
          </div>
          <div className="ss-caption">
            <span className="ss-cap"><b>Shoji tabs</b> · <i>walls that agree to move</i></span>
            <span className="ma-label ss-keys">tap a label · fling a screen</span>
          </div>
          <p className="ss-sr" aria-live="polite" data-ss-live />
        </div>
      </div>
    </div>
  );
}
