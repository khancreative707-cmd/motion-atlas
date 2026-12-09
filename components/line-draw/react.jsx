// <LineDraw speed={420} sequence>{<path className="ld-path" pathLength="1" d="..."/>}</LineDraw>
import { useEffect, useRef, useState } from "react";

export function LineDraw({ viewBox, speed = 420, sequence = false, title, children }) {
  const ref = useRef(null);
  const [run, setRun] = useState(0);
  useEffect(() => {
    const svg = ref.current;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let t = 0.15;
    svg.querySelectorAll(".ld-path").forEach((p, i) => {
      const d = Math.max(0.25, Math.min(2.6, p.getTotalLength() / speed));
      const w = sequence ? t : 0.15 + i * 0.14;
      p.style.setProperty("--d", `${d}s`); p.style.setProperty("--w", `${w}s`);
      t = w + d - 0.04;
    });
    svg.classList.add("is-armed");
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { svg.classList.remove("is-drawing"); void svg.getBBox(); svg.classList.add("is-drawing"); }
      else svg.classList.remove("is-drawing");
    }, { threshold: 0.35 });
    io.observe(svg);
    return () => io.disconnect();
  }, [speed, sequence, run]);
  return (
    <svg ref={ref} className="ld-svg" viewBox={viewBox} role="img" onClick={() => setRun((n) => n + 1)}>
      <title>{title}</title>
      {children}
    </svg>
  );
}
