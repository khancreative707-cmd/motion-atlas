import { clamp, reduced } from "../../js/core.js";

// Murmuration Headline — a flock of boids writes the headline.
// Flocking: Reynolds boids on a uniform grid (separation · alignment · cohesion) with a weak pull toward a roost that
// wanders on a Lissajous path, so the flock folds and stretches the way real murmurations do; speed is kept between a
// floor and a ceiling because starlings never hover. Forming: every bird is paired with a point sampled from the word
// (birds and targets both sorted left→right so each bird pours in from its own side), waits a delay that grows with its
// distance, then steers to arrive (desired speed ∝ distance, limited steering force). The pointer is a hawk: a
// radial flee impulse that tears a hole the birds then close. The loop stops once every bird has landed.

const WORDS = ["launch", "gather", "home"];
const HAWK = 74;

export default function mount(root) {
  const host = root.querySelector(".ma-murmuration-text");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const sky = q("[data-mt-sky]"), cv = q("[data-mt-canvas]"), wordsEl = q("[data-mt-words]"), scatterBtn = q("[data-mt-scatter]");
  const heading = q("[data-mt-word]"), readout = q("[data-mt-readout]"), countEl = q("[data-mt-count]"), live = q("[data-mt-live]");
  const ctx = cv.getContext("2d");
  if (!ctx) return () => {};
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 0, H = 0, dpr = 1, N = 0, dead = false;
  let px, py, vx, vy, tx, ty, delay, depth, phase;
  let mode = "flock", modeT = 0, clock = 0, autoForm = 2.4;
  let word = WORDS[0], raf = 0, last = 0, visible = true, hawk = null, fg = "#f2f1ea", downAt = null, sampleId = 0;
  let head = new Int32Array(1), next = new Int32Array(1), cols = 1, rows = 1;
  const CELL = 22;

  const alloc = (n) => {
    const keep = px && px.length === n;
    if (keep) return;
    px = new Float32Array(n); py = new Float32Array(n); vx = new Float32Array(n); vy = new Float32Array(n);
    tx = new Float32Array(n); ty = new Float32Array(n); delay = new Float32Array(n); depth = new Float32Array(n); phase = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random());
      px[i] = W * (0.5 + 0.28 * r * Math.cos(a)); py[i] = H * (0.42 + 0.2 * r * Math.sin(a));
      vx[i] = Math.cos(a + 1.57) * 2; vy[i] = Math.sin(a + 1.57) * 2;
      tx[i] = px[i]; ty[i] = py[i]; depth[i] = Math.random() < 0.38 ? 0 : 1; phase[i] = Math.random() * 6.283;
    }
    next = new Int32Array(n);
  };

  const size = () => {
    const r = sky.getBoundingClientRect();
    const nW = Math.max(1, r.width), nH = Math.max(1, r.height);
    if (W && px) { const sx = nW / W, sy = nH / H; for (let i = 0; i < N; i++) { px[i] *= sx; py[i] *= sy; } }
    W = nW; H = nH;
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const want = W < 520 ? 360 : 760;
    if (want !== N) { N = want; px = null; alloc(N); countEl.textContent = `${N} birds`; }
    cols = Math.ceil(W / CELL) + 1; rows = Math.ceil(H / CELL) + 1; head = new Int32Array(cols * rows);
    fg = getComputedStyle(sky).color || fg;
  };

  // sample the word into N arrival points, then pair birds with points left→right
  const sample = async () => {
    const id = ++sampleId;
    try { await document.fonts.load("600 100px Fraunces"); } catch (e) { /* fall back to serif */ }
    if (dead || id !== sampleId) return;
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(W)); c.height = Math.max(1, Math.round(H));
    const g = c.getContext("2d"); if (!g) return;
    const fam = "600 100px Fraunces, Georgia, serif";
    g.font = fam; const m = g.measureText(word).width || 300;
    const fs = Math.min(100 * (W * (W < 520 ? 0.92 : 0.84)) / m, H * 0.6);
    g.font = `600 ${fs}px Fraunces, Georgia, serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#000";
    g.fillText(word, W / 2, H * 0.47);
    const data = g.getImageData(0, 0, c.width, c.height).data, pts = [];
    const step = W < 520 ? 2 : 3;
    for (let y = 0; y < c.height; y += step) for (let x = 0; x < c.width; x += step) if (data[(y * c.width + x) * 4 + 3] > 140) pts.push(x + (Math.random() - 0.5) * step, y + (Math.random() - 0.5) * step);
    const P = pts.length / 2; if (!P) return;
    // random subset (or repeat) of N points
    const idx = new Array(P); for (let i = 0; i < P; i++) idx[i] = i;
    for (let i = P - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    const chosen = []; for (let i = 0; i < N; i++) chosen.push(idx[i % P]);
    chosen.sort((a, b) => pts[a * 2] - pts[b * 2]);
    const birds = Array.from({ length: N }, (_, i) => i).sort((a, b) => px[a] - px[b]);
    for (let k = 0; k < N; k++) { const b = birds[k], p = chosen[k]; tx[b] = pts[p * 2]; ty[b] = pts[p * 2 + 1]; }
    for (let i = 0; i < N; i++) { const d = Math.hypot(tx[i] - px[i], ty[i] - py[i]); delay[i] = Math.min(1.1, d / W * 0.9) + Math.random() * 0.35; }
    if (RM) { for (let i = 0; i < N; i++) { px[i] = tx[i]; py[i] = ty[i]; vx[i] = 0.6; vy[i] = -0.2 + Math.random() * 0.4; } mode = "form"; setState("perched"); draw(); }
    else if (mode === "form") { modeT = 0; kick(); }
  };

  const setState = (s) => { readout.textContent = s === "perched" ? `perched · ${word}` : s; };

  const step = (dt) => {
    const f = dt * 60, sc = clamp(W / 800, 0.55, 1.15);
    const maxS = 2.7 * sc, minS = 1.2 * sc, sepR = 9 * sc, nR = 22;
    const rx = W * (0.5 + 0.3 * Math.sin(clock * 0.37)), ry = H * (0.44 + 0.17 * Math.sin(clock * 0.61 + 1.2));
    head.fill(-1);
    for (let i = 0; i < N; i++) { const c = clamp((px[i] / CELL) | 0, 0, cols - 1) + clamp((py[i] / CELL) | 0, 0, rows - 1) * cols; next[i] = head[c]; head[c] = i; }
    let energy = 0;
    const forming = mode === "form";
    for (let i = 0; i < N; i++) {
      const x = px[i], y = py[i];
      let ax = 0, ay = 0;
      const arriving = forming && modeT > delay[i];
      const dT = arriving ? Math.hypot(tx[i] - x, ty[i] - y) : 1e9;
      if (!arriving || dT > 10) {
        let sx = 0, sy = 0, avx = 0, avy = 0, cx = 0, cy = 0, n = 0;
        const gx = (x / CELL) | 0, gy = (y / CELL) | 0;
        for (let oy = -1; oy <= 1; oy++) { const yy = gy + oy; if (yy < 0 || yy >= rows) continue;
          for (let ox = -1; ox <= 1; ox++) { const xx = gx + ox; if (xx < 0 || xx >= cols) continue;
            for (let j = head[xx + yy * cols]; j !== -1; j = next[j]) { if (j === i) continue;
              const dx = px[j] - x, dy = py[j] - y, d2 = dx * dx + dy * dy; if (d2 > nR * nR) continue;
              if (d2 < sepR * sepR && d2 > 1e-4) { const d = Math.sqrt(d2); sx -= dx / d * (sepR - d) / sepR; sy -= dy / d * (sepR - d) / sepR; }
              avx += vx[j]; avy += vy[j]; cx += px[j]; cy += py[j]; n++; } } }
        ax += sx * 0.42; ay += sy * 0.42;
        if (n && !arriving) { ax += (avx / n - vx[i]) * 0.06 + (cx / n - x) * 0.0028; ay += (avy / n - vy[i]) * 0.06 + (cy / n - y) * 0.0028; }
      }
      if (arriving) {
        const dx = tx[i] - x, dy = ty[i] - y, d = dT || 1e-4;
        const want = Math.min(maxS * 1.8, d * 0.1);
        let sx = dx / d * want - vx[i], sy = dy / d * want - vy[i];
        const lim = 0.22 * sc + (d < 30 ? 0.3 : 0), m = Math.hypot(sx, sy); if (m > lim) { sx *= lim / m; sy *= lim / m; }
        ax += sx; ay += sy;
      } else {
        // roost pull + soft walls
        ax += (rx - x) * 0.00042; ay += (ry - y) * 0.0006;
        const mg = 40; if (x < mg) ax += (mg - x) * 0.006; if (x > W - mg) ax -= (x - W + mg) * 0.006; if (y < mg) ay += (mg - y) * 0.008; if (y > H * 0.82) ay -= (y - H * 0.82) * 0.01;
      }
      if (hawk) { const dx = x - hawk.x, dy = y - hawk.y, d2 = dx * dx + dy * dy; if (d2 < HAWK * HAWK) { const d = Math.sqrt(d2) || 1, k = (1 - d / HAWK) * 1.6; ax += dx / d * k; ay += dy / d * k; } }
      let nvx = vx[i] + ax * f, nvy = vy[i] + ay * f;
      let s = Math.hypot(nvx, nvy);
      const cap = arriving ? maxS * 1.8 : maxS * (hawk ? 1.5 : 1);
      if (s > cap) { nvx *= cap / s; nvy *= cap / s; s = cap; }
      if (!arriving && s < minS && s > 1e-4) { nvx *= minS / s; nvy *= minS / s; }
      if (arriving && dT < 18) { const damp = Math.pow(0.86, f); nvx *= damp; nvy *= damp; }
      vx[i] = nvx; vy[i] = nvy; px[i] = x + nvx * f; py[i] = y + nvy * f;
      if (arriving && dT < 3 && !hawk) { const k = 1 - Math.pow(0.85, f); px[i] += (tx[i] - px[i]) * k; py[i] += (ty[i] - py[i]) * k; }
      if (arriving && dT < 0.25 && Math.abs(nvx) + Math.abs(nvy) < 0.08) { px[i] = tx[i]; py[i] = ty[i]; vx[i] *= 0.6; vy[i] *= 0.6; }
      const ei = arriving ? dT + Math.abs(nvx) + Math.abs(nvy) : 99; if (ei > energy) energy = ei;
    }
    return energy;
  };

  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = "round"; ctx.strokeStyle = fg;
    const k = clamp(W / 760, 0.62, 1);
    for (let layer = 0; layer < 2; layer++) {
      ctx.globalAlpha = layer ? 0.95 : 0.5; ctx.lineWidth = (layer ? 1.9 : 1.3) * (0.75 + 0.25 * k);
      ctx.beginPath();
      for (let i = 0; i < N; i++) {
        if (depth[i] !== layer) continue;
        const s = Math.hypot(vx[i], vy[i]);
        const ux = s > 1e-3 ? vx[i] / s : 1, uy = s > 1e-3 ? vy[i] / s : 0;
        const L = ((layer ? 1.5 : 1.1) + Math.min(s, 4) * (0.7 + 0.25 * Math.sin(clock * 22 + phase[i]))) * k;
        ctx.moveTo(px[i] - ux * L, py[i] - uy * L); ctx.lineTo(px[i] + ux * L * 0.35, py[i] + uy * L * 0.35);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  const tick = (now) => {
    raf = 0;
    if (!visible || dead) return;
    const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now;
    clock += dt; modeT += dt;
    if (hawk && now - hawk.t > 520) hawk = null;   // the hawk passes when the pointer rests
    if (mode === "flock" && modeT > autoForm) { mode = "form"; modeT = 0; setState("gathering"); }
    const e = step(dt); draw();
    if (mode === "form" && e < 0.3 && !hawk && modeT > 1) { setState("perched"); live.textContent = `The flock wrote “${word}”.`; return; }
    raf = requestAnimationFrame(tick);
  };
  function kick() { if (!raf && visible && !RM && !dead) { last = 0; fg = getComputedStyle(sky).color || fg; raf = requestAnimationFrame(tick); } }

  const write = (w) => {
    word = w; heading.textContent = w;
    wordsEl.querySelectorAll("[data-word]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.word === w)));
    live.textContent = `Headline: ${w}`;
    if (!RM) { if (mode === "form") { // give them a lift before re-forming, like a flock changing its mind
        for (let i = 0; i < N; i++) { vx[i] += (Math.random() - 0.5) * 3; vy[i] -= 1.5 + Math.random() * 2; } }
      mode = "form"; modeT = -0.35; setState("gathering"); kick(); }
    sample();
  };
  const scatter = () => {
    if (RM) { live.textContent = "Scatter is off with reduced motion."; return; }
    for (let i = 0; i < N; i++) { const a = Math.atan2(py[i] - H * 0.47, px[i] - W / 2); vx[i] += Math.cos(a) * 3.5 + (Math.random() - 0.5) * 2; vy[i] += Math.sin(a) * 3.5 - 1; }
    mode = "flock"; modeT = 0; autoForm = 2.6; setState("swirling"); live.textContent = "Scattered. They'll come back."; kick();
  };

  wordsEl.querySelectorAll("[data-word]").forEach((b) => on(b, "click", () => write(b.dataset.word)));
  on(scatterBtn, "click", scatter);
  const local = (e) => { const r = sky.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  on(sky, "pointermove", (e) => { if (RM) return; hawk = { ...local(e), t: performance.now() }; kick(); });
  on(sky, "pointerleave", () => { hawk = null; kick(); });
  on(sky, "pointercancel", () => { hawk = null; downAt = null; });
  on(sky, "pointerdown", (e) => { downAt = { ...local(e), t: performance.now() }; if (!RM) { hawk = { ...local(e), t: performance.now() }; kick(); } });
  on(sky, "pointerup", (e) => {
    const p = local(e);
    if (downAt && Math.hypot(p.x - downAt.x, p.y - downAt.y) < 10 && performance.now() - downAt.t < 450) scatter();
    downAt = null; if (e.pointerType !== "mouse") hawk = null;
  });
  on(wordsEl, "keydown", (e) => {
    const bs = [...wordsEl.querySelectorAll("button")], i = bs.indexOf(document.activeElement);
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (i < 0 || d === undefined) return;
    e.preventDefault(); bs[(i + d + bs.length) % bs.length].focus();
  });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(); });
  let roT = 0;
  const ro = new ResizeObserver(() => { cancelAnimationFrame(roT); roT = requestAnimationFrame(() => { roT = 0; const w0 = W; size(); if (Math.abs(W - w0) > 1) sample(); draw(); kick(); }); });
  ro.observe(sky);

  size(); draw();
  if (RM) { mode = "form"; sample(); } else { sample(); kick(); }

  return () => { dead = true; offs.forEach((f) => f()); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(roT); raf = 0; };
}
