import { spring, reduced, clamp } from "../../js/core.js";

// iOS-style rubber band: resistance grows the further you pull past the edge
const rubber = (over, dim, c = 0.55) => (over * dim * c) / (dim + c * Math.abs(over));
const band = (v, min, max, dim) => (v < min ? min + rubber(v - min, dim) : v > max ? max + rubber(v - max, dim) : v);

export default function mount(root) {
  const demo = root.querySelector(".ma-drag-throw");
  const stage = root.querySelector(".mdt-stage");
  const snapInput = root.querySelector(".mdt-snap");
  if (!demo || !stage) return () => {};
  const power = parseFloat(stage.dataset.power || 0.22);
  const gridSize = () => parseFloat(stage.dataset.grid || 40);
  let z = 1;
  const offs = [];

  const items = [...stage.querySelectorAll(".mdt-item")].map((el, i) => {
    const s = { el, x: 0, y: 0 };
    const render = () => { el.style.transform = `translate3d(${s.x}px, ${s.y}px, 0)`; };
    const cfg = { stiffness: 140, damping: 22, mass: 1, precision: 0.05 };
    s.sx = spring(0, { ...cfg, onUpdate: (v) => { s.x = v; render(); } });
    s.sy = spring(0, { ...cfg, onUpdate: (v) => { s.y = v; render(); } });
    s.render = render;
    return s;
  });

  const bounds = (s) => ({ maxX: Math.max(0, stage.clientWidth - s.el.offsetWidth), maxY: Math.max(0, stage.clientHeight - s.el.offsetHeight) });
  const snap = (v, max) => (snapInput?.checked ? clamp(Math.round(v / gridSize()) * gridSize(), 0, Math.floor(max / gridSize()) * gridSize()) : v);

  const layout = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    items.forEach((s, i) => {
      const { maxX, maxY } = bounds(s);
      const fx = [0.18, 0.5, 0.82][i % 3], fy = [0.55, 0.3, 0.6][i % 3];
      const x = clamp(w * fx - s.el.offsetWidth / 2, 0, maxX), y = clamp(h * fy - s.el.offsetHeight / 2, 0, maxY);
      s.sx.jump(snap(x, maxX)); s.sy.jump(snap(y, maxY));
    });
  };
  layout();

  const settle = (s, vx = 0, vy = 0) => {
    const { maxX, maxY } = bounds(s);
    const tx = snap(clamp(s.x + vx * power, 0, maxX), maxX);
    const ty = snap(clamp(s.y + vy * power, 0, maxY), maxY);
    s.sx.set(tx, { velocity: vx }); s.sy.set(ty, { velocity: vy });
  };

  items.forEach((s) => {
    const el = s.el;
    let drag = null;
    const down = (e) => {
      if (e.button > 0) return;
      el.setPointerCapture(e.pointerId);
      s.sx.stop(); s.sy.stop();
      el.style.zIndex = ++z; el.classList.add("is-drag");
      drag = { id: e.pointerId, ox: e.clientX - s.x, oy: e.clientY - s.y, rawX: s.x, rawY: s.y, samples: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
    };
    const move = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { maxX, maxY } = bounds(s);
      drag.rawX = e.clientX - drag.ox; drag.rawY = e.clientY - drag.oy;
      s.x = band(drag.rawX, 0, maxX, stage.clientWidth); s.y = band(drag.rawY, 0, maxY, stage.clientHeight);
      s.render();
      const now = performance.now();
      drag.samples.push({ x: e.clientX, y: e.clientY, t: now });
      while (drag.samples.length > 2 && now - drag.samples[0].t > 90) drag.samples.shift();
    };
    const up = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const a = drag.samples[0], b = drag.samples[drag.samples.length - 1];
      const dt = Math.max(16, b.t - a.t) / 1000;
      let vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt;
      if (performance.now() - b.t > 80) vx = vy = 0; // held still before release
      vx = clamp(vx, -4000, 4000); vy = clamp(vy, -4000, 4000);
      drag = null; el.classList.remove("is-drag");
      s.sx.jump(s.x); s.sy.jump(s.y);
      if (reduced()) { vx *= 0.4; vy *= 0.4; }
      settle(s, vx, vy);
    };
    const key = (e) => {
      const step = e.shiftKey ? 40 : 10;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!d) return;
      e.preventDefault();
      const { maxX, maxY } = bounds(s);
      const nx = snapInput?.checked ? s.sx.value + Math.sign(d[0]) * gridSize() : s.x + d[0];
      const ny = snapInput?.checked ? s.sy.value + Math.sign(d[1]) * gridSize() : s.y + d[1];
      s.sx.set(snap(clamp(nx, 0, maxX), maxX)); s.sy.set(snap(clamp(ny, 0, maxY), maxY));
    };
    const evs = [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", up], ["keydown", key]];
    evs.forEach(([t, f]) => el.addEventListener(t, f));
    offs.push(() => evs.forEach(([t, f]) => el.removeEventListener(t, f)));
  });

  const onSnap = () => {
    if (snapInput.checked) demo.setAttribute("data-snap", ""); else demo.removeAttribute("data-snap");
    stage.style.setProperty("--mdt-grid", gridSize() + "px");
    items.forEach((s) => settle(s));
  };
  snapInput?.addEventListener("change", onSnap);
  stage.style.setProperty("--mdt-grid", gridSize() + "px");

  const ro = new ResizeObserver(() => items.forEach((s) => { const { maxX, maxY } = bounds(s); s.sx.jump(clamp(s.x, 0, maxX)); s.sy.jump(clamp(s.y, 0, maxY)); }));
  ro.observe(stage);

  return () => {
    offs.forEach((f) => f()); ro.disconnect(); snapInput?.removeEventListener("change", onSnap);
    items.forEach((s) => { s.sx.stop(); s.sy.stop(); s.el.style.transform = ""; s.el.style.zIndex = ""; });
    demo.removeAttribute("data-snap");
  };
}
