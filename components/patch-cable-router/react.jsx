// <PatchCableRouter routes={[["gmail", "slack"]]} onChange={({ routes }) => saveRoutes(routes)} />
// Same markup + class names as demo.html so style.css works unchanged. Verlet cords, jacks and the route list are the
// vanilla mount() from script.js: copy it next to this file as ./patch-cable-router.js.
import { useEffect, useRef } from "react";
import mountPatch from "./patch-cable-router.js";

export function PatchCableRouter({ routes = [["gmail", "slack"], ["stripe", "sheets"]], onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  const initial = routes.map((r) => r.join(":")).join(",");
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountPatch(el);
    const host = el.querySelector(".ma-patch-cable-router");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("patch:change", h);
    return () => { host.removeEventListener("patch:change", h); cleanup(); };
  }, [initial]);
  return (
    <div ref={ref}>
      <div className="ma-patch-cable-router ma-scene" data-patch data-routes={initial}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 448<span className="pc-long"> — patch cable router</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-pc-meta>{routes.length} routes live</span></div>
        <div className="pc-card">
          <div className="pc-side">
            <p className="pc-eyebrow">Integrations · automations</p>
            <h3 className="pc-title">Wire it <em>up</em></h3>
            <p className="pc-lede">Drag a cord from a source to where it should land. Pull a plug to stop the flow.</p>
            <ol className="pc-routes" data-pc-routes />
            <div className="pc-row">
              <button type="button" className="pc-test" data-pc-test>Test routes</button>
              <button type="button" className="pc-clear" data-pc-clear>Unplug all</button>
            </div>
            <div className="pc-caption"><span className="pc-capt"><b>Routes</b> · <i>if you can see the wire, you can trust it</i></span></div>
          </div>
          <div className="pc-bay" data-pc-bay>
            <canvas className="pc-canvas" data-pc-canvas aria-hidden="true" />
            <div className="pc-col-label is-src" aria-hidden="true">out · sources</div>
            <div className="pc-col-label is-dst" aria-hidden="true">in · destinations</div>
            <div className="pc-jacks" data-pc-jacks />
          </div>
          <p className="pc-sr" aria-live="polite" data-pc-live />
        </div>
      </div>
    </div>
  );
}
export default PatchCableRouter;
