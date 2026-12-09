import { springToLinear, reduced } from "../../js/core.js";

/**
 * Stagger delays for items laid out in rows/columns.
 * from: "start" | "center" | "end" | "random"; positions are [row, col] pairs.
 */
export function staggerDelays(positions, { from = "start", step = 40, seed = Math.random } = {}) {
  if (!positions.length) return [];
  const rows = Math.max(...positions.map((p) => p[0])) + 1;
  const cols = Math.max(...positions.map((p) => p[1])) + 1;
  const origin = from === "end" ? [rows - 1, cols - 1] : from === "center" ? [(rows - 1) / 2, (cols - 1) / 2] : [0, 0];
  const dist = positions.map(([r, c]) => Math.hypot(r - origin[0], c - origin[1]));
  if (from === "random") {
    const max = Math.max(...positions.map(([r, c]) => Math.hypot(r, c)));
    return positions.map(() => Math.round(seed() * max * step));
  }
  return dist.map((d) => Math.round(d * step));
}

const FROM = {
  up: "translateY(22px) scale(0.96)",
  down: "translateY(-22px) scale(0.96)",
  left: "translateX(26px) scale(0.96)",
  right: "translateX(-26px) scale(0.96)",
  scale: "scale(0.4)",
};

export default function mount(root) {
  const el = root.querySelector(".ma-stagger-system");
  if (!el) return () => {};
  const state = { from: "center", dir: "up", layout: "grid", step: 45 };
  const timers = [];
  const ease = springToLinear({ stiffness: 240, damping: 20, mass: 1 });
  const totalOut = el.querySelector(".mss2-total b");
  const range = el.querySelector(".mss2-delay input");
  const rangeOut = el.querySelector(".mss2-delay output");

  const visibleItems = () => {
    const sel = state.layout === "grid" ? ".mss2-tile" : ".mss2-item";
    return [...el.querySelectorAll(sel)].filter((n) => n.offsetParent !== null);
  };

  const positions = (items) => {
    if (state.layout === "list") return items.map((_, i) => [i, 0]);
    // derive row/col from the rendered layout, so it follows the responsive column count
    const tops = [...new Set(items.map((n) => n.offsetTop))].sort((a, b) => a - b);
    const lefts = [...new Set(items.map((n) => n.offsetLeft))].sort((a, b) => a - b);
    return items.map((n) => [tops.indexOf(n.offsetTop), lefts.indexOf(n.offsetLeft)]);
  };

  // Each tile shows its own slice of one photo, so the picture reassembles as the wave lands.
  const gridEl = el.querySelector(".mss2-grid");
  const mosaic = () => {
    if (!gridEl || state.layout !== "grid") return;
    const gw = gridEl.clientWidth, gh = gridEl.clientHeight;
    if (!gw || !gh) return;
    // "cover" the whole grid with the photo (1280×698), then give each tile its own window onto it
    const k = Math.max(gw / 1280, gh / 698), iw = 1280 * k, ih = 698 * k;
    const ox = (iw - gw) / 2, oy = (ih - gh) / 2;
    const tiles = [...gridEl.children].filter((t) => t.offsetParent !== null);
    const x0 = Math.min(...tiles.map((t) => t.offsetLeft)), y0 = Math.min(...tiles.map((t) => t.offsetTop));
    tiles.forEach((t) => {
      t.style.backgroundSize = `${iw.toFixed(1)}px ${ih.toFixed(1)}px`;
      t.style.backgroundPosition = `${(-(t.offsetLeft - x0) - ox).toFixed(1)}px ${(-(t.offsetTop - y0) - oy).toFixed(1)}px`;
    });
  };
  const ro = new ResizeObserver(mosaic);
  if (gridEl) ro.observe(gridEl);

  const play = () => {
    mosaic();
    const all = el.querySelectorAll(".mss2-tile, .mss2-item");
    all.forEach((n) => n.getAnimations().forEach((a) => a.cancel()));
    const items = visibleItems();
    const delays = staggerDelays(positions(items), { from: state.from, step: state.step });
    const isReduced = reduced();
    const minDelay = Math.min(...delays);
    items.forEach((n, i) => {
      const ms = n.querySelector(".mss2-ms");
      if (ms) ms.textContent = isReduced ? "0" : String(delays[i]);
      n.classList.toggle("is-origin", !isReduced && delays[i] === minDelay);
      if (isReduced) {
        n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease", fill: "both" });
      } else {
        n.animate(
          [{ opacity: 0, transform: FROM[state.dir], filter: "blur(3px)" }, { opacity: 1, transform: "none", filter: "blur(0px)" }],
          { duration: ease.duration, delay: delays[i], easing: ease.easing, fill: "both" }
        );
      }
    });
    totalOut.textContent = isReduced ? "160ms" : `${Math.max(0, ...delays) + ease.duration}ms`;
  };

  const onSeg = (e) => {
    const b = e.target.closest("button[data-v]");
    if (!b) return;
    const seg = b.closest("[data-ctl]");
    seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    state[seg.dataset.ctl] = b.dataset.v;
    if (seg.dataset.ctl === "layout") el.dataset.layout = b.dataset.v;
    play();
  };
  const onSegKey = (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const seg = e.target.closest("[data-ctl]");
    if (!seg) return;
    e.preventDefault();
    const btns = [...seg.querySelectorAll("button")];
    const i = btns.findIndex((x) => x.getAttribute("aria-checked") === "true");
    const b = btns[(i + (e.key === "ArrowRight" ? 1 : btns.length - 1)) % btns.length];
    b.focus(); b.click();
  };
  const fill = () => range.style.setProperty("--p", `${((range.value - range.min) / (range.max - range.min)) * 100}%`);
  const onRange = () => { state.step = +range.value; rangeOut.textContent = `${range.value}ms`; fill(); };
  const onRangeDone = () => play();
  const controls = el.querySelector(".mss2-controls");
  const replay = el.querySelector(".mss2-replay");

  controls.addEventListener("click", onSeg);
  controls.addEventListener("keydown", onSegKey);
  range.addEventListener("input", onRange);
  range.addEventListener("change", onRangeDone);
  replay.addEventListener("click", play);
  fill();

  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); timers.push(setTimeout(play, 120)); } });
  io.observe(el);

  return () => {
    ro.disconnect();
    io.disconnect();
    timers.forEach(clearTimeout);
    controls.removeEventListener("click", onSeg);
    controls.removeEventListener("keydown", onSegKey);
    range.removeEventListener("input", onRange);
    range.removeEventListener("change", onRangeDone);
    replay.removeEventListener("click", play);
    el.querySelectorAll(".mss2-tile, .mss2-item").forEach((n) => n.getAnimations().forEach((a) => a.cancel()));
  };
}
