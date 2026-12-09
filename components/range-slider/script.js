import { spring, clamp, reduced } from "../../js/core.js";

// deterministic, bimodal "listings per price" data for the histogram
function histoData(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    const a = Math.exp(-((x - 0.28) ** 2) / 0.018);
    const b = 0.62 * Math.exp(-((x - 0.68) ** 2) / 0.03);
    const noise = 0.08 * Math.sin(i * 12.9898) * Math.sin(i * 4.1414);
    out.push(clamp(0.08 + a + b + noise, 0.05, 1));
  }
  return out;
}

export default function mount(root) {
  const el = root.querySelector(".ma-range-slider");
  if (!el) return () => {};
  const offs = [];
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  const springs = [];

  el.querySelectorAll(".mrs-slider").forEach((sl) => {
    const min = +sl.dataset.min, max = +sl.dataset.max, step = +sl.dataset.step || 1;
    const gap = +(sl.dataset.gap || 0);
    const prefix = sl.dataset.prefix || "", suffix = sl.dataset.suffix || "";
    const name = sl.dataset.name;
    const rail = sl.querySelector(".mrs-rail");
    const thumbs = [...sl.querySelectorAll(".mrs-thumb")];
    const vals = sl.dataset.values.split(",").map(Number);
    const out = el.querySelector(`[data-mrs-out="${name}"]`);
    const fmt = (v) => `${prefix}${v}${suffix}`;
    const pct = (v) => (v - min) / (max - min);
    const snap = (v) => clamp(Math.round((v - min) / step) * step + min, min, max);

    // histogram
    const histo = el.querySelector(`[data-mrs-histo="${name}"]`);
    let bars = [];
    if (histo) {
      const data = histoData(36);
      histo.innerHTML = data.map((v) => `<i style="--v:${v.toFixed(3)}"></i>`).join("");
      bars = [...histo.children];
    }
    // ticks
    const ticksEl = sl.querySelector(".mrs-ticks");
    let ticks = [];
    if (ticksEl) {
      const n = Math.round((max - min) / step);
      ticksEl.innerHTML = Array.from({ length: n + 1 }, (_, i) => `<i style="--t:${i / n}"></i>`).join("");
      ticks = [...ticksEl.children];
    }

    // tooltip tilt follows drag velocity, springs back upright
    const tilts = thumbs.map((t) => {
      const tip = t.querySelector(".mrs-tip");
      const s = spring(0, { stiffness: 260, damping: 14, onUpdate: (v) => tip.style.setProperty("--tilt", `${clamp(v, -18, 18).toFixed(2)}deg`) });
      springs.push(s);
      return s;
    });

    const render = () => {
      thumbs.forEach((t, i) => {
        const v = vals[i];
        t.style.setProperty("--p", pct(v));
        t.querySelector(".mrs-tip").textContent = fmt(v);
        t.setAttribute("aria-valuenow", v);
        t.setAttribute("aria-valuetext", fmt(v));
        t.setAttribute("aria-valuemin", i === 1 ? vals[0] + gap : min);
        t.setAttribute("aria-valuemax", i === 0 && vals.length > 1 ? vals[1] - gap : max);
      });
      const a = vals.length > 1 ? pct(vals[0]) : 0, b = pct(vals[vals.length - 1]);
      sl.style.setProperty("--a", a); sl.style.setProperty("--b", b);
      el.style.setProperty(`--mrs-${name}`, b.toFixed(4)); // lets the scene (e.g. the print's exposure) follow any slider
      if (out) out.textContent = vals.length > 1 ? `${fmt(vals[0])} – ${fmt(vals[1])}` : fmt(vals[0]);
      bars.forEach((bar, i) => {
        const lo = i / bars.length, hi = (i + 1) / bars.length;
        const inside = hi > a + 0.001 && lo < b - 0.001;
        bar.classList.toggle("in", inside);
      });
      ticks.forEach((tk, i) => tk.classList.toggle("on", i / (ticks.length - 1) <= b + 1e-6));
      if (name === "wt") {
        const s = el.querySelector("[data-mrs-sample]");
        if (s) s.style.setProperty("--wt", vals[0]);
      }
    };

    const setVal = (i, v) => {
      v = snap(v);
      if (vals.length > 1) v = i === 0 ? Math.min(v, vals[1] - gap) : Math.max(v, vals[0] + gap);
      v = clamp(v, min, max);
      if (v === vals[i]) return false;
      vals[i] = v; render(); return true;
    };

    // pointer
    let drag = -1, lastX = 0, lastT = 0;
    const valueAt = (clientX) => { const r = rail.getBoundingClientRect(); return min + clamp((clientX - r.left) / r.width, 0, 1) * (max - min); };
    on(sl, "pointerdown", (e) => {
      if (e.button !== 0) return;
      const v = valueAt(e.clientX);
      drag = 0;
      if (thumbs.length > 1) {
        const d0 = Math.abs(v - vals[0]), d1 = Math.abs(v - vals[1]);
        drag = d1 < d0 || (d1 === d0 && v > vals[1]) ? 1 : 0;
      }
      const t = thumbs[drag];
      t.focus({ preventScroll: true });
      t.classList.add("is-active", "is-drag");
      sl.setPointerCapture(e.pointerId);
      lastX = e.clientX; lastT = performance.now();
      setVal(drag, v);
      e.preventDefault();
    });
    on(sl, "pointermove", (e) => {
      if (drag < 0) return;
      const now = performance.now();
      const vx = (e.clientX - lastX) / Math.max(8, now - lastT); // px per ms
      lastX = e.clientX; lastT = now;
      if (!reduced()) tilts[drag].set(clamp(-vx * 14, -18, 18));
      setVal(drag, valueAt(e.clientX));
    });
    const end = () => {
      if (drag < 0) return;
      thumbs[drag].classList.remove("is-drag", "is-active");
      tilts[drag].set(0);
      drag = -1;
    };
    on(sl, "pointerup", end);
    on(sl, "pointercancel", end);
    on(sl, "lostpointercapture", end);

    // keyboard
    thumbs.forEach((t, i) => {
      on(t, "keydown", (e) => {
        const big = Math.max(step, (max - min) / 10);
        const map = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: big, PageDown: -big };
        let next = null;
        if (e.key in map) next = vals[i] + map[e.key] * (e.shiftKey ? 10 : 1);
        else if (e.key === "Home") next = min;
        else if (e.key === "End") next = max;
        if (next === null) return;
        e.preventDefault();
        t.classList.add("is-active");
        if (setVal(i, next) && !reduced()) tilts[i].set(0, { velocity: Math.sign(map[e.key] || 0) * -160 });
      });
      on(t, "blur", () => t.classList.remove("is-active"));
    });

    render();
  });

  return () => { offs.forEach((f) => f()); springs.forEach((s) => s.stop()); };
}
