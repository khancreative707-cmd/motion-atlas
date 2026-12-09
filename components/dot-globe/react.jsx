// React: <DotGlobe /> — wraps the vanilla canvas module (copy script.js as dot-globe.js and js/core.js as core.js).
import { useEffect, useRef } from "react";
import mountGlobe from "./dot-globe.js";

export function DotGlobe({ title = "Everywhere, at once." }) {
  const ref = useRef(null);
  useEffect(() => mountGlobe(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-dot-globe">
        <div className="mdg-glow" aria-hidden="true" />
        <canvas className="mdg-canvas" role="img" aria-label="Rotating globe with connection arcs" />
        <div className="mdg-copy"><h3 className="mdg-title">{title}</h3></div>
      </div>
    </div>
  );
}
