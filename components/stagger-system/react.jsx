// React: useStagger(ref, { from, step, dir }) — runs the entrance on mount and whenever options change.
import { useEffect, useRef } from "react";
import { springToLinear } from "./core";

const FROM = { up: "translateY(22px) scale(.96)", down: "translateY(-22px) scale(.96)", left: "translateX(26px) scale(.96)", right: "translateX(-26px) scale(.96)", scale: "scale(.4)" };

export function useStagger(ref, { from = "center", step = 45, dir = "up", selector = ":scope > *" } = {}, deps = []) {
  useEffect(() => {
    const items = [...ref.current.querySelectorAll(selector)];
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tops = [...new Set(items.map((n) => n.offsetTop))].sort((a, b) => a - b);
    const lefts = [...new Set(items.map((n) => n.offsetLeft))].sort((a, b) => a - b);
    const pos = items.map((n) => [tops.indexOf(n.offsetTop), lefts.indexOf(n.offsetLeft)]);
    const R = tops.length - 1, C = lefts.length - 1;
    const o = from === "end" ? [R, C] : from === "center" ? [R / 2, C / 2] : [0, 0];
    const max = Math.hypot(R, C);
    const { easing, duration } = springToLinear({ stiffness: 240, damping: 20 });
    const anims = items.map((n, i) => {
      const d = from === "random" ? Math.random() * max * step : Math.hypot(pos[i][0] - o[0], pos[i][1] - o[1]) * step;
      return reduce
        ? n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, fill: "both" })
        : n.animate([{ opacity: 0, transform: FROM[dir] }, { opacity: 1, transform: "none" }], { duration, delay: d, easing, fill: "both" });
    });
    return () => anims.forEach((a) => a.cancel());
  }, [from, step, dir, ...deps]);
}

export function StaggerGrid({ count = 32, from = "center" }) {
  const ref = useRef(null);
  useStagger(ref, { from });
  return (
    <div className="ma-stagger-system" style={{ minHeight: 0 }}>
      <div className="mss2-stage"><div className="mss2-grid" ref={ref}>
        {Array.from({ length: count }, (_, i) => <div key={i} className="mss2-tile" style={{ "--n": i }} />)}
      </div></div>
    </div>
  );
}
