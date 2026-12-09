// React: <HoloCard name="Night Shift" no="014" img="/assets/img/night-sm.webp" title="Wet Neon" text="…" foot="Rare · 14/88" />
// Copy script.js as holo.js (it rigs every .mhc-card inside the element you pass) and js/core.js as core.js.
import { useEffect, useRef } from "react";
import mountHolo from "./holo.js";

export function HoloCard({ name, no, img, title, text, foot }) {
  const ref = useRef(null);
  useEffect(() => mountHolo(ref.current), []);
  return (
    <div ref={ref} className="ma-holo-card" style={{ minHeight: 0, padding: 0, background: "none" }}>
      <div className="mhc-wrap">
        <article className="mhc-card" tabIndex={0} aria-label={`Holographic card: ${name}`}>
          <div className="mhc-face">
            <header className="mhc-head"><span className="mhc-name">{name}</span><span className="mhc-hp">{no}</span></header>
            <div className="mhc-art"><img src={img} alt="" loading="lazy" decoding="async" /></div>
            <p className="mhc-text"><b>{title}</b> {text}</p>
            <footer className="mhc-foot"><span>{foot}</span><span className="mhc-gem" /></footer>
          </div>
          <div className="mhc-foil" aria-hidden="true" /><div className="mhc-sparkle" aria-hidden="true" /><div className="mhc-glare" aria-hidden="true" />
        </article>
      </div>
    </div>
  );
}
