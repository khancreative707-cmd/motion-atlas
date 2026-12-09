import { spring, springs, reduced } from "../../js/core.js";

export default function mount(root) {
  const host = root.querySelector(".ma-gooey-blobs");
  if (!host) return () => {};
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  // --- draggable droplets: pull them out of the mother blob and they split off; drop them near and they merge back
  const pool = host.querySelector(".mgb-pool");
  const pr = pool.getBoundingClientRect();
  const fit = Math.min(1, pr.width / 460, pr.height / 320) || 1; // pull droplets in on small pools
  host.querySelectorAll(".mgb-drop").forEach((d) => {
    const cs = getComputedStyle(d);
    let x = (parseFloat(cs.getPropertyValue("--x")) || 0) * fit, y = (parseFloat(cs.getPropertyValue("--y")) || 0) * fit;
    const orig = { x: cs.getPropertyValue("--x"), y: cs.getPropertyValue("--y") };
    const home = { x, y };
    const paint = () => { d.style.setProperty("--x", `${x}px`); d.style.setProperty("--y", `${y}px`); };
    const sx = spring(x, { ...springs.wobbly, damping: 12, onUpdate: (v) => { x = v; paint(); } });
    const sy = spring(y, { ...springs.wobbly, damping: 12, onUpdate: (v) => { y = v; paint(); } });
    let start = null, id = null;
    const down = (e) => {
      id = e.pointerId; d.setPointerCapture(id); d.classList.add("is-drag"); sx.stop(); sy.stop();
      start = { px: e.clientX, py: e.clientY, x, y };
    };
    const move = (e) => {
      if (!start || e.pointerId !== id) return;
      const r = pool.getBoundingClientRect();
      x = Math.max(-r.width / 2 + 20, Math.min(r.width / 2 - 20, start.x + e.clientX - start.px));
      y = Math.max(-r.height * 0.52 + 20, Math.min(r.height * 0.48 - 20, start.y + e.clientY - start.py));
      sx.jump(x); sy.jump(y); paint();
    };
    const up = () => {
      if (!start) return; start = null; d.classList.remove("is-drag");
      // released close to the core: it gets sucked back in; otherwise it settles with a wobble where it is
      if (Math.hypot(x, y) < 70) { sx.set(home.x * 0.25); sy.set(home.y * 0.25); }
    };
    on(d, "pointerdown", down); on(d, "pointermove", move); on(d, "pointerup", up); on(d, "pointercancel", up);
    paint();
    offs.push(() => { sx.stop(); sy.stop(); d.style.setProperty("--x", orig.x); d.style.setProperty("--y", orig.y); });
  });

  // --- gooey menu
  const menu = host.querySelector(".mgb-menu");
  const fab = host.querySelector(".mgb-fab");
  const items = [...host.querySelectorAll(".mgb-item")];
  const setOpen = (open) => {
    menu.classList.toggle("is-open", open);
    fab.setAttribute("aria-expanded", String(open));
    fab.setAttribute("aria-label", open ? "Close create menu" : "Open create menu");
    items.forEach((b) => (b.tabIndex = open ? 0 : -1));
  };
  on(fab, "click", () => setOpen(!menu.classList.contains("is-open")));
  items.forEach((b) => on(b, "click", () => { setOpen(false); fab.focus(); }));
  on(menu, "keydown", (e) => { if (e.key === "Escape") { setOpen(false); fab.focus(); } });
  // demo: open once shortly after mount so the split is discoverable (skipped for reduced motion)
  let t = 0;
  if (!reduced()) t = setTimeout(() => setOpen(true), 900);
  offs.push(() => clearTimeout(t));

  return () => { offs.forEach((f) => f()); setOpen(false); };
}
