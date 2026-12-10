// <DrawerPullDetails onToggle={({ index, id, open }) => track(id, open)} />
// Same markup + class names as demo.html so style.css works unchanged. The drawer physics is the vanilla mount() from
// script.js (copy it next to this file as ./drawer-pull-details.js, with ../../js/core.js as ./core.js); it builds the
// drawers (accordion buttons + regions) and fires `dp:toggle` on the host.
import { useEffect, useRef } from "react";
import mountDrawers from "./drawer-pull-details.js";

export function DrawerPullDetails({ onToggle }) {
  const ref = useRef(null);
  const cb = useRef(onToggle);
  cb.current = onToggle;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountDrawers(el);
    const host = el.querySelector(".ma-drawer-pull-details");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("dp:toggle", fn);
    return () => { host.removeEventListener("dp:toggle", fn); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-drawer-pull-details ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 602<span className="dp-long"> — Drawer pull details</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-dp-meta>all drawers shut</span></div>
        <div className="dp-card">
          <div className="dp-head">
            <p className="dp-eyebrow">Oak chest · product details</p>
            <h3 className="dp-title">Pull a drawer <em>to read the fine print.</em></h3>
            <p className="dp-lede">Solid oak, four drawers, one rule: only one comes out at a time, so nothing tips over. Including you.</p>
            <dl className="dp-spec">
              <div><dt>Price</dt><dd>€ 1 240</dd></div>
              <div><dt>Lead time</dt><dd>6 weeks</dd></div>
              <div><dt>Made in</dt><dd>Porto</dd></div>
            </dl>
          </div>
          <div className="dp-chest" data-dp-chest>
            <div className="dp-top" aria-hidden="true" />
            <div className="dp-drawers" data-dp-drawers />
            <div className="dp-plinth" aria-hidden="true"><i /><i /></div>
          </div>
          <div className="dp-caption">
            <span className="dp-cap"><b>Soft-close drawers</b> · <i>slam it, it won't let you</i></span>
            <span className="ma-label dp-keys">tap a front · drag a pull</span>
          </div>
          <p className="dp-sr" aria-live="polite" data-dp-live />
        </div>
      </div>
    </div>
  );
}
