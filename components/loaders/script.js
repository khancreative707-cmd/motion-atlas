import { spring } from "../../js/core.js";

export default function mount(root) {
  const host = root.querySelector(".ma-loaders") || root;
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  let visible = false;

  /* ---------- skeleton → content ---------- */
  const card = root.querySelector(".ld-card");
  const status = root.querySelector(".ld-card-status");
  const reload = root.querySelector(".ld-reload");
  let loadTimer = 0;
  const load = (delay) => {
    clearTimeout(loadTimer); timers.delete(loadTimer);
    card.setAttribute("aria-busy", "true");
    status.textContent = "Loading article";
    loadTimer = later(() => { card.setAttribute("aria-busy", "false"); status.textContent = "Article loaded"; }, delay);
  };
  const onReload = () => load(1800);
  reload.addEventListener("click", onReload);
  load(2800);

  /* ---------- progress ring driven by a spring ---------- */
  const ring = root.querySelector(".ld-ring");
  const bar = root.querySelector(".ld-ring-bar");
  const val = root.querySelector(".ld-ring-v");
  let shown = -1, target = 0, running = false;
  const sp = spring(0, {
    stiffness: 110, damping: 20, precision: 0.05,
    onUpdate: (v) => {
      const c = Math.max(0, Math.min(100, v));
      bar.style.strokeDasharray = `${c.toFixed(2)} 100`;
      const n = Math.round(c);
      if (n !== shown) { shown = n; val.textContent = String(n).padStart(3, "0"); ring.setAttribute("aria-valuenow", String(n)); }
    },
  });
  const step = () => {
    if (!visible) { running = false; return; }
    running = true;
    if (target >= 100) {
      ring.classList.add("is-done");
      ring.setAttribute("aria-valuetext", "Upload complete");
      later(() => {
        ring.classList.remove("is-done");
        ring.removeAttribute("aria-valuetext");
        target = 0; sp.jump(0);
        later(step, 500);
      }, 1800);
      return;
    }
    // uneven chunks read as "real" progress; slow down near the end
    const chunk = target < 70 ? 6 + Math.random() * 18 : 3 + Math.random() * 9;
    target = Math.min(100, target + chunk);
    sp.set(target);
    later(step, 420 + Math.random() * 520);
  };

  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    host.classList.toggle("is-offscreen", !visible);
    if (visible && !running) step();
  });
  io.observe(host);

  return () => {
    io.disconnect();
    sp.stop();
    timers.forEach(clearTimeout);
    reload.removeEventListener("click", onReload);
  };
}
