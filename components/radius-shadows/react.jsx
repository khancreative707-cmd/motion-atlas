// React: <Squircle n={5}>…</Squircle> and a light-aware <Elevated level="lg" light="top-left" />.
import { useId, useMemo } from "react";

export function squirclePath(n = 5, steps = 72) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    pts.push(`${(0.5 + Math.sign(c) * Math.abs(c) ** (2 / n) * 0.5).toFixed(4)} ${(0.5 + Math.sign(s) * Math.abs(s) ** (2 / n) * 0.5).toFixed(4)}`);
  }
  return `M${pts.join(" L")} Z`;
}

export function Squircle({ n = 5, style, children, ...rest }) {
  const id = useId().replace(/:/g, "");
  const d = useMemo(() => squirclePath(n), [n]);
  return (
    <>
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <clipPath id={id} clipPathUnits="objectBoundingBox"><path d={d} /></clipPath>
      </svg>
      <div style={{ clipPath: `url(#${id})`, ...style }} {...rest}>{children}</div>
    </>
  );
}

const LIGHT = { "top-left": [0.75, 0.9], top: [0, 1], "top-right": [-0.75, 0.9], overhead: [0, 0.2] };

// Wrap cards in <div className="ma-radius-shadows" data-light={light}> to reuse style.css,
// or use this standalone version:
export function Elevated({ level = "lg", light = "top", children }) {
  const [lx, ly] = LIGHT[light];
  const L = { sm: [[1, 1, 0, 0.3], [2, 4, -1, 0.25]], md: [[1, 1, 0, 0.25], [4, 8, -2, 0.3], [12, 24, -8, 0.35]], lg: [[2, 2, 0, 0.2], [8, 16, -4, 0.3], [24, 48, -12, 0.45]], xl: [[4, 6, 0, 0.2], [16, 32, -8, 0.35], [48, 96, -24, 0.55]] }[level];
  const boxShadow = L.map(([o, b, s, a]) => `${lx * o}px ${ly * o}px ${b}px ${s}px hsl(var(--ma-shadow-color) / ${a})`).join(", ") + ", var(--ma-highlight)";
  return <div className="ma-card" style={{ boxShadow, transition: "box-shadow 700ms var(--ma-ease-out)" }}>{children}</div>;
}
