// React: <AuroraShader>{content}</AuroraShader> — wraps the vanilla shader (copy script.js as aurora.js and js/core.js as core.js).
import { useEffect, useRef } from "react";
import mountAurora from "./aurora.js";

export function AuroraShader({ children }) {
  const ref = useRef(null);
  useEffect(() => mountAurora(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-aurora-shader ma-scene">
        <canvas className="mas-canvas" aria-hidden="true" />
        <div className="mas-scrim" aria-hidden="true" />
        <div className="ma-scene-meta tl" aria-hidden="true"><span className="ma-index">001</span><span className="ma-label">Aurora<span className="mas-long"> · fragment shader</span></span></div>
        <div className="ma-scene-meta tr" aria-hidden="true"><span className="ma-label">t+ <b className="mas-clock">00:00.0</b></span></div>
        <div className="mas-content">
          {children ?? (
            <>
              <span className="ma-label mas-kicker"><span className="mas-dot" />Light study · 09.12.26</span>
              <h3 className="mas-title">Light that moves <em>like <span className="ma-hl">weather</span>.</em></h3>
              <p className="mas-sub">One fragment shader, four octaves of noise, zero opinions about the forecast.</p>
              <div className="mas-actions"><button className="ma-btn-signal">Request access</button><button className="ma-btn-quiet">View shader</button></div>
            </>
          )}
        </div>
        <div className="mas-caption" aria-hidden="true"><span><b>Aurora</b> · <i>weather, but on purpose</i></span><span className="ma-label mas-hint">move cursor · light follows</span></div>
      </div>
    </div>
  );
}
