// React: <FluidCursor />  — wraps the vanilla WebGL simulation (copy script.js next to this file as fluid.js, and js/core.js as core.js).
import { useEffect, useRef } from "react";
import mountFluid from "./fluid.js";

export function FluidCursor({ title = "Ink, in motion." }) {
  const ref = useRef(null);
  useEffect(() => mountFluid(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-fluid-cursor">
        <canvas className="mfc-canvas" role="img" aria-label="Interactive ink simulation" />
        <div className="mfc-overlay" aria-hidden="true">
          <span className="mfc-kicker">Stable fluids · WebGL</span>
          <h3 className="mfc-title">{title}</h3>
          <span className="mfc-hint"><span className="mfc-dot" />Move to stir · tap to splash</span>
        </div>
      </div>
    </div>
  );
}
