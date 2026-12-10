// <HangingMobile /> — counterbalanced mobile nav. Same markup + class names as demo.html so style.css works unchanged.
// The torque physics is the vanilla mount() from script.js (copy it next to this file as ./hanging-mobile.js).
// Replace ROOMS in that file with your routes (and the TREE nesting) and call its select(i) from your router.
import { useEffect, useRef } from "react";
import mountMobile from "./hanging-mobile.js";

export function HangingMobile() {
  const ref = useRef(null);
  useEffect(() => mountMobile(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-hanging-mobile ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 40<span className="hm-long"> — Hanging mobile nav</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-hm-readout>room 1 / 5</span></div>
        <div className="hm-card">
          <div className="hm-stage" data-hm-stage>
            <svg className="hm-svg" viewBox="0 0 600 340" aria-hidden="true" focusable="false" data-hm-svg preserveAspectRatio="xMidYMin meet" />
            <div className="hm-leaves" role="group" aria-label="Rooms" data-hm-leaves />
          </div>
          <div className="hm-info">
            <p className="hm-eyebrow" data-hm-eyebrow>Room 1</p>
            <p className="hm-title"><span data-hm-title>Studio</span></p>
            <p className="hm-blurb" data-hm-blurb />
          </div>
          <p className="hm-sr" aria-live="polite" data-hm-live />
        </div>
      </div>
    </div>
  );
}
