// <GooeyMorphText words={["Design","*motion","Physics"]} />  — uses the classes in style.css (words prefixed * are serif italic)
import { useEffect, useRef, useState } from "react";

const parse = (w) => (w[0] === "*" ? { text: w.slice(1), it: true } : { text: w, it: false });

export function GooeyMorphText({ words = ["Design", "*motion", "Physics", "*craft", "Feeling"], morph = 1.1, hold = 1.8}) {
  const host = useRef(null), a = useRef(null), b = useRef(null);
  const [idx, setIdx] = useState(0);
  const id = "gm-threshold"; // keep ids unique if you render several
  const list = words.map(parse);
  const cur = list[idx], next = list[(idx + 1) % list.length];

  useEffect(() => {
    let raf, last = performance.now(), t = 0, phase = "hold";
    const set = (el, f) => { f = Math.max(f, 1e-4); el.style.filter = f >= 1 ? "" : `blur(${Math.min(8 / f - 8, 100)}px)`; el.style.opacity = `${Math.pow(f, 0.4) * 100}%`; };
    set(a.current, 1); b.current.style.opacity = 0;
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      if (phase === "hold") { host.current.style.setProperty("--gm-p", Math.min(1, t / hold)); if (t >= hold) { phase = "morph"; t = 0; } }
      if (phase === "morph") {
        const f = Math.min(1, t / morph), e = f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2;
        set(b.current, e); set(a.current, 1 - e); host.current.style.setProperty("--gm-p", 1 - f);
        if (f >= 1) { setIdx((i) => (i + 1) % list.length); return; } // re-runs effect with new idx
      }
      raf = requestAnimationFrame(tick);
    };
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [idx, list.length, morph, hold]);

  return (
    <div ref={host} className="ma-gooey-morph-text ma-scene">
      <svg className="gm-defs" aria-hidden="true" width="0" height="0"><filter id={id}>
        <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 36 -15" />
      </filter></svg>
      <p className="ma-scene-meta tl gm-cap"><b>Gooey morph</b> · <i>words that can’t commit</i></p>
      <div className="gm-title">
        <p className="gm-eyebrow"><span className="gm-eb-mono">Index · an atlas built for</span></p>
        <div className="gm-stage">
          <span className="gm-sr" aria-live="polite">{cur.text}</span>
          <div className="gm-text" aria-hidden="true" style={{ filter: `url(#${id})` }}>
            <span ref={a} className={"gm-a" + (cur.it ? " gm-it" : "")}>{cur.text}</span>
            <span ref={b} className={"gm-b" + (next.it ? " gm-it" : "")}>{next.text}</span>
          </div>
        </div>
        <div className="gm-rule" aria-hidden="true"><i /></div>
      </div>
      <div className="gm-bar">
        <span className="gm-tc ma-index" aria-hidden="true">TC</span>
        <div className="gm-dots" aria-hidden="true">{list.map((w, i) => <span key={i} data-on={i === idx ? "" : undefined}>{w.text}</span>)}</div>
        <span />
      </div>
    </div>
  );
}
