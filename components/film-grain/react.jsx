// React: <FilmGrain intensity={0.5} animated>{scene}</FilmGrain>  (uses style.css classes)
import { useState } from "react";

export function FilmGrain({ children, intensity = 0.5, animated = true }) {
  return (
    <div className={`ma-film-grain${animated ? "" : " is-static"}`} style={{ "--grain": intensity }}>
      <figure className="mfg-scene">
        {children}
        <div className="mfg-grain" aria-hidden="true" />
        <div className="mfg-vignette" aria-hidden="true" />
      </figure>
    </div>
  );
}

export function FilmGrainControls() {
  const [v, setV] = useState(50); const [anim, setAnim] = useState(true);
  return (
    <>
      <FilmGrain intensity={v / 100} animated={anim}><img className="mfg-photo" src="/assets/img/dunes.webp" alt="" /></FilmGrain>
      <div className="ma-film-grain" style={{ "--grain": v / 100, minHeight: 0 }}>
        <div className="mfg-controls">
          <label className="mfg-slider"><span>Grain</span>
            <input type="range" min="0" max="100" value={v} onChange={(e) => setV(+e.target.value)} /><output>{v}%</output></label>
          <div className="mfg-seg" role="group" aria-label="Grain mode">
            <button aria-pressed={anim} onClick={() => setAnim(true)}>Animated</button>
            <button aria-pressed={!anim} onClick={() => setAnim(false)}>Static</button>
          </div>
        </div>
      </div>
    </>
  );
}
