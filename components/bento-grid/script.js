import { reduced } from "../../js/core.js";

/** Sample a damped spring (0 → 1) at 60fps; returns progress samples ending at exactly 1. */
function springSamples({ stiffness = 260, damping = 26, mass = 1 } = {}) {
  const out = [0]; let x = 0, v = 0; const dt = 1 / 60;
  for (let i = 0; i < 180; i++) {
    for (let k = 0; k < 4; k++) { const f = -stiffness * (x - 1) - damping * v; v += (f / mass) * (dt / 4); x += v * (dt / 4); }
    out.push(x);
    if (i > 10 && Math.abs(v) < 0.002 && Math.abs(x - 1) < 0.002) break;
  }
  out[out.length - 1] = 1;
  return out;
}

/**
 * FLIP with scale correction: the card animates translate + scale from its old box to its new one,
 * and its content wrapper counter-scales on the same samples so text never squashes.
 */
export function flip(cards, change, { spring = { stiffness: 260, damping: 26 } } = {}) {
  const first = cards.map((c) => c.getBoundingClientRect());
  cards.forEach((c) => { c.getAnimations().forEach((a) => a.cancel()); c.firstElementChild?.getAnimations().forEach((a) => a.cancel()); });
  change();
  if (reduced()) return;
  const last = cards.map((c) => c.getBoundingClientRect());
  const p = springSamples(spring);
  const duration = p.length * (1000 / 60);
  cards.forEach((card, i) => {
    const f = first[i], l = last[i];
    if (!l.width || !l.height) return;
    const dx = f.left - l.left, dy = f.top - l.top, sx = f.width / l.width, sy = f.height / l.height;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.005 && Math.abs(sy - 1) < 0.005) return;
    const outer = [], inner = [];
    p.forEach((t) => {
      const scx = Math.max(0.05, sx + (1 - sx) * t), scy = Math.max(0.05, sy + (1 - sy) * t);
      outer.push({ transform: `translate(${dx * (1 - t)}px, ${dy * (1 - t)}px) scale(${scx}, ${scy})` });
      inner.push({ transform: `scale(${1 / scx}, ${1 / scy})` });
    });
    card.animate(outer, { duration, easing: "linear" });
    card.firstElementChild?.animate(inner, { duration, easing: "linear" });
  });
}

export default function mount(root) {
  const el = root.querySelector(".ma-bento-grid");
  if (!el) return () => {};
  const cards = [...el.querySelectorAll(".mbg-card")];
  const sw = el.querySelector(".mbg-switch");
  const btns = [...sw.querySelectorAll("button")];
  const readout = el.querySelector(".mbg-readout");
  const labels = { bento: "4 × 3 · dense", masonry: "3 cols · flow" };

  const set = (layout, focus) => {
    if (el.dataset.layout === layout) return;
    btns.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.set === layout)));
    if (focus) btns.find((b) => b.dataset.set === layout)?.focus();
    flip(cards, () => { el.dataset.layout = layout; });
    if (readout) readout.textContent = labels[layout] || layout;
  };
  const onClick = (e) => { const b = e.target.closest("button[data-set]"); if (b) set(b.dataset.set); };
  const onKey = (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    set(el.dataset.layout === "bento" ? "masonry" : "bento", true);
  };
  sw.addEventListener("click", onClick);
  sw.addEventListener("keydown", onKey);

  return () => {
    sw.removeEventListener("click", onClick);
    sw.removeEventListener("keydown", onKey);
    cards.forEach((c) => { c.getAnimations().forEach((a) => a.cancel()); c.firstElementChild?.getAnimations().forEach((a) => a.cancel()); });
  };
}
