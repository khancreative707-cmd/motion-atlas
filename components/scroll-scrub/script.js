// CSS does the scrubbing via animation-timeline; JS only (a) mirrors aria-valuenow and (b) drives --mss-p where unsupported.
export default function mount(root) {
  const vp = root.querySelector(".mss-viewport");
  const panel = root.querySelector(".mss-panel");
  const num = root.querySelector(".mss-num");
  const mode = root.querySelector(".mss-mode");
  if (!vp || !panel) return () => {};
  const native = typeof CSS !== "undefined" && CSS.supports && CSS.supports("animation-timeline: scroll()");
  if (mode) mode.textContent = native ? "CSS scroll()" : "JS fallback";
  let raf = 0;
  const update = () => {
    raf = 0;
    const max = vp.scrollHeight - vp.clientHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, vp.scrollTop / max)) : 0;
    if (!native) { panel.style.setProperty("--mss-p", p.toFixed(4)); panel.style.setProperty("--mss-n", Math.round(p * 100)); }
    num?.setAttribute("aria-valuenow", Math.round(p * 100));
  };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
  vp.addEventListener("scroll", onScroll, { passive: true });
  update();
  return () => { vp.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); panel.style.removeProperty("--mss-p"); panel.style.removeProperty("--mss-n"); };
}
