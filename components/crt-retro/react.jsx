// React: <CRT phosphor="amber" title="MOTION//ATLAS">{children}</CRT>
import { useEffect, useRef, useState } from "react";

export function CRT({ title = "MOTION//ATLAS", phosphor = "green", children }) {
  const screen = useRef(null);
  const [glitch, setGlitch] = useState(false);
  const fire = () => { if (glitch || matchMedia("(prefers-reduced-motion: reduce)").matches) return; setGlitch(true); setTimeout(() => setGlitch(false), 340); };
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let t, vis = false;
    const loop = () => { t = setTimeout(() => { if (vis) fire(); loop(); }, 3500 + Math.random() * 3500); };
    const io = new IntersectionObserver(([e]) => { vis = e.isIntersecting; });
    io.observe(screen.current); loop();
    return () => { clearTimeout(t); io.disconnect(); };
  }, []);
  return (
    <div className="ma-crt-retro" data-phosphor={phosphor}>
      <div className="mcr-bezel">
        <div ref={screen} className={`mcr-screen${glitch ? " is-glitch" : ""}`} tabIndex={0} onPointerEnter={fire} onFocus={fire}>
          <div className="mcr-content">{children}<h3 className="mcr-title" data-text={title}>{title}</h3></div>
          <div className="mcr-scan" aria-hidden="true" /><div className="mcr-roll" aria-hidden="true" /><div className="mcr-glass" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
