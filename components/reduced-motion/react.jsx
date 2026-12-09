// React: usePrefersReducedMotion() + an <Entrance> that degrades to a fade. Reuses style.css.
import { useEffect, useState } from "react";

export function usePrefersReducedMotion() {
  const q = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => typeof matchMedia !== "undefined" && matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

export function DeployCard({ simulateReduced = false }) {
  const system = usePrefersReducedMotion();
  const [run, setRun] = useState(0);
  const isReduced = system || simulateReduced;
  return (
    <div key={run} className={`ma-reduced-motion is-playing${isReduced ? " is-reduced" : ""}`} style={{ minHeight: 0 }}>
      <div className="mrm-stage" onClick={() => setRun((n) => n + 1)}>
        <div className="mrm-card mrm-anim mrm-rise">
          <div className="mrm-card-top">
            <img className="mrm-app" src="/assets/img/night-sm.webp" width="479" height="261" alt="" loading="lazy" decoding="async" />
            <div className="mrm-card-title"><b>Shipped</b><span>on a friday, bravely</span></div>
            <span className="mrm-badge mrm-anim mrm-pop">Live</span>
          </div>
          <ul className="mrm-list">
            {["Build finished in 38s", "Edge cache warmed", "Lighthouse 100"].map((t, i) => (
              <li key={t} className="mrm-anim mrm-slide" style={{ "--i": i }}><span className="mrm-tick" />{t}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
