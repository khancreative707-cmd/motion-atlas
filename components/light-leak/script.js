// Light Leak — a low-res exposure field over the film strip. Where the cursor lingers, light is deposited
// (rate falls with speed: dwell burns, a fast pass leaves a thin streak). Each frame the field
// halates (anisotropic diffusion: light travels further along the film than across it), saturates, and
// recovers exponentially (τ ≈ 2.6 s). A warm→amber→lime tone curve maps it to colour, screened over the photos.
import { clamp, reduced, finePointer } from "../../js/core.js";

const CELL = 6;                 // px per field cell (low-res accumulation buffer)
const MAX_CELLS = 14000;        // cap for slow phones
const ISO = { 100: { gain: 0.5, tau: 3.4 }, 400: { gain: 1, tau: 2.6 }, 1600: { gain: 2, tau: 1.9 } };

function buildLUT() {
  // energy 0..2.4 → rgb; black = no change under `screen`
  const stops = [[0, 0, 0, 0], [0.16, 80, 12, 0], [0.45, 214, 70, 18], [0.8, 255, 156, 50], [1.15, 240, 226, 70], [1.5, 208, 255, 65], [2.4, 246, 255, 222]];
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const e = (i / 255) * 2.4;
    let k = 0; while (k < stops.length - 2 && e > stops[k + 1][0]) k++;
    const [e0, r0, g0, b0] = stops[k], [e1, r1, g1, b1] = stops[k + 1];
    const t = clamp((e - e0) / (e1 - e0), 0, 1), s = t * t * (3 - 2 * t);
    lut[i * 3] = r0 + (r1 - r0) * s; lut[i * 3 + 1] = g0 + (g1 - g0) * s; lut[i * 3 + 2] = b0 + (b1 - b0) * s;
  }
  return lut;
}

export default function mount(root) {
  const host = root.querySelector(".ma-light-leak");
  if (!host) return () => {};
  const film = host.querySelector(".ll-film");
  const frames = [...host.querySelectorAll(".ll-frame")];
  const out = { frame: host.querySelector("[data-ll-frame]"), ev: host.querySelector("[data-ll-ev]"), tau: host.querySelector("[data-ll-tau]"), hint: host.querySelector("[data-ll-hint]") };
  const isoBtns = [...host.querySelectorAll("[data-ll-iso]")];
  const rewindBtn = host.querySelector("[data-ll-rewind]");
  const calm = reduced(), fine = finePointer();
  let iso = ISO[host.dataset.iso] || ISO[400];
  const listeners = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); listeners.push(() => el.removeEventListener(ev, fn, o)); };

  const setIso = (b) => {
    iso = ISO[b.dataset.llIso]; isoBtns.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    out.tau.textContent = `τ ${iso.tau.toFixed(1)} s`;
  };
  isoBtns.forEach((b) => on(b, "click", () => setIso(b)));
  const setFrame = (f) => { out.frame.textContent = f ? f.dataset.frame : "—"; };

  // ---- reduced motion: a still, meaningful version (static edge fog on the frame you look at)
  if (calm) {
    frames.forEach((f) => {
      const lit = () => { f.classList.add("ll-lit"); setFrame(f); out.ev.textContent = "+1.0 EV"; };
      const off = () => { f.classList.remove("ll-lit"); setFrame(null); out.ev.textContent = "+0.0 EV"; };
      on(f, "pointerenter", lit); on(f, "pointerleave", off); on(f, "focus", lit); on(f, "blur", off);
    });
    on(rewindBtn, "click", () => frames.forEach((f) => f.classList.remove("ll-lit")));
    return () => listeners.forEach((u) => u());
  }

  // ---- field
  const lut = buildLUT();
  const field = document.createElement("canvas"); const fctx = field.getContext("2d");
  let W = 0, H = 0, cell = CELL, E = new Float32Array(0), T = new Float32Array(0), img = null, regions = [];
  const layout = () => {
    const r = film.getBoundingClientRect();
    if (!r.width || !r.height) return;
    cell = Math.max(CELL, Math.sqrt((r.width * r.height) / MAX_CELLS));
    const w = Math.ceil(r.width / cell), h = Math.ceil(r.height / cell);
    if (w !== W || h !== H) { W = w; H = h; E = new Float32Array(W * H); T = new Float32Array(W * H); field.width = W; field.height = H; img = fctx.createImageData(W, H); }
    regions = frames.map((f) => {
      const fr = f.getBoundingClientRect(), cv = f.querySelector("canvas");
      const x = (fr.left - r.left) / cell, y = (fr.top - r.top) / cell, w = fr.width / cell, h = fr.height / cell;
      cv.width = Math.max(1, Math.round(w)); cv.height = Math.max(1, Math.round(h));
      return { f, cv, ctx: cv.getContext("2d"), x, y, w, h };
    });
  };
  layout();
  const ro = new ResizeObserver(layout); ro.observe(film);

  // gaussian splat of `amt` at field coords (cx, cy)
  const splat = (cx, cy, amt, sig) => {
    const R = Math.ceil(sig * 2.6), inv = 1 / (2 * sig * sig);
    const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(W - 1, Math.ceil(cx + R));
    const y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(H - 1, Math.ceil(cy + R));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x - cx, dy = y - cy, i = y * W + x;
      E[i] += amt * Math.exp(-(dx * dx + dy * dy) * inv);
    }
  };

  // ---- pointer (real) and ghost (auto) light sources
  const src = { x: 0, y: 0, px: 0, py: 0, active: false, speed: 0, idle: 0 };
  let pointerInside = false, pressing = false, lastReal = -1e9, ghostT = 0, rewind = 0, burstQ = [];
  const toField = (e) => { const r = film.getBoundingClientRect(); return { x: (e.clientX - r.left) / cell, y: (e.clientY - r.top) / cell }; };
  const frameAt = (e) => frames.find((f) => f.contains(e.target)) || null;
  on(film, "pointermove", (e) => {
    if (e.pointerType !== "mouse" && !pressing) return;
    const p = toField(e);
    if (!src.active) { src.px = p.x; src.py = p.y; }
    src.x = p.x; src.y = p.y; src.active = true; pointerInside = true; lastReal = performance.now();
    setFrame(frameAt(e));
  });
  on(film, "pointerdown", (e) => { pressing = true; const p = toField(e); src.x = src.px = p.x; src.y = src.py = p.y; src.active = true; pointerInside = true; lastReal = performance.now(); setFrame(frameAt(e)); });
  const release = (e) => { pressing = false; if (e.pointerType !== "mouse") { src.active = false; pointerInside = false; } };
  on(film, "pointerup", release); on(film, "pointercancel", release);
  on(film, "pointerleave", () => { src.active = false; pointerInside = false; pressing = false; setFrame(null); });
  // keyboard: focusing a frame lets light in from its top-right edge
  frames.forEach((f) => on(f, "focus", () => {
    const g = regions.find((r) => r.f === f); if (!g) return;
    setFrame(f); burstQ.push({ x: g.x + g.w - 2, y: g.y + 3, t: 0.9 }); lastReal = performance.now();
  }));
  on(rewindBtn, "click", () => { rewind = 0.45; });

  // ---- simulation
  let peak = 0, evShown = -1;
  const step = (dt, now) => {
    if (!W) return;
    const g = iso.gain;
    // ghost light wanders the strip when nobody is looking (and always on touch screens until touched)
    const ghost = now - lastReal > (fine ? 2600 : 1200);
    if (ghost) {
      ghostT += dt;
      const gx = W * (0.5 + 0.42 * Math.sin(ghostT * 0.23) * Math.cos(ghostT * 0.071));
      const gy = H * (0.5 + 0.3 * Math.sin(ghostT * 0.37 + 1.3));
      if (!src.ghost) { src.px = gx; src.py = gy; }
      src.x = gx; src.y = gy; src.ghost = true;
    } else src.ghost = false;
    const live = src.active || src.ghost;
    if (live) {
      const dx = src.x - src.px, dy = src.y - src.py, dist = Math.hypot(dx, dy);
      const speed = (dist * cell) / dt;                       // px/s
      src.speed += (speed - src.speed) * 0.35;
      const dwell = 1 / (1 + src.speed / 220);                // lingering burns, rushing doesn't
      const k = src.ghost ? 0.55 : 1;
      const n = Math.max(1, Math.ceil(dist));
      const sig = 2.6 + 3.2 * dwell;                           // halation grows as you linger
      for (let i = 1; i <= n; i++) {
        const t = i / n, x = src.px + dx * t, y = src.py + dy * t;
        splat(x, y, (3.4 * g * dwell * dt * k) / n, sig);     // dwell exposure
        if (dist > 1.5) splat(x, y, 0.09 * g * k * Math.min(1, src.speed / 900), 1.3); // fast pass: a thin streak
      }
      src.px = src.x; src.py = src.y;
    }
    for (const b of burstQ) { splat(b.x, b.y, 4 * g * dt, 4); b.t -= dt; }
    burstQ = burstQ.filter((b) => b.t > 0);

    // halation (anisotropic: along the film's length > across) + recovery + saturation
    const Dx = 5.5 * dt, Dy = 1.4 * dt;
    const decay = Math.exp(-dt / (rewind > 0 ? 0.12 : iso.tau));
    rewind = Math.max(0, rewind - dt);
    peak = 0;
    for (let y = 0; y < H; y++) {
      const row = y * W, up = (y > 0 ? y - 1 : y) * W, dn = (y < H - 1 ? y + 1 : y) * W;
      for (let x = 0; x < W; x++) {
        const i = row + x, c = E[i];
        const l = E[row + (x > 0 ? x - 1 : x)], r = E[row + (x < W - 1 ? x + 1 : x)];
        let v = c + Dx * (l + r - 2 * c) + Dy * (E[up + x] + E[dn + x] - 2 * c);
        v = Math.min(2.4, v * decay);
        T[i] = v < 0.002 ? 0 : v;
        if (v > peak) peak = v;
      }
    }
    const tmp = E; E = T; T = tmp;
  };

  const draw = () => {
    if (!img) return;
    const d = img.data;
    for (let i = 0, j = 0; i < E.length; i++, j += 4) {
      const k = Math.min(255, (E[i] / 2.4) * 255) | 0;
      d[j] = lut[k * 3]; d[j + 1] = lut[k * 3 + 1]; d[j + 2] = lut[k * 3 + 2]; d[j + 3] = 255;
    }
    fctx.putImageData(img, 0, 0);
    for (const g of regions) {
      g.ctx.imageSmoothingEnabled = true;
      g.ctx.clearRect(0, 0, g.cv.width, g.cv.height);
      g.ctx.drawImage(field, g.x, g.y, g.w, g.h, 0, 0, g.cv.width, g.cv.height);
    }
    const ev = Math.round(Math.log2(1 + peak * 3.5) * 10) / 10;
    if (ev !== evShown) { evShown = ev; out.ev.textContent = `+${ev.toFixed(1)} EV`; }
  };

  // loop: runs only while visible and the tab is shown
  let raf = 0, last = 0, visible = false;
  const frame = (t) => {
    const dt = Math.min(0.05, (t - (last || t)) / 1000) || 1 / 60; last = t;
    step(dt, t); draw();
    raf = requestAnimationFrame(frame);
  };
  const start = () => { if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); });
  io.observe(host);
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVis);
  if (!fine) out.hint.textContent = "Press and hold a frame";

  return () => {
    stop(); io.disconnect(); ro.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    listeners.forEach((u) => u());
  };
}
