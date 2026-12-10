import { clamp, reduced } from "../../js/core.js";

// Candle Wind Loader — progress is a candle burning down. The flame is a verlet chain rooted at the wick: buoyancy
// pulls every node up, so its lean is simply atan(wind / buoyancy), the upper nodes catch more of the air, and
// distance constraints keep its length. Air near the flame is a smoothed field fed by the pointer: being close pushes
// gently away from you, moving fast makes a gust proportional to your velocity. An Ornstein–Uhlenbeck process drives
// the natural flicker (length and brightness), which also lights the card. Cancel / dismiss blows it out: a gust
// stretches and starves the flame, it gutters and detaches, the wick ember fades and a curl-noise smoke wisp rises.

const N = 10, STEP = 1 / 120;
const TAU = Math.PI * 2;

export default function mount(root) {
  const host = root.querySelector(".ma-candle-wind");
  if (!host) return () => {};
  const stage = host.querySelector("[data-cw-stage]"), cv = host.querySelector("[data-cw-canvas]"), card = host.querySelector("[data-cw-card]");
  const pctEl = host.querySelector("[data-cw-pct]"), stateEl = host.querySelector("[data-cw-state]"), bar = host.querySelector("[data-cw-bar]"), fill = host.querySelector("[data-cw-fill]");
  const startBtn = host.querySelector("[data-cw-start]"), cancelBtn = host.querySelector("[data-cw-cancel]"), readout = host.querySelector("[data-cw-readout]"), live = host.querySelector("[data-cw-live]");
  const g = cv.getContext("2d");
  const RM = reduced();
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 300, H = 380, dpr = 1, S = 1;
  const nodes = Array.from({ length: N + 1 }, () => ({ x: 0, y: 0, px: 0, py: 0 }));
  const wind = { x: 0, y: 0 }, ptr = { x: 0, y: 0, vx: 0, vy: 0, in: false, t: 0 };
  let ou = 0, ou2 = 0, life = 1, lit = true, out = 0, ember = 0, gust = 0, gustDir = 1, progress = 0, running = false, done = false;
  const smoke = [];
  let raf = 0, last = 0, visible = true, t = 0, kbWind = 0;

  const wick = () => {
    const baseY = H - 26 * S, candleH = (H * 0.5) * (1 - progress * 0.78) + 18 * S;
    return { x: W / 2, y: baseY - candleH - 7 * S, top: baseY - candleH, baseY };
  };
  const seg = () => (H * 0.2) / N * (0.55 + 0.45 * life) * (1 + ou * 0.05);
  const resetFlame = () => { const w = wick(); nodes.forEach((n, i) => { n.x = n.px = w.x; n.y = n.py = w.y - i * seg(); }); };
  const resize = () => {
    const r = stage.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1); S = H / 380;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    resetFlame(); draw();
  };

  /* ---------- physics ---------- */
  const physics = (dt) => {
    t += dt;
    // OU flicker: mean-reverting noise, two time scales
    ou += -ou * 6 * dt + Math.sqrt(dt) * 2.4 * (Math.random() * 2 - 1) * 1.7;
    ou2 += -ou2 * 1.4 * dt + Math.sqrt(dt) * 0.9 * (Math.random() * 2 - 1) * 1.7;
    const w = wick();
    // wind field at the flame from the pointer: proximity push + velocity gust
    let tx = ou2 * 40 + kbWind, ty = 0;
    if (ptr.in) {
      const fx = w.x, fy = w.y - H * 0.08, dx = fx - ptr.x, dy = fy - ptr.y, d = Math.hypot(dx, dy) || 1;
      const near = Math.exp(-d / (150 * S));
      tx += (dx / d) * 950 * near; ty += (dy / d) * 260 * near;
      const gv = Math.exp(-d / (130 * S)); tx += ptr.vx * 1.3 * gv; ty += ptr.vy * 0.4 * gv;
    }
    ptr.vx *= Math.exp(-dt * 8); ptr.vy *= Math.exp(-dt * 8);
    kbWind *= Math.exp(-dt * 3);
    if (gust > 0) { tx += gustDir * 2600 * gust; gust -= dt * 2.2; }
    wind.x += (tx - wind.x) * (1 - Math.exp(-dt * 9)); wind.y += (ty - wind.y) * (1 - Math.exp(-dt * 9));
    const wmag = Math.hypot(wind.x, wind.y);
    // starving: strong wind shortens and dims the flame; blown out → life collapses
    if (!lit) { life = Math.max(0, life - dt * (life > 0.3 ? 2.4 : 1.4)); }
    else life += (clamp(1 - Math.max(0, wmag - 700) / 2200, 0.35, 1) - life) * (1 - Math.exp(-dt * 5));
    ember = lit ? 1 : Math.max(0, ember - dt * 0.55);
    // verlet chain
    const L = seg(), BUOY = 1500;
    nodes[0].x = w.x + wind.x * 0.0015; nodes[0].y = w.y;
    for (let i = 1; i <= N; i++) {
      const n = nodes[i], k = Math.pow(i / N, 0.7);
      const vx = (n.x - n.px) * 0.9, vy = (n.y - n.py) * 0.9;
      n.px = n.x; n.py = n.y;
      n.x += vx + (wind.x * k + Math.sin(t * 13 + i) * ou * 20 * k) * dt * dt;
      n.y += vy + (-BUOY + wind.y * k) * dt * dt;
    }
    for (let it = 0; it < 4; it++) for (let i = 1; i <= N; i++) {
      const a = nodes[i - 1], b = nodes[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, diff = (d - L) / d;
      if (i === 1) { b.x -= dx * diff; b.y -= dy * diff; } else { a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; }
    }
    // smoke
    if (!lit && out < 1.6) { out += dt; const want = small ? 1 : 2; for (let j = 0; j < want; j++) if (Math.random() < 0.7) smoke.push({ x: w.x + (Math.random() - 0.5) * 2, y: w.y, vx: (Math.random() - 0.5) * 6 + wind.x * 0.02, vy: -40 - Math.random() * 20, r: 2 * S, a: 0.32 * (1 - out / 1.6), ph: Math.random() * TAU }); }
    for (let i = smoke.length - 1; i >= 0; i--) {
      const p = smoke[i];
      // cheap curl: a rotating velocity field from two sines, plus buoyancy
      const cx = Math.sin(p.y * 0.035 + t * 1.3 + p.ph * 0.2), cy = Math.cos(p.x * 0.04 - t * 1.1);
      p.vx += (cx * 38 + wind.x * 0.03) * dt; p.vy += (cy * 10 - 26) * dt; p.vx *= 0.985; p.vy *= 0.985;
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 7 * S; p.a -= dt * 0.13;
      if (p.a <= 0 || p.y < -20) smoke.splice(i, 1);
    }
    if (running) {
      progress = Math.min(1, progress + dt / 14);
      if (progress >= 1) { running = false; done = true; ui(); live.textContent = "Export complete. Dismiss to blow the candle out."; }
    }
  };

  /* ---------- draw ---------- */
  const flamePath = (wscale) => {
    const L = [], R = [], wmax = 15 * S * (0.45 + 0.55 * life) * wscale;
    for (let i = 0; i <= N; i++) {
      const a = nodes[Math.max(0, i - 1)], b = nodes[Math.min(N, i + 1)], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d, ny = dx / d, s = i / N;
      const w = wmax * Math.sin(Math.PI * Math.pow(s * 0.98 + 0.02, 0.5)) * (1 - 0.25 * s);
      L.push([nodes[i].x + nx * w, nodes[i].y + ny * w]); R.push([nodes[i].x - nx * w, nodes[i].y - ny * w]);
    }
    const tip = nodes[N], base = nodes[0];
    const pts = [[base.x, base.y + 4 * S * wscale], ...L.slice(1), [tip.x, tip.y], ...R.slice(1).reverse()];
    g.beginPath(); g.moveTo((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
    for (let i = 1; i <= pts.length; i++) { const p = pts[i % pts.length], q = pts[(i + 1) % pts.length]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
    g.closePath();
  };
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const w = wick(), cw = Math.min(W * 0.24, 64 * S), b = clamp((1 + ou * 0.07) * life, 0, 1.2);
    // saucer
    g.fillStyle = "rgba(23,23,20,.35)"; g.beginPath(); g.ellipse(W / 2, w.baseY + 6 * S, cw * 1.6, 9 * S, 0, 0, TAU); g.fill();
    const sg = g.createLinearGradient(W / 2 - cw * 1.6, 0, W / 2 + cw * 1.6, 0); sg.addColorStop(0, "#3a3934"); sg.addColorStop(0.5, "#6b6960"); sg.addColorStop(1, "#2a2925");
    g.fillStyle = sg; g.beginPath(); g.ellipse(W / 2, w.baseY, cw * 1.5, 8 * S, 0, 0, TAU); g.fill();
    // candle body: cream wax, lit from the flame above
    const bg = g.createLinearGradient(W / 2 - cw, 0, W / 2 + cw, 0);
    bg.addColorStop(0, "#b9b09b"); bg.addColorStop(0.35, "#f3ecdc"); bg.addColorStop(0.6, "#e9e1cf"); bg.addColorStop(1, "#9d957f");
    g.fillStyle = bg; g.beginPath(); g.moveTo(W / 2 - cw, w.top); g.lineTo(W / 2 - cw, w.baseY); g.ellipse(W / 2, w.baseY, cw, 6 * S, 0, Math.PI, 0, true); g.lineTo(W / 2 + cw, w.top); g.closePath(); g.fill();
    // warm subsurface glow near the top
    const ss = g.createLinearGradient(0, w.top, 0, w.top + 70 * S); ss.addColorStop(0, `rgba(255,170,70,${0.45 * b})`); ss.addColorStop(1, "rgba(255,170,70,0)");
    g.fillStyle = ss; g.fillRect(W / 2 - cw, w.top, cw * 2, 70 * S);
    // one wax drip on the rim
    g.fillStyle = "#efe7d5"; g.beginPath(); g.ellipse(W / 2 + cw * 0.62, w.top + 14 * S, 4 * S, 15 * S, 0, 0, TAU); g.fill();
    // top + melt pool
    g.fillStyle = "#d9d0bb"; g.beginPath(); g.ellipse(W / 2, w.top, cw, 7 * S, 0, 0, TAU); g.fill();
    g.fillStyle = `rgba(255,196,110,${0.5 * b})`; g.beginPath(); g.ellipse(W / 2, w.top + 0.5, cw * 0.72, 4.6 * S, 0, 0, TAU); g.fill();
    // wick, bent with the flame
    const lean = nodes[2].x - nodes[0].x;
    g.strokeStyle = "#1d1c19"; g.lineWidth = 2.2 * S; g.lineCap = "round";
    g.beginPath(); g.moveTo(W / 2, w.top + 1); g.quadraticCurveTo(W / 2, w.y + 3 * S, W / 2 + clamp(lean * 0.2, -4, 4) * S, w.y); g.stroke();
    if (ember > 0) { g.fillStyle = `rgba(255,${110 + 60 * ember | 0},40,${ember})`; g.beginPath(); g.arc(W / 2 + clamp(lean * 0.2, -4, 4) * S, w.y, 1.8 * S, 0, TAU); g.fill(); }
    // smoke
    for (const p of smoke) { g.fillStyle = `rgba(160,158,150,${Math.max(0, p.a) * 0.55})`; g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fill(); }
    if (life > 0.02) {
      const tip = nodes[N], base = nodes[0], fh = Math.hypot(tip.x - base.x, tip.y - base.y);
      g.globalCompositeOperation = "lighter";
      const gl = g.createRadialGradient(base.x, base.y - fh * 0.4, 0, base.x, base.y - fh * 0.4, 110 * S * b);
      gl.addColorStop(0, `rgba(255,170,70,${0.28 * b})`); gl.addColorStop(1, "rgba(255,140,40,0)");
      g.fillStyle = gl; g.fillRect(0, 0, W, H);
      const og = g.createLinearGradient(base.x, base.y + 4 * S, tip.x, tip.y);
      og.addColorStop(0, `rgba(70,110,255,${0.55 * life})`); og.addColorStop(0.14, `rgba(255,150,50,${0.75 * life})`); og.addColorStop(0.45, `rgba(255,190,80,${0.95 * life})`); og.addColorStop(1, "rgba(255,120,30,0)");
      flamePath(1); g.fillStyle = og; g.fill();
      const cg = g.createLinearGradient(base.x, base.y, tip.x, tip.y);
      cg.addColorStop(0, "rgba(255,240,200,0)"); cg.addColorStop(0.2, `rgba(255,248,225,${0.95 * life})`); cg.addColorStop(0.7, `rgba(255,230,160,${0.5 * life})`); cg.addColorStop(1, "rgba(255,220,140,0)");
      flamePath(0.5); g.fillStyle = cg; g.fill();
      g.globalCompositeOperation = "source-over";
    }
    host.style.setProperty("--cw-light", (b * 0.9 + 0.1 * ember * 0).toFixed(3));
    const ms = Math.hypot(wind.x, wind.y) / 300;
    readout.textContent = `wind ${ms.toFixed(1)} m/s · ${lit ? (life < 0.6 ? "guttering" : "lit") : smoke.length ? "smoke" : "out"}`;
  };

  /* ---------- ui ---------- */
  const word = () => (!lit ? (done ? "dismissed" : "cancelled") : done ? "done, still lit" : running ? (progress > 0.75 ? "nearly a stub" : "burning") : progress > 0 ? "paused" : "ready to burn");
  const ui = () => {
    const p = Math.round(progress * 100);
    pctEl.textContent = p + "%"; stateEl.textContent = word(); fill.style.width = progress * 100 + "%";
    bar.setAttribute("aria-valuenow", String(p)); bar.setAttribute("aria-valuetext", `${p} percent, ${word()}`);
    startBtn.textContent = !lit ? "Relight" : running ? "Exporting…" : done ? "Again" : "Start export";
    startBtn.disabled = running && lit;
    cancelBtn.textContent = done ? "Dismiss" : "Cancel"; cancelBtn.disabled = !lit;
  };
  let lastQ = -1;

  /* ---------- loop ---------- */
  const tick = (now) => {
    raf = 0; if (!visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const n = Math.max(1, Math.round(dt / STEP)); for (let i = 0; i < n; i++) physics(dt / n);
    draw(); ui();
    const q = Math.floor(progress * 4); if (running && q !== lastQ) { lastQ = q; if (q > 0 && q < 4) live.textContent = `${q * 25} percent.`; }
    if (lit || life > 0 || smoke.length || ember > 0) raf = requestAnimationFrame(tick); else last = 0;
  };
  const kick = () => { if (RM) { draw(); ui(); return; } if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // reduced motion: a still flame; progress advances in coarse steps on a timer; blowing out is instant
  let rmTimer = 0;
  const rmRun = () => { clearInterval(rmTimer); rmTimer = setInterval(() => { if (!running) { clearInterval(rmTimer); return; } progress = Math.min(1, progress + 0.1); if (progress >= 1) { running = false; done = true; live.textContent = "Export complete."; } resetFlame(); draw(); ui(); }, 1400); };

  /* ---------- actions ---------- */
  const blowOut = () => {
    if (!lit) return;
    lit = false; out = 0; gust = 1; gustDir = Math.random() < 0.5 ? -1 : 1; running = false;
    live.textContent = done ? "Dismissed. The candle is out." : `Cancelled at ${Math.round(progress * 100)} percent. The candle is out.`;
    if (RM) { life = 0; ember = 0; clearInterval(rmTimer); draw(); ui(); return; }
    kick(); ui();
  };
  on(cancelBtn, "click", blowOut);
  on(startBtn, "click", () => {
    if (!lit) { lit = true; life = 0.2; ember = 1; smoke.length = 0; if (done) { progress = 0; done = false; } live.textContent = "Relit."; resetFlame(); if (RM) life = 1; kick(); ui(); return; }
    if (done) { progress = 0; done = false; lastQ = -1; resetFlame(); }
    running = true; live.textContent = "Export started."; ui();
    if (RM) rmRun(); else kick();
  });

  const local = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  on(card, "pointermove", (e) => {
    const p = local(e), now = performance.now(), dt = Math.max(8, now - ptr.t) / 1000;
    if (ptr.in) { ptr.vx = ptr.vx * 0.5 + 0.5 * clamp((p.x - ptr.x) / dt, -3000, 3000); ptr.vy = ptr.vy * 0.5 + 0.5 * clamp((p.y - ptr.y) / dt, -3000, 3000); }
    ptr.x = p.x; ptr.y = p.y; ptr.t = now; ptr.in = e.pointerType === "mouse" || e.buttons > 0;
    kick();
  });
  on(card, "pointerleave", () => { ptr.in = false; });
  on(card, "pointerup", (e) => { if (e.pointerType !== "mouse") ptr.in = false; });
  on(stage, "pointerdown", (e) => {
    // a tap is a puff from the finger toward the flame
    const p = local(e), w = wick(); const dx = w.x - p.x; kbWind += Math.sign(dx || 1) * 1400 * Math.exp(-Math.abs(dx) / (220 * S)); ptr.x = p.x; ptr.y = p.y; ptr.t = performance.now(); ptr.in = true; kick();
  });
  on(stage, "keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); kbWind += (e.key === "ArrowRight" ? 1 : -1) * 900; live.textContent = `A breath from the ${e.key === "ArrowRight" ? "left" : "right"}.`; kick(); }
  });

  const ro = new ResizeObserver(resize); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(stage);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  resize();
  if (!RM) for (let i = 0; i < 120; i++) physics(STEP); else { for (let i = 0; i < 240; i++) physics(STEP); ou = ou2 = 0; }
  ui(); kick();

  return () => { offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); stop(); clearInterval(rmTimer); host.style.removeProperty("--cw-light"); };
}
