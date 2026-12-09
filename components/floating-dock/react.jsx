// React magnifying dock. Same class names as style.css (wrap in <div className="ma-floating-dock">).
import { useEffect, useRef, useState } from "react";
import { spring } from "./core"; // copy js/core.js into your project

export function Dock({ apps, base = 48, max = 1.85, reach = 3.2, onOpen }) {
  const refs = useRef([]);
  const springs = useRef([]);
  const [bouncing, setBouncing] = useState(null);
  const fine = typeof matchMedia !== "undefined" && matchMedia("(pointer: fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    springs.current = refs.current.map((n) => spring(base, { stiffness: 380, damping: 30, onUpdate: (v) => n?.style.setProperty("--s", `${v}px`) }));
    return () => springs.current.forEach((s) => s.stop());
  }, [apps.length, base]);

  const around = (x) => refs.current.forEach((n, i) => {
    const r = n.getBoundingClientRect(), d = Math.abs(x - (r.left + r.width / 2)), R = base * reach;
    const f = d < R ? (1 + Math.cos((Math.PI * d) / R)) / 2 : 0;
    springs.current[i]?.set(base * (1 + (max - 1) * f));
  });
  const rest = () => springs.current.forEach((s) => s.set(base));
  const key = (e) => {
    const i = refs.current.indexOf(document.activeElement);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: apps.length - 1 }[e.key];
    if (next !== undefined) { e.preventDefault(); refs.current[(next + apps.length) % apps.length]?.focus(); }
  };

  return (
    <nav className="mfd-dock-wrap" aria-label="Dock">
      <ul className="mfd-dock" role="toolbar" aria-label="Applications" style={{ "--mfd-base": `${base}px` }} onKeyDown={key}
        onPointerMove={(e) => fine && e.pointerType === "mouse" && around(e.clientX)} onPointerLeave={rest}>
        {apps.map((a, i) => (
          <li className="mfd-slot" key={a.id}>
            <button ref={(n) => (refs.current[i] = n)} type="button" tabIndex={i === 0 ? 0 : -1} aria-label={a.running ? `${a.label} (open)` : a.label}
              className={`mfd-item${bouncing === a.id ? " is-bounce" : ""}`} data-running={a.running ? "" : undefined}
              onClick={() => { setBouncing(null); requestAnimationFrame(() => setBouncing(a.id)); onOpen?.(a); }}
              onAnimationEnd={() => setBouncing(null)}>
              <span className="mfd-icon" style={{ "--g": a.gradient }}>{a.icon}</span>
              <span className="mfd-tip" aria-hidden="true">{a.label}</span>
              <span className="mfd-dot" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
