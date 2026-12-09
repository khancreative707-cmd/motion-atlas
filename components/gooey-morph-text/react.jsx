// <GooeyMorphText words={["Design","Motion","Physics"]} />  — uses the classes in style.css
import { useEffect, useRef, useState } from "react";

export function GooeyMorphText({ words = ["Design", "Motion", "Physics", "Craft", "Feeling"], morph = 1.1, hold = 1.6 }) {
  const a = useRef(null), b = useRef(null);
  const [idx, setIdx] = useState(0);
  const id = "gm-threshold"; // keep ids unique if you render several

  useEffect(() => {
    let raf, last = performance.now(), t = 0, phase = "hold";
    const set = (el, f) => { f = Math.max(f, 1e-4); el.style.filter = f >= 1 ? "" : `blur(${Math.min(8 / f - 8, 100)}px)`; el.style.opacity = `${Math.pow(f, 0.4) * 100}%`; };
    set(a.current, 1); b.current.style.opacity = 0;
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      if (phase === "hold" && t >= hold) { phase = "morph"; t = 0; }
      if (phase === "morph") {
        const f = Math.min(1, t / morph);
        set(b.current, f); set(a.current, 1 - f);
        if (f >= 1) { setIdx((i) => (i + 1) % words.length); phase = "hold"; t = 0; return; } // re-runs effect with new idx
      }
      raf = requestAnimationFrame(tick);
    };
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [idx, words, morph, hold]);

  return (
    <div className="ma-gooey-morph-text">
      <svg className="gm-defs" aria-hidden="true" width="0" height="0"><filter id={id}>
        <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 36 -15" />
      </filter></svg>
      <div className="gm-stage">
        <span className="gm-sr" aria-live="polite">{words[idx]}</span>
        <div className="gm-text" aria-hidden="true" style={{ filter: `url(#${id})` }}>
          <span ref={a} className="gm-a">{words[idx]}</span>
          <span ref={b} className="gm-b">{words[(idx + 1) % words.length]}</span>
        </div>
      </div>
    </div>
  );
}
