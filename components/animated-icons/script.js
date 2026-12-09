// Only flips aria-pressed and swaps labels; every animation lives in style.css.
export default function mount(root) {
  const tiles = [...root.querySelectorAll(".ai-tile")];
  const timers = new Set();
  const apply = (b, on) => {
    b.setAttribute("aria-pressed", String(on));
    const label = on ? b.dataset.on : b.dataset.off;
    const el = b.querySelector(".ai-label");
    if (el) el.textContent = label;
    b.setAttribute("aria-label", label);
  };
  tiles.forEach((b) => apply(b, b.getAttribute("aria-pressed") === "true"));
  const onClick = (e) => {
    const b = e.target.closest(".ai-tile");
    if (!b || !root.contains(b)) return;
    const on = b.getAttribute("aria-pressed") !== "true";
    apply(b, on);
    if (b.dataset.copy && on) {
      try { navigator.clipboard?.writeText(b.dataset.copy).catch(() => {}); } catch (_) { /* clipboard unavailable */ }
      const id = setTimeout(() => { timers.delete(id); apply(b, false); }, 1600);
      timers.add(id);
    }
  };
  root.addEventListener("click", onClick);
  return () => { root.removeEventListener("click", onClick); timers.forEach(clearTimeout); timers.clear(); };
}
