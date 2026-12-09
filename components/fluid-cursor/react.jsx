// React: <FluidCursor />  — wraps the vanilla WebGL simulation (copy script.js next to this file as fluid.js, and js/core.js as core.js).
import { useEffect, useRef } from "react";
import mountFluid from "./fluid.js";

export function FluidCursor({ title = "Ink,", aside = "in motion." }) {
  const ref = useRef(null);
  useEffect(() => mountFluid(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-fluid-cursor ma-scene">
        <canvas className="mfc-canvas" role="img" aria-label="Interactive ink simulation" />
        <div className="mfc-overlay" aria-hidden="true">
          <span className="mfc-kicker ma-label"><span className="mfc-dot" />Move to stir · tap to splash</span>
          <h3 className="mfc-title">{title} <em>{aside}</em></h3>
          <p className="mfc-cap"><span><b>Fluid</b> · <i>a very expensive way to spill</i></span></p>
        </div>
      </div>
    </div>
  );
}
