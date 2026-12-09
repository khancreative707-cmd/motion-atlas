// React: <AuroraShader>{content}</AuroraShader> — wraps the vanilla shader (copy script.js as aurora.js and js/core.js as core.js).
import { useEffect, useRef } from "react";
import mountAurora from "./aurora.js";

export function AuroraShader({ children }) {
  const ref = useRef(null);
  useEffect(() => mountAurora(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-aurora-shader">
        <canvas className="mas-canvas" aria-hidden="true" />
        <div className="mas-grain" aria-hidden="true" />
        <div className="mas-content">{children}</div>
      </div>
    </div>
  );
}
