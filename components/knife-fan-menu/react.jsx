// <KnifeFanMenu onEvent={(type, detail) => applyEdit(detail.id)} />
// Same markup + class names as demo.html so style.css works unchanged. The backspring cam, thumb-held fan and menu twin
// are the vanilla mount() from script.js — copy it next to this file as ./knife-fan-menu.js (edit TOOLS there).
// onEvent receives "kf:select" (detail.id, label); the effect returns mount()'s cleanup.
import { useEffect, useRef } from "react";
import mount from "./knife-fan-menu.js";

export function KnifeFanMenu({ onEvent }) {
  const ref = useRef(null);
  const cb = useRef(onEvent);
  cb.current = onEvent;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mount(el);
    const host = el.firstElementChild;
    const h = (e) => cb.current?.(e.type, e.detail);
    const types = ["kf:select"];
    types.forEach((t) => host.addEventListener(t, h));
    return () => { types.forEach((t) => host.removeEventListener(t, h)); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-knife-fan-menu ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 327<span className="kf-long"> — Knife fan menu</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-kf-meta>5 tools · folded</span></div>
      
        <div className="kf-card">
          <div className="kf-head">
            <p className="kf-eyebrow">Photo · quick edits</p>
            <h3 className="kf-title">Every tool, <em>one pocket.</em></h3>
          </div>
      
          <figure className="kf-photo">
            <div className="kf-frame"><img data-kf-img alt="Black dunes in amber light" width="480" height="360" decoding="async" /></div>
            <figcaption className="kf-fig"><span className="ma-index">img_2041 · dunes</span><span className="ma-index" data-kf-state>original</span></figcaption>
          </figure>
      
          <div className="kf-menu-wrap">
            <button type="button" className="kf-open" data-kf-open aria-expanded="false" aria-controls="">Fan the tools</button>
            <ul className="kf-menu" role="menu" aria-label="Photo tools" data-kf-menu />
          </div>
      
          <div className="kf-stage" data-kf-stage>
            <div className="kf-world" data-kf-world>
              <svg className="kf-svg" viewBox="0 0 520 340" aria-hidden="true" data-kf-svg />
            </div>
          </div>
      
          <div className="kf-caption">
            <span className="kf-cap"><b>Pocket knife</b> · <i>past halfway, the backspring decides</i></span>
            <span className="ma-label kf-keys">tap the handle · drag a tool</span>
          </div>
          <p className="kf-sr" aria-live="polite" data-kf-live />
        </div>
      </div>
    </div>
  );
}
