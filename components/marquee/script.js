import { reduced } from "../../js/core.js";

// Optional enhancement: the loop itself is pure CSS. This only eases playbackRate.
export default function mount(root) {
  const host = root.querySelector(".ma-marquee");
  if (!host || reduced()) return () => {};
  const hoverRate = parseFloat(host.dataset.hoverRate) || 0.18;
  const rows = [...host.querySelectorAll(".mq-row")].map((row) => {
    const track = row.querySelector(".mq-track");
    const anim = track && track.getAnimations ? track.getAnimations()[0] : null;
    return { row, anim, hover: false, rate: 1 };
  }).filter((r) => r.anim);
  if (!rows.length) return () => {};
  host.classList.add("is-enhanced");

  const rateEl = host.querySelector("[data-mq-rate]");
  let dir = 1, paused = false, raf = 0, last = 0, shown = "";
  const step = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    const k = 1 - Math.exp(-dt * 4.5);
    let moving = false;
    for (const r of rows) {
      const target = paused ? 0 : dir * (r.hover ? hoverRate : 1);
      r.rate += (target - r.rate) * k;
      if (Math.abs(target - r.rate) < 0.002) r.rate = target; else moving = true;
      r.anim.playbackRate = r.rate;
    }
    if (rateEl) { const v = `${rows[0].rate < -0.005 ? "−" : ""}${Math.abs(rows[0].rate).toFixed(2)}×`; if (v !== shown) { rateEl.textContent = v; shown = v; } }
    raf = moving ? requestAnimationFrame(step) : 0;
  };
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };

  const offs = [];
  const on = (el, ev, fn) => { el.addEventListener(ev, fn); offs.push(() => el.removeEventListener(ev, fn)); };
  rows.forEach((r) => {
    on(r.row, "pointerenter", (e) => { if (e.pointerType === "mouse") { r.hover = true; kick(); } });
    on(r.row, "pointerleave", () => { r.hover = false; kick(); });
    on(r.row, "focusin", () => { r.hover = true; kick(); });
    on(r.row, "focusout", () => { r.hover = false; kick(); });
  });
  host.querySelectorAll("[data-mq]").forEach((b) => on(b, "click", () => {
    const pressed = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", String(pressed));
    if (b.dataset.mq === "reverse") dir = pressed ? -1 : 1;
    if (b.dataset.mq === "pause") { paused = pressed; b.querySelector("span").textContent = pressed ? "Play" : "Pause"; }
    kick();
  }));

  return () => {
    offs.forEach((f) => f()); cancelAnimationFrame(raf); raf = 0;
    rows.forEach((r) => { r.anim.playbackRate = 1; });
    host.classList.remove("is-enhanced");
    if (rateEl) rateEl.textContent = "1.00×";
  };
}
