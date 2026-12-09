import { reduced } from "../../js/core.js";

const IN = "cubic-bezier(0.7, 0, 0.84, 0)", OUT = "cubic-bezier(0.16, 1, 0.3, 1)", INOUT = "cubic-bezier(0.65, 0, 0.35, 1)";

export default function mount(root) {
  const demo = root.querySelector(".ma-page-loaders");
  if (!demo) return () => {};
  const view = demo.querySelector(".mpl-view");
  const overlay = demo.querySelector(".mpl-overlay");
  const pages = { home: demo.querySelector('[data-page="home"]'), work: demo.querySelector('[data-page="work"]') };
  const path = demo.querySelector(".mpl-path");
  const live = demo.querySelector(".mpl-live");
  const btns = [...demo.querySelectorAll(".mpl-btn")];
  const D = parseFloat(demo.dataset.duration || 1000);
  const COLS = parseInt(demo.dataset.cols || 14, 10);
  let current = "home", busy = false, alive = true;
  const anims = new Set();

  const play = (el, kf, opts) => {
    const a = el.animate(kf, { fill: "forwards", ...opts });
    anims.add(a);
    return a.finished.catch(() => {}).finally(() => anims.delete(a));
  };
  const wait = (ms) => new Promise((r) => { const t = setTimeout(r, ms); anims.add({ cancel: () => { clearTimeout(t); r(); } }); });
  const next = () => (current === "home" ? "work" : "home");
  const swap = (to) => {
    pages[current].hidden = true; pages[to].hidden = false; current = to;
    path.textContent = to === "home" ? "/" : "/work";
    live.textContent = `Navigated to ${to === "home" ? "Home" : "Work"}`;
  };
  const clearOverlay = () => { overlay.replaceChildren(); };

  const fx = {
    async curtain(to) {
      const top = Object.assign(document.createElement("div"), { className: "mpl-panel mpl-panel-top" });
      const bot = Object.assign(document.createElement("div"), { className: "mpl-panel mpl-panel-bot" });
      const mark = Object.assign(document.createElement("span"), { className: "mpl-mark", textContent: "atlas." });
      overlay.append(top, bot, mark);
      const h = D * 0.42;
      await Promise.all([play(top, [{ transform: "translateY(-100%)" }, { transform: "none" }], { duration: h, easing: INOUT }), play(bot, [{ transform: "translateY(100%)" }, { transform: "none" }], { duration: h, easing: INOUT }),
        play(mark, [{ opacity: 0, filter: "blur(9px)", transform: "translateY(14px)" }, { opacity: 1, filter: "blur(0)", transform: "none" }], { duration: h, delay: h * 0.5, easing: OUT })]);
      if (!alive) return; swap(to); await wait(D * 0.12);
      await Promise.all([play(top, [{ transform: "none" }, { transform: "translateY(-100%)" }], { duration: h, easing: OUT }), play(bot, [{ transform: "none" }, { transform: "translateY(100%)" }], { duration: h, easing: OUT }),
        play(mark, [{ opacity: 1 }, { opacity: 0 }], { duration: h * 0.4 })]);
    },
    async wipe(to) {
      const w = Object.assign(document.createElement("div"), { className: "mpl-wipe" });
      overlay.append(w);
      await play(w, [{ transform: "translateX(-110%) skewX(-12deg)" }, { transform: "translateX(0) skewX(-12deg)" }], { duration: D * 0.45, easing: IN });
      if (!alive) return; swap(to);
      play(pages[to], [{ transform: "translateX(-24px)", opacity: 0.6 }, { transform: "none", opacity: 1 }], { duration: D * 0.6, easing: OUT, fill: "none" });
      await play(w, [{ transform: "translateX(0) skewX(-12deg)" }, { transform: "translateX(110%) skewX(-12deg)" }], { duration: D * 0.55, easing: OUT });
    },
    async pixelate(to) {
      const r = view.getBoundingClientRect();
      const cols = r.width < 480 ? Math.round(COLS * 0.6) : COLS;
      const size = r.width / cols, rows = Math.ceil(r.height / size);
      const grid = Object.assign(document.createElement("div"), { className: "mpl-cells" });
      grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`; grid.style.gridTemplateRows = `repeat(${rows}, ${size}px)`;
      const cells = [];
      let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = document.createElement("i"); i.style.opacity = (0.82 + rnd() * 0.18).toFixed(2); grid.append(i); cells.push({ i, d: (x / cols + y / rows) / 2 + rnd() * 0.18 }); }
      overlay.append(grid);
      const spread = D * 0.32, each = D * 0.16;
      await Promise.all(cells.map(({ i, d }) => play(i, [{ transform: "scale(0)", borderRadius: "50%" }, { transform: "scale(1.02)", borderRadius: "1px" }], { duration: each, delay: d * spread, easing: OUT })));
      if (!alive) return; swap(to); await wait(D * 0.06);
      await Promise.all(cells.map(({ i, d }) => play(i, [{ transform: "scale(1.02)" }, { transform: "scale(0)", borderRadius: "50%" }], { duration: each, delay: d * spread, easing: IN })));
    },
    async circle(to, origin) {
      const r = view.getBoundingClientRect();
      const x = origin ? Math.min(r.width, Math.max(0, origin.x - r.left)) : r.width / 2;
      const y = origin ? Math.min(r.height, Math.max(0, origin.y - r.top)) : 0;
      const R = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
      const from = pages[current], el = pages[to];
      el.hidden = false; el.style.zIndex = 2;
      play(from, [{ transform: "none", filter: "brightness(1)" }, { transform: "scale(.96)", filter: "brightness(.6)" }], { duration: D * 0.8, easing: OUT, fill: "none" });
      await play(el, [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${R}px at ${x}px ${y}px)` }], { duration: D * 0.8, easing: INOUT, fill: "none" });
      el.style.zIndex = ""; if (!alive) return; current = from === pages.home ? "home" : "work"; swap(to);
    },
  };

  const run = async (name, origin) => {
    if (busy) return;
    busy = true; demo.setAttribute("data-busy", "");
    btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.fx === name)));
    const to = next();
    try {
      if (reduced()) {
        swap(to); await play(pages[to], [{ opacity: 0 }, { opacity: 1 }], { duration: 150, fill: "none" });
      } else await fx[name](to, origin);
    } finally {
      clearOverlay(); busy = false; demo.removeAttribute("data-busy");
      if (alive) pages[current].focus({ preventScroll: true });
    }
  };
  const onClick = (e) => {
    const b = e.target.closest(".mpl-btn"); if (!b) return;
    const br = b.getBoundingClientRect();
    run(b.dataset.fx, e.detail ? { x: br.left + br.width / 2, y: br.bottom } : null);
  };
  const bar = demo.querySelector(".mpl-bar");
  bar.addEventListener("click", onClick);
  btns.forEach((b) => b.setAttribute("aria-pressed", "false"));

  return () => {
    alive = false; bar.removeEventListener("click", onClick);
    anims.forEach((a) => a.cancel()); clearOverlay();
    pages.home.hidden = false; pages.work.hidden = true; pages.home.style.zIndex = pages.work.style.zIndex = "";
    path.textContent = "/"; demo.removeAttribute("data-busy"); btns.forEach((b) => b.removeAttribute("aria-pressed"));
  };
}
