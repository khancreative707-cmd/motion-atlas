// <WaveDivider kind="layers" next="var(--ma-surface)" height={84} />  — place at the bottom of a position:relative section.
import { useEffect, useRef } from "react";
import { areaPath } from "./waveDividers"; // copy script.js as waveDividers.js (exports areaPath + default mount)

const swell = (t, layer, N = 48) => Array.from({ length: N + 1 }, (_, i) => {
  const x = i / N, base = [52, 36, 22][layer], amp = [14, 16, 18][layer];
  return base + Math.sin(x * (6 + layer * 1.6) + t * (0.9 + layer * 0.35) + layer * 1.7) * amp * 0.62 + Math.sin(x * (13 - layer * 2) - t * (0.6 + layer * 0.2)) * amp * 0.38;
});

export function WaveDivider({ next = "var(--ma-surface)", height = 84, layers = 3, speed = 1 }) {
  const ref = useRef(null);
  useEffect(() => {
    const paths = [...ref.current.querySelectorAll("path")].reverse();
    const draw = (t) => paths.forEach((p, l) => p.setAttribute("d", areaPath(swell(t * speed, l))));
    draw(2);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf, visible = true, t0 = performance.now();
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); });
    const loop = () => { if (!visible) return; draw(2 + (performance.now() - t0) / 1000); raf = requestAnimationFrame(loop); };
    io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [speed]);
  return (
    <svg ref={ref} viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"
      style={{ position: "absolute", left: 0, right: 0, bottom: -1, width: "100%", height, fill: next }}>
      {Array.from({ length: layers }, (_, i) => <path key={i} style={{ opacity: [0.25, 0.5, 1].slice(-layers)[i] }} />)}
    </svg>
  );
}
