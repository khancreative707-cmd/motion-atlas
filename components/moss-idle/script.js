import { clamp, reduced } from "../../js/core.js";

// Moss Idle — staleness grown as moss.
// Field m ∈ [0,1] on a grid of CELL px. Each 1/15 s step: m += dt·(r·μ·m·(1 − m) + D·∇²m) + spore landings, where μ is a
// moisture map rasterised from the real DOM rects: crevices (a band just outside every element's edge, and its corners)
// are wettest, open card surface is middling, element faces are drier — so moss takes in the seams first and covers flat
// tops last. Spores land with probability ∝ μ² only after IDLE seconds without interaction. Pointer movement scrubs a
// soft brush (m *= 1 − k·falloff); a click / key / refresh launches a cleaning wave whose radius grows at 900 px/s and
// zeroes everything it passes. Clumps are drawn as dots quantised into 4 density bins (4 fills per frame), with lime
// sporophyte tips on the densest cells.

const IDLE = 3, R = 0.32, D = 0.9;
const COLORS = ["rgba(96,112,48,.45)", "rgba(92,110,40,.72)", "rgba(70,88,30,.9)", "rgba(52,66,22,.96)"];

export default function mount(root) {
  const host = root.querySelector(".ma-moss-idle");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const card = q("[data-mi-card]"), cv = q("[data-mi-canvas]"), refresh = q("[data-mi-refresh]");
  const readout = q("[data-mi-readout]"), stale = q("[data-mi-stale]"), live = q("[data-mi-live]");
  const ctx = cv.getContext("2d");
  if (!ctx) return () => {};
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 0, H = 0, dpr = 1, C = 7, nx = 1, ny = 1, m = new Float32Array(1), mu = new Float32Array(1), tmp = new Float32Array(1), seedA = new Float32Array(1);
  let lastAct = performance.now(), updated = performance.now(), wave = null, brush = null, acc = 0, cover = 0, saidMossy = false, lastStaleTxt = "";
  let raf = 0, last = 0, visible = true, dead = false, staleTimer = 0;

  // ---------- grid + moisture ----------
  const build = () => {
    const r = card.getBoundingClientRect(); if (r.width < 2) return false;
    W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    C = W < 520 ? 9 : 7; nx = Math.ceil(W / C); ny = Math.ceil(H / C);
    m = new Float32Array(nx * ny); tmp = new Float32Array(nx * ny); mu = new Float32Array(nx * ny); seedA = new Float32Array(nx * ny);
    mu.fill(0.55);
    // card edge (the card's own border is a crevice too)
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const e = Math.min(x, y, nx - 1 - x, ny - 1 - y); if (e <= 1) mu[y * nx + x] = 1; else if (e <= 3) mu[y * nx + x] = 0.8; }
    const els = card.querySelectorAll(".mi-tile, .mi-field, .mi-switch, .mi-refresh, .mi-caption, .mi-title");
    els.forEach((el) => {
      const b = el.getBoundingClientRect();
      const x0 = Math.floor((b.left - r.left) / C), y0 = Math.floor((b.top - r.top) / C), x1 = Math.ceil((b.right - r.left) / C), y1 = Math.ceil((b.bottom - r.top) / C);
      for (let y = y0 - 1; y <= y1; y++) for (let x = x0 - 1; x <= x1; x++) {
        if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
        const i = y * nx + x, inside = x > x0 && x < x1 - 1 && y > y0 && y < y1 - 1;
        const edge = !inside, corner = (x <= x0 || x >= x1 - 1) && (y <= y0 || y >= y1 - 1);
        mu[i] = inside ? 0.2 : Math.max(edge ? (corner ? 1 : 0.92) : 0, mu[i]);
      }
    });
    // bottom of the card is damper
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) mu[y * nx + x] = Math.min(1, mu[y * nx + x] * (0.85 + 0.3 * y / ny));
    for (let i = 0; i < seedA.length; i++) seedA[i] = Math.random();
    return true;
  };

  // ---------- simulation ----------
  const grow = (dt, idleFor) => {
    const spores = idleFor > IDLE;
    let total = 0, change = 0;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = y * nx + x, v = m[i];
      const l = (x > 0 ? m[i - 1] : v) + (x < nx - 1 ? m[i + 1] : v) + (y > 0 ? m[i - nx] : v) + (y < ny - 1 ? m[i + nx] : v) - 4 * v;
      let nv = v + dt * (R * mu[i] * v * (1 - v) * (spores ? 1 : 0) + (spores ? D * mu[i] * l : 0));
      if (spores && Math.random() < dt * 0.012 * mu[i] * mu[i] * mu[i]) nv = Math.max(nv, 0.25 + Math.random() * 0.3);
      tmp[i] = clamp(nv, 0, 1);
    }
    for (let i = 0; i < m.length; i++) { change += Math.abs(tmp[i] - m[i]); m[i] = tmp[i]; total += m[i]; }
    cover = total / m.length;
    return change;
  };
  const scrub = (dt) => {
    let any = 0;
    if (brush) {
      const R2 = (W < 520 ? 38 : 46), gx = brush.x / C, gy = brush.y / C, rc = R2 / C;
      for (let y = Math.max(0, Math.floor(gy - rc)); y <= Math.min(ny - 1, Math.ceil(gy + rc)); y++) for (let x = Math.max(0, Math.floor(gx - rc)); x <= Math.min(nx - 1, Math.ceil(gx + rc)); x++) {
        const d = Math.hypot(x - gx, y - gy) / rc; if (d >= 1) continue; const i = y * nx + x; const k = (1 - d * d) * Math.min(1, dt * 14); if (m[i] > 0.001) { m[i] *= 1 - k; any++; }
      }
      brush = null;
    }
    if (wave) {
      wave.r += dt * 900; const rr = wave.r / C, gx = wave.x / C, gy = wave.y / C;
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const d = Math.hypot(x - gx, y - gy); const i = y * nx + x; if (d < rr) m[i] = 0; else if (d < rr + 6) m[i] *= 0.85; }
      if (wave.r > Math.hypot(W, H) + 60) wave = null;
      any++;
    }
    return any;
  };

  // ---------- draw ----------
  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const half = C / 2;
    for (let b = 0; b < 4; b++) {
      ctx.fillStyle = COLORS[b]; ctx.beginPath();
      for (let i = 0; i < m.length; i++) {
        const v = m[i]; if (v < 0.06) continue; const bin = v < 0.3 ? 0 : v < 0.55 ? 1 : v < 0.8 ? 2 : 3; if (bin !== b) continue;
        const x = (i % nx) * C + half + (seedA[i] - 0.5) * C * 0.6, y = ((i / nx) | 0) * C + half + (seedA[(i * 7) % seedA.length] - 0.5) * C * 0.6;
        const r = C * (0.18 + 0.5 * v) * (0.7 + 0.6 * seedA[(i * 13) % seedA.length]); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
        if (v > 0.5) { const r2 = r * 0.6, ox = (seedA[(i * 3) % seedA.length] - 0.5) * C; ctx.moveTo(x + ox + r2, y - r * 0.5); ctx.arc(x + ox, y - r * 0.5, r2, 0, 6.2832); }
      }
      ctx.fill();
    }
    // sporophytes: thin stalks with lime capsules on the oldest clumps
    ctx.strokeStyle = "rgba(60,72,24,.9)"; ctx.lineWidth = 0.8; ctx.beginPath();
    const caps = [];
    for (let i = 0; i < m.length; i++) { if (m[i] < 0.93 || seedA[i] > 0.09) continue; const x = (i % nx) * C + half, y = ((i / nx) | 0) * C + half, h = C * 1.5 * (m[i] - 0.9) * 10; ctx.moveTo(x, y); ctx.lineTo(x + 1.5, y - h); caps.push(x + 1.5, y - h); }
    ctx.stroke();
    ctx.fillStyle = "#d0ff41"; ctx.beginPath(); for (let k = 0; k < caps.length; k += 2) { ctx.moveTo(caps[k] + 1.6, caps[k + 1]); ctx.arc(caps[k], caps[k + 1], 1.6, 0, 6.2832); } ctx.fill();
  };

  // ---------- status ----------
  const status = () => {
    const s = Math.round((performance.now() - updated) / 1000);
    const txt = s < 2 ? "updated just now" : s < 60 ? `updated ${s} s ago` : `updated ${Math.round(s / 60)} min ago`;
    const pct = Math.round(cover * 100);
    if (txt !== lastStaleTxt) { stale.textContent = txt; lastStaleTxt = txt; }
    readout.textContent = pct < 1 ? "fresh" : `${pct}% mossy`;
    if (!saidMossy && pct >= 20) { saidMossy = true; live.textContent = `This panel has gone a bit mossy: ${txt}. Refresh to clean it.`; }
  };

  // ---------- loop ----------
  const tick = (now) => {
    raf = 0;
    if (!visible || dead) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const idleFor = (performance.now() - lastAct) / 1000;
    const sc = scrub(dt);
    acc += dt; let ch = 0;
    while (acc >= 1 / 15) { ch += grow(1 / 15, idleFor); acc -= 1 / 15; }
    draw(); status();
    const saturated = idleFor > IDLE && cover > 0.9 && ch < 0.5;
    if (sc || wave || (idleFor > IDLE && !saturated)) raf = requestAnimationFrame(tick);
  };
  function kick() { if (!raf && visible && !RM && !dead && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } }

  // reduced motion: after the idle window, moss appears in one step (precomputed); interaction clears it at once
  let rmTimer = 0;
  const rmSchedule = () => { clearTimeout(rmTimer); rmTimer = setTimeout(() => { if (dead) return; for (let k = 0; k < 220; k++) grow(1 / 15, IDLE + 1); draw(); status(); }, IDLE * 2000); };

  const act = () => { lastAct = performance.now(); if (RM) rmSchedule(); else kick(); };
  const clean = (x, y, why) => {
    updated = performance.now(); lastAct = updated; saidMossy = false;
    if (cover > 0.01) live.textContent = why === "refresh" ? "Refreshed. The moss is gone." : "Cleaned.";
    if (RM) { m.fill(0); cover = 0; draw(); status(); rmSchedule(); return; }
    wave = { x, y, r: 0 }; kick();
  };
  const at = (el) => { const r = card.getBoundingClientRect(), b = el.getBoundingClientRect(); return [b.left - r.left + b.width / 2, b.top - r.top + b.height / 2]; };

  on(card, "pointermove", (e) => { const r = card.getBoundingClientRect(); brush = { x: e.clientX - r.left, y: e.clientY - r.top }; act(); });
  on(card, "pointerdown", (e) => { const r = card.getBoundingClientRect(); clean(e.clientX - r.left, e.clientY - r.top, "click"); });
  on(card, "keydown", (e) => { const t = e.target instanceof Element ? e.target : refresh; clean(...at(t), "key"); });
  on(card, "focusin", (e) => { act(); void e; });
  on(refresh, "click", (e) => { if (e.detail === 0) clean(...at(refresh), "refresh"); else { updated = performance.now(); live.textContent = "Refreshed. The moss is gone."; } });
  on(card, "input", () => { updated = performance.now(); });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(); });
  let roT = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(roT); roT = requestAnimationFrame(() => { if (build()) { draw(); status(); kick(); } }); });
  ro.observe(card);
  // the stale text keeps counting even when the loop sleeps (one cheap timeout per second)
  const tickStale = () => { if (dead) return; status(); if (!raf && !RM && visible && (performance.now() - lastAct) / 1000 > IDLE && cover < 0.9) kick(); staleTimer = setTimeout(tickStale, 1000); };

  build(); draw(); status();
  if (RM) rmSchedule(); else kick();
  staleTimer = setTimeout(tickStale, 1000);
  return () => { dead = true; offs.forEach((f) => f()); clearTimeout(rmTimer); clearTimeout(staleTimer); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(roT); raf = 0; };
}
