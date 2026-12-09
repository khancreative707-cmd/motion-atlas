// React: <ParticleField /> — wraps the vanilla canvas module (copy script.js as particle-field.js and js/core.js as core.js).
import { useEffect, useRef } from "react";
import mountParticles from "./particle-field.js";

export function ParticleField() {
  const ref = useRef(null);
  useEffect(() => mountParticles(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-particle-field">
        <canvas className="mpf-canvas" role="img" aria-label="Particles forming the word ATLAS" />
        <div className="mpf-ui">
          <div className="mpf-seg" role="group" aria-label="Particle mode">
            <button type="button" aria-pressed="true" data-mode="shape">Shape</button>
            <button type="button" aria-pressed="false" data-mode="flow">Flow</button>
          </div>
          <span className="mpf-count" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
