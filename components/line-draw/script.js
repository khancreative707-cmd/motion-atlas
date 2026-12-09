import { reduced } from "../../js/core.js";

/** Writes per-stroke duration (--d) and delay (--w) from real path lengths. Returns total time in s. */
export function prepare(svg) {
  const speed = parseFloat(svg.dataset.speed) || 420; // svg units per second
  const seq = svg.dataset.draw === "sequence";
  let t = 0.15, end = 0;
  svg.querySelectorAll(".ld-path").forEach((p, i) => {
    let len = 100;
    try { len = p.getTotalLength(); } catch (_) { /* not rendered yet */ }
    const d = Math.max(0.25, Math.min(2.6, len / speed));
    const w = seq ? t : 0.15 + i * 0.14;
    p.style.setProperty("--d", `${d.toFixed(3)}s`);
    p.style.setProperty("--w", `${w.toFixed(3)}s`);
    t = w + d - (seq ? 0.04 : 0);
    end = Math.max(end, w + d);
  });
  svg.querySelectorAll(".ld-fill, .ld-dot").forEach((f) => f.style.setProperty("--fw", `${(end * 0.7).toFixed(3)}s`));
  return end;
}

export default function mount(root) {
  const svgs = [...root.querySelectorAll(".ld-svg")];
  const replayBtn = root.querySelector(".ld-replay");
  if (!svgs.length || reduced()) return () => {};
  svgs.forEach((s) => { prepare(s); s.classList.add("is-armed"); });

  const draw = (svg) => {
    svg.classList.remove("is-drawing");
    void svg.getBoundingClientRect(); // restart CSS animations
    svg.classList.add("is-drawing");
  };
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting && e.intersectionRatio > 0.3) { if (!e.target.classList.contains("is-drawing")) draw(e.target); }
      else if (!e.isIntersecting) e.target.classList.remove("is-drawing"); // re-arm once fully out of view
    });
  }, { threshold: [0, 0.35] });
  svgs.forEach((s) => io.observe(s));

  const onReplay = () => svgs.forEach(draw);
  replayBtn?.addEventListener("click", onReplay);
  return () => {
    io.disconnect();
    replayBtn?.removeEventListener("click", onReplay);
    svgs.forEach((s) => s.classList.remove("is-armed", "is-drawing"));
  };
}
