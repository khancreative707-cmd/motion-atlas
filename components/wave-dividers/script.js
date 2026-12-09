import { loopWhileVisible, reduced } from "../../js/core.js";

const N = 64; // samples across the width
const f = (n) => n.toFixed(1);

/** Smooth closed area path under a sampled top edge (quadratic curves through midpoints). */
export function areaPath(ys) {
  const step = 1000 / (ys.length - 1);
  let d = `M0 100L0 ${f(ys[0])}`;
  for (let i = 0; i < ys.length - 1; i++) {
    const x0 = i * step, x1 = (i + 1) * step;
    d += `Q${f(x0)} ${f(ys[i])} ${f((x0 + x1) / 2)} ${f((ys[i] + ys[i + 1]) / 2)}`;
  }
  return d + `L1000 ${f(ys[ys.length - 1])}L1000 100Z`;
}

const GEN = {
  // three stacked swells with different wavelengths, speeds and phases
  layers: (t, layer) => {
    const base = [52, 36, 22][layer], amp = [14, 16, 18][layer];
    return Array.from({ length: N + 1 }, (_, i) => {
      const x = i / N;
      return base + Math.sin(x * (6 + layer * 1.6) + t * (0.9 + layer * 0.35) + layer * 1.7) * amp * 0.62
        + Math.sin(x * (13 - layer * 2) - t * (0.6 + layer * 0.2)) * amp * 0.38;
    });
  },
  // sum of drifting gaussian bumps, like slow metaballs rising out of the next section
  drips: (t, layer) => {
    const bumps = [0.06, 0.2, 0.34, 0.5, 0.63, 0.78, 0.92].map((c, k) => ({
      c: c + Math.sin(t * (0.3 + k * 0.07) + k * 2.1) * 0.045,
      h: 42 + Math.sin(t * (0.9 + k * 0.19) + k * 1.4) * 26 + layer * 8,
      w: 0.042 + 0.014 * Math.sin(t * 0.6 + k * 1.3) + layer * 0.012,
    }));
    return Array.from({ length: N + 1 }, (_, i) => {
      const x = i / N;
      let y = 94 - layer * 8;
      for (const b of bumps) y -= b.h * Math.exp(-(((x - b.c) / b.w) ** 2));
      return Math.max(4, y);
    });
  },
  // soft ridges from |sin|, with a slow tilt so the horizon drifts
  peaks: (t, layer) => Array.from({ length: N + 1 }, (_, i) => {
    const x = i / N;
    const ridge = 1 - Math.abs(Math.sin(x * Math.PI * (3.2 + layer * 1.3) + t * (0.5 + layer * 0.25) + layer));
    return 78 - layer * 12 - ridge * ridge * 46 + (x - 0.5) * 22 * Math.sin(t * 0.35);
  }),
};

export default function mount(root) {
  const host = root.querySelector(".ma-wave-dividers");
  if (!host) return () => {};
  const divs = [...host.querySelectorAll(".wd-div")].map((svg) => ({
    gen: GEN[svg.dataset.divider] || GEN.layers,
    speed: parseFloat(svg.dataset.speed) || 1,
    // paths in DOM order are back → front; layer 0 is the front (solid) one
    paths: [...svg.querySelectorAll("path")].reverse(),
  }));
  const render = (t) => divs.forEach((d) => d.paths.forEach((p, layer) => p.setAttribute("d", areaPath(d.gen(t * d.speed, layer)))));
  render(2);
  if (reduced()) return () => {};

  const btn = host.querySelector(".wd-pause");
  let paused = false, clock = 2, last = null;
  const onBtn = () => {
    paused = !paused;
    btn.setAttribute("aria-pressed", String(paused));
    btn.querySelector("span").textContent = paused ? "Play" : "Pause";
  };
  btn?.addEventListener("click", onBtn);
  const stop = loopWhileVisible(host, (t) => {
    const dt = last == null ? 0 : Math.min(0.05, t - last);
    last = t;
    if (paused) return;
    clock += dt;
    render(clock);
  });
  return () => { stop(); btn?.removeEventListener("click", onBtn); };
}
