// React: <ParticleField /> — wraps the vanilla canvas module (copy script.js as particle-field.js and js/core.js as core.js).
import { useEffect, useRef } from "react";
import mountParticles from "./particle-field.js";

export function ParticleField() {
  const ref = useRef(null);
  useEffect(() => mountParticles(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-particle-field ma-scene">
        <canvas className="mpf-canvas" role="img" aria-label="Particles forming the word Atlas" />
        <div className="ma-scene-meta tl" aria-hidden="true"><span className="ma-index">014</span><span className="ma-label">Particle field</span></div>
        <div className="ma-scene-meta tr" aria-hidden="true"><span className="ma-label mpf-count" /></div>
        <div className="mpf-ui">
          <p className="mpf-cap"><span><b>Particles</b> · <i>every dot equally unqualified</i></span></p>
          <div className="mpf-seg" role="group" aria-label="Particle mode">
            <button type="button" aria-pressed="true" data-mode="shape">Shape</button>
            <button type="button" aria-pressed="false" data-mode="flow">Flow</button>
          </div>
        </div>
      </div>
    </div>
  );
}
