import { clamp, reduced } from "../../js/core.js";

// Firefly Word — pulse-coupled oscillators that only agree when watched.
// Blinking: Mirollo–Strogatz integrate-and-fire. Each fly's phase φ climbs at its own rate ω (±9% spread); at φ ≥ 1 it
// flashes and resets, and while the swarm is "called" every flash pushes every other phase forward by ε (flies pushed
// past 1 fire in the same instant and are absorbed into the group). That is how real Pteroptyx swarms lock up, and here
// the flashes visibly fall into one beat. Sync is the Kuramoto order parameter r = |⟨e^{2πiφ}⟩|.
// Motion: drifting flies follow an Ornstein–Uhlenbeck velocity (mean-reverting noise) with soft walls; called flies are
// spring-damped to a glyph point (blue-noise sampled from the word) with a small OU hover so they still look alive.

const WORD = "quiet";
const EPS = 0.09;

export default function mount(root) {
  const host = root.querySelector(".ma-firefly-word");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const meadow = q("[data-fw-meadow]"), cv = q("[data-fw-canvas]"), callBtn = q("[data-fw-call]"), callLabel = q("[data-fw-call-label]");
  const readout = q("[data-fw-readout]"), meta = q("[data-fw-meta]"), live = q("[data-fw-live]"), photo = q("[data-fw-photo]");
  const ctx = cv.getContext("2d");
  if (!ctx) return () => {};
  if (photo) photo.src = new URL("../../assets/img/forest-sm.webp", import.meta.url).href;
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  // one glow sprite, drawn additively
  const SPR = 48, spr = document.createElement("canvas"); spr.width = spr.height = SPR;
  { const g = spr.getContext("2d"), gr = g.createRadialGradient(SPR / 2, SPR / 2, 0, SPR / 2, SPR / 2, SPR / 2);
    gr.addColorStop(0, "rgba(236,255,170,1)"); gr.addColorStop(0.12, "rgba(208,255,65,.9)"); gr.addColorStop(0.4, "rgba(208,255,65,.22)"); gr.addColorStop(1, "rgba(208,255,65,0)");
    g.fillStyle = gr; g.fillRect(0, 0, SPR, SPR); }

  let W = 0, H = 0, dpr = 1, N = 0, dead = false, raf = 0, last = 0, visible = true;
  let x, y, vx, vy, hx, hy, tx, ty, ph, om, fl;
  let called = false, hover = false, held = false, pressed = false, calm = 0, r = 0, said = false, sampleId = 0, metaT = 0;

  const alloc = (n) => {
    x = new Float32Array(n); y = new Float32Array(n); vx = new Float32Array(n); vy = new Float32Array(n); hx = new Float32Array(n); hy = new Float32Array(n);
    tx = new Float32Array(n); ty = new Float32Array(n); ph = new Float32Array(n); om = new Float32Array(n); fl = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      x[i] = W * (0.06 + 0.88 * Math.random()); y[i] = H * (0.12 + 0.8 * Math.random());
      ph[i] = Math.random(); om[i] = (1 / 1.15) * (1 + (Math.random() - 0.5) * 0.18); tx[i] = x[i]; ty[i] = y[i];
    }
  };
  const size = () => {
    const rc = meadow.getBoundingClientRect(), nW = Math.max(1, rc.width), nH = Math.max(1, rc.height);
    if (W && x) { const sx = nW / W, sy = nH / H; for (let i = 0; i < N; i++) { x[i] *= sx; y[i] *= sy; } }
    W = nW; H = nH; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const want = W < 520 ? 130 : 230;
    if (want !== N) { N = want; alloc(N); }
  };

  // blue-noise points on the word (greedy Poisson-disc over glyph pixels, shrinking the radius until N fit)
  const sample = async () => {
    const id = ++sampleId;
    try { await document.fonts.load("italic 640 100px Fraunces"); } catch (e) { /* serif fallback */ }
    if (dead || id !== sampleId) return;
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(W)); c.height = Math.max(1, Math.round(H));
    const g = c.getContext("2d"); if (!g) return;
    g.font = "italic 640 100px Fraunces, Georgia, serif"; const m = g.measureText(WORD).width || 260;
    const fs = Math.min(100 * W * 0.78 / m, H * 0.62);
    g.font = `italic 640 ${fs}px Fraunces, Georgia, serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(WORD, W / 2, H * 0.48);
    const d = g.getImageData(0, 0, c.width, c.height).data, cand = [];
    for (let yy = 0; yy < c.height; yy += 2) for (let xx = 0; xx < c.width; xx += 2) if (d[(yy * c.width + xx) * 4 + 3] > 150) cand.push(xx, yy);
    const C = cand.length / 2; if (!C) return;
    const order = Array.from({ length: C }, (_, i) => i); for (let i = C - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [order[i], order[j]] = [order[j], order[i]]; }
    let pts = [];
    for (let md = fs * 0.16; md > 1.5; md *= 0.88) {
      pts = []; const md2 = md * md;
      for (const k of order) { const px = cand[k * 2], py = cand[k * 2 + 1]; let ok = true; for (let p = 0; p < pts.length; p += 2) { const dx = pts[p] - px, dy = pts[p + 1] - py; if (dx * dx + dy * dy < md2) { ok = false; break; } } if (ok) { pts.push(px, py); if (pts.length / 2 >= N) break; } }
      if (pts.length / 2 >= N) break;
    }
    const P = pts.length / 2; if (!P) return;
    // pair flies with points by x so nobody crosses the whole meadow
    const ti = Array.from({ length: P }, (_, i) => i).sort((a, b) => pts[a * 2] - pts[b * 2]);
    const fi = Array.from({ length: N }, (_, i) => i).sort((a, b) => x[a] - x[b]);
    for (let k = 0; k < N; k++) { const p = ti[Math.floor(k * P / N)]; tx[fi[k]] = pts[p * 2]; ty[fi[k]] = pts[p * 2 + 1]; }
    if (RM) staticDraw();
  };

  const order = () => { let s = 0, c = 0; for (let i = 0; i < N; i++) { const a = ph[i] * 6.2832; s += Math.sin(a); c += Math.cos(a); } return Math.hypot(s, c) / N; };

  const step = (dt) => {
    const sc = clamp(W / 800, 0.6, 1.1);
    calm += ((called ? 1 : 0) - calm) * (1 - Math.exp(-dt * (called ? 1.6 : 0.9)));
    // oscillators
    let fired = 0;
    for (let i = 0; i < N; i++) {
      const w0 = 1 / 1.15; om[i] += (((called ? w0 : om[i]) - om[i])) * dt * 0.6;   // called flies pull their tempo together
      ph[i] += om[i] * dt; fl[i] *= Math.exp(-dt * 4.2);
      if (ph[i] >= 1) { ph[i] -= 1; fl[i] = 1; fired++; }
    }
    if (fired && called) {
      const push = EPS * Math.min(1, fired / N * 14) * 2.6;
      let again = true, guard = 0;
      while (again && guard++ < 4) { again = false; let n2 = 0;
        for (let i = 0; i < N; i++) { if (fl[i] > 0.98) continue; ph[i] += push * calm; if (ph[i] >= 1) { ph[i] = 0; fl[i] = 1; n2++; } }
        if (n2) again = true; }
    }
    if (!called) for (let i = 0; i < N; i++) om[i] += (Math.random() - 0.5) * dt * 0.02;   // tempi wander apart when no one is looking
    // motion
    const f = dt * 60, ou = Math.sqrt(dt);
    for (let i = 0; i < N; i++) {
      hx[i] += -hx[i] * dt * 1.2 + (Math.random() - 0.5) * ou * 2.2; hy[i] += -hy[i] * dt * 1.2 + (Math.random() - 0.5) * ou * 2.2;
      if (calm > 0.02 && called) {
        const k = 4.2 * calm, c = 3.6;
        const ax = (tx[i] + hx[i] * 1.4 - x[i]) * k - vx[i] * c, ay = (ty[i] + hy[i] * 1.4 - y[i]) * k - vy[i] * c;
        vx[i] += ax * dt; vy[i] += ay * dt;
      } else {
        const tvx = hx[i] * 16 * sc, tvy = hy[i] * 12 * sc - 1.5;
        vx[i] += (tvx - vx[i]) * dt * 1.8; vy[i] += (tvy - vy[i]) * dt * 1.8;
        const mg = 26; if (x[i] < mg) vx[i] += 18 * dt; if (x[i] > W - mg) vx[i] -= 18 * dt; if (y[i] < H * 0.1) vy[i] += 16 * dt; if (y[i] > H * 0.94) vy[i] -= 16 * dt;
      }
      const s = Math.hypot(vx[i], vy[i]), cap = 260 * sc; if (s > cap) { vx[i] *= cap / s; vy[i] *= cap / s; }
      x[i] += vx[i] * dt; y[i] += vy[i] * dt;
      void f;
    }
  };

  const draw = (lit) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    const base = W < 520 ? 20 : 27;
    for (let i = 0; i < N; i++) {
      const b = lit !== undefined ? lit : fl[i];
      const floor = 0.1 + 0.32 * calm; const a = floor + (0.78 - floor) * b; const s = base * (0.5 + 0.08 * calm + 0.4 * b);
      ctx.globalAlpha = a; ctx.drawImage(spr, x[i] - s / 2, y[i] - s / 2, s, s);
    }
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    // bodies: tiny dark-gold dots so unlit flies are still there
    ctx.fillStyle = "rgba(208,255,65,.55)";
    ctx.beginPath(); for (let i = 0; i < N; i++) { ctx.moveTo(x[i] + 1.1, y[i]); ctx.arc(x[i], y[i], 1.1, 0, 6.2832); } ctx.fill();
  };
  const staticDraw = () => { for (let i = 0; i < N; i++) { x[i] = tx[i]; y[i] = ty[i]; } draw(called ? 0.75 : 0.42); };

  const report = (now) => {
    if (now - metaT < 250) return; metaT = now;
    r = order();
    readout.textContent = `sync ${r.toFixed(2)}`;
    meta.textContent = `${N} flies · ${r > 0.9 ? "in step" : r > 0.5 ? "finding the beat" : "out of step"}`;
    if (called && r > 0.92 && !said) { said = true; live.textContent = `They agree: “${WORD}”. Sync ${r.toFixed(2)}.`; }
    if (!called) said = false;
  };

  const tick = (now) => {
    raf = 0;
    if (!visible || dead) return;
    const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now;
    step(dt); draw(); report(now);
    raf = requestAnimationFrame(tick);
  };
  function kick() { if (!raf && visible && !RM && !dead && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } }

  const update = () => {
    const c = hover || held || pressed;
    if (c === called) return;
    called = c;
    host.classList.toggle("is-called", called);
    if (RM) { staticDraw(); live.textContent = called ? `The fireflies spell “${WORD}”.` : "The fireflies drift."; }
  };
  const setPressed = (v) => { pressed = v; callBtn.setAttribute("aria-pressed", String(v)); callLabel.textContent = v ? "Let them go" : "Call them"; update(); if (!v && !RM) live.textContent = "Let go. They lose the beat."; };

  on(callBtn, "click", () => setPressed(!pressed));
  on(meadow, "pointerenter", (e) => { if (e.pointerType === "mouse") { hover = true; update(); } });
  on(meadow, "pointerleave", (e) => { if (e.pointerType === "mouse") { hover = false; update(); } });
  on(meadow, "pointerdown", (e) => { if (e.pointerType !== "mouse") { held = true; update(); } });
  const unhold = () => { if (held) { held = false; update(); } };
  on(meadow, "pointerup", unhold); on(meadow, "pointercancel", unhold);
  on(meadow, "contextmenu", (e) => e.preventDefault());

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(); });
  let roT = 0;
  const ro = new ResizeObserver(() => { cancelAnimationFrame(roT); roT = requestAnimationFrame(() => { roT = 0; const w0 = W; size(); if (Math.abs(W - w0) > 1) sample(); if (RM) staticDraw(); else draw(); }); });
  ro.observe(meadow);

  size(); sample();
  if (RM) { readout.textContent = "sync —"; meta.textContent = `${N} flies · still`; staticDraw(); }
  else { draw(); kick(); }

  return () => { dead = true; offs.forEach((f) => f()); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(roT); raf = 0; };
}
