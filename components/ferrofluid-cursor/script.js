import { clamp, reduced } from "../../js/core.js";

// Ferrofluid Cursor — a CTA made of magnetic fluid. The pointer is a magnet: field strength B falls off with distance
// (B = 1 / (1 + ((d/R − 1)/1.6)²)). The blob is tethered to the dish by surface tension and pulled toward the magnet,
// stretches into a teardrop, and once B crosses the critical field (Rosensweig instability, Bc ≈ 0.3) a crown of
// conical spikes grows on the side facing it, each on its own damped spring so they rise out of unison and lean along
// the field. The rim is a 1D wave equation on a circle, so acceleration sloshes the surface. Click = magnet slams on,
// full crown, and you're on the list.

const W_N = 120;          // wave samples on the rim
const R_N = 360;          // render samples
const K = 31;             // spike sites around the circle
const STEP = 1 / 120;
const TAU = Math.PI * 2;
const BC = 0.3;           // critical field

export default function mount(root) {
  const host = root.querySelector(".ma-ferrofluid-cursor");
  if (!host) return () => {};
  const dish = host.querySelector("[data-ff-dish]"), cv = host.querySelector("[data-ff-canvas]"), cta = host.querySelector("[data-ff-cta]");
  const label = host.querySelector("[data-ff-label]"), readout = host.querySelector("[data-ff-readout]"), stateEl = host.querySelector("[data-ff-state]"), live = host.querySelector("[data-ff-live]");
  const g = cv.getContext("2d");
  const RM = reduced();
  const finePtr = matchMedia("(pointer: fine)").matches;
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let S = 300, dpr = 1, P = 140, R = 50;           // canvas css size, plate radius, blob radius
  const c = { x: 0, y: 0, vx: 0, vy: 0 };            // blob centre relative to dish centre
  const u = new Float32Array(W_N), uv = new Float32Array(W_N);   // rim wave
  const A = new Float32Array(K), Av = new Float32Array(K);       // spike heights (in R units)
  const kStiff = Float32Array.from({ length: K }, (_, i) => 70 + ((i * 37) % 11) * 7);   // slightly different springs → rise out of unison
  const jitter = Float32Array.from({ length: K }, (_, i) => 0.86 + ((i * 53) % 9) * 0.035);
  const px = new Float32Array(R_N), py = new Float32Array(R_N);
  let mag = null;               // magnet in dish coords (relative to centre) or null
  let kbMag = false, kbAng = -0.9;
  let B = 0, phi = -Math.PI / 2, phiS = -Math.PI / 2, crown = 0, joined = false, pos = 0;
  let raf = 0, last = 0, acc = 0, visible = true, ticking = false;

  const resize = () => {
    const r = dish.getBoundingClientRect();
    S = Math.max(160, r.width); dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(S * dpr); cv.height = Math.round(S * dpr);
    P = S * 0.47; R = S * 0.165;
    cta.style.width = cta.style.height = Math.round(R * 2) + "px"; cta.style.margin = `${-R}px 0 0 ${-R}px`;
    draw();
  };

  const fieldTarget = () => {
    if (!mag) return 0;
    const d = Math.hypot(mag.x - c.x, mag.y - c.y) / R;
    return 1 / (1 + ((Math.max(0, d - 1)) / 1.6) ** 2);
  };
  const angDiff = (a, b) => { let d = a - b; d -= Math.round(d / TAU) * TAU; return d; };

  const physics = (dt) => {
    const Bt = Math.max(fieldTarget(), crown);
    B += (Bt - B) * (1 - Math.exp(-dt * (Bt > B ? 9 : 4)));        // magnetisation lag: snaps on, relaxes slower
    crown *= Math.exp(-dt * 1.1); if (crown < 0.01) crown = 0;
    if (mag) phi = Math.atan2(mag.y - c.y, mag.x - c.x);
    phiS += angDiff(phi, phiS) * (1 - Math.exp(-dt * 7));            // spike pattern migrates toward the field
    // blob centre: surface-tension tether to the middle + magnetic pull, bounded by the plate
    let fx = -c.x * 26, fy = -c.y * 26;
    if (mag) { const dx = mag.x - c.x, dy = mag.y - c.y, d = Math.hypot(dx, dy) || 1; const f = B * B * 900; fx += (dx / d) * f; fy += (dy / d) * f; }
    const ax = fx - c.vx * 7.5, ay = fy - c.vy * 7.5;
    c.vx += ax * dt; c.vy += ay * dt; c.x += c.vx * dt; c.y += c.vy * dt;
    const lim = P - R * 1.55, cd = Math.hypot(c.x, c.y);
    if (cd > lim) { c.x *= lim / cd; c.y *= lim / cd; const n = (c.vx * c.x + c.vy * c.y) / (cd * cd); c.vx -= n * c.x; c.vy -= n * c.y; }
    // rim: 1D wave on a circle, forced by inertia (the trailing side bulges)
    const dth = TAU / W_N, c2 = (4.2 / dth) ** 2, s = 0.0026 / R * 60;
    for (let i = 0; i < W_N; i++) {
      const th = i * dth, lap = u[(i + 1) % W_N] - 2 * u[i] + u[(i - 1 + W_N) % W_N];
      const an = ax * Math.cos(th) + ay * Math.sin(th);
      uv[i] += (c2 * lap - 60 * u[i] - 2.4 * uv[i] - an * s) * dt;
    }
    for (let i = 0; i < W_N; i++) { u[i] += uv[i] * dt; u[i] = clamp(u[i], -0.35, 0.35); }
    // spikes: Rosensweig — only above the critical field; taller and more concentrated as the magnet closes in
    const H = Math.max(0, B - BC) / (1 - BC);
    const sigma = crown > 0.05 ? 0.55 + crown * 3.2 : 0.38 + (1 - B) * 0.7;
    for (let k = 0; k < K; k++) {
      const off = (k - (K - 1) / 2) * (TAU / K);
      const tgt = 1.05 * H ** 1.15 * Math.exp(-(off * off) / (2 * sigma * sigma)) * jitter[k];
      Av[k] += (kStiff[k] * (tgt - A[k]) - 9 * Av[k]) * dt; A[k] += Av[k] * dt;
      if (A[k] < -0.04) { A[k] = -0.04; Av[k] = 0; }
    }
  };

  const shape = () => {
    const w = (TAU / K) * 0.5, lean = 0.32 * B, lx = Math.cos(phiS), ly = Math.sin(phiS);
    const cx = S / 2 + c.x, cy = S / 2 + c.y;
    for (let i = 0; i < R_N; i++) {
      const th = (i / R_N) * TAU, nx = Math.cos(th), ny = Math.sin(th);
      // rim wave (linear interp)
      const f = (i / R_N) * W_N, i0 = Math.floor(f) % W_N, i1 = (i0 + 1) % W_N, t = f - Math.floor(f);
      const cosr = Math.cos(th - phiS);
      let r = R * (1 + u[i0] * (1 - t) + u[i1] * t + 0.24 * B * Math.max(0, cosr) ** 3 - 0.05 * B * Math.max(0, -cosr));
      // spike contribution: conical, concave flanks
      const rel = angDiff(th, phiS) + (K - 1) / 2 * (TAU / K);
      const kf = rel / (TAU / K), k0 = Math.round(kf);
      let sp = 0;
      for (let k = k0 - 1; k <= k0 + 1; k++) {
        const kk = ((k % K) + K) % K, d = Math.abs(rel - k * (TAU / K));
        if (d < w && A[kk] > 0) sp += A[kk] * R * (1 - d / w) ** 1.9;
      }
      const dx = nx * (1 - lean) + lx * lean, dy = ny * (1 - lean) + ly * lean;
      px[i] = cx + nx * r + dx * sp; py[i] = cy + ny * r + dy * sp;
    }
  };

  const draw = () => {
    shape();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, S, S);
    const m = S / 2;
    // plate: paper dish with lab rings, deliberately paper in both themes
    g.fillStyle = "#f6f4ef"; g.beginPath(); g.arc(m, m, P, 0, TAU); g.fill();
    g.strokeStyle = "rgba(23,23,20,.16)"; g.lineWidth = 1; g.beginPath(); g.arc(m, m, P - 0.5, 0, TAU); g.stroke();
    g.strokeStyle = "rgba(23,23,20,.07)"; for (const f of [0.84, 0.62]) { g.beginPath(); g.arc(m, m, P * f, 0, TAU); g.stroke(); }
    g.strokeStyle = "rgba(23,23,20,.22)";
    for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, l = i % 6 === 0 ? 9 : 4; g.beginPath(); g.moveTo(m + Math.cos(a) * (P - 3), m + Math.sin(a) * (P - 3)); g.lineTo(m + Math.cos(a) * (P - 3 - l), m + Math.sin(a) * (P - 3 - l)); g.stroke(); }
    // contact shadow
    const cx = m + c.x, cy = m + c.y;
    const sh = g.createRadialGradient(cx + R * 0.12, cy + R * 0.3, R * 0.4, cx + R * 0.12, cy + R * 0.3, R * 1.6);
    sh.addColorStop(0, "rgba(23,23,20,.32)"); sh.addColorStop(1, "rgba(23,23,20,0)"); g.fillStyle = sh; g.beginPath(); g.arc(cx + R * 0.12, cy + R * 0.3, R * 1.6, 0, TAU); g.fill();
    // fluid body
    g.beginPath();
    let x0 = (px[R_N - 1] + px[0]) / 2, y0 = (py[R_N - 1] + py[0]) / 2; g.moveTo(x0, y0);
    for (let i = 0; i < R_N; i++) { const j = (i + 1) % R_N; g.quadraticCurveTo(px[i], py[i], (px[i] + px[j]) / 2, (py[i] + py[j]) / 2); }
    g.closePath();
    const body = g.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R * 2.1);
    body.addColorStop(0, "#3a3a35"); body.addColorStop(0.35, "#121210"); body.addColorStop(1, "#050505");
    g.fillStyle = body; g.fill();
    g.save(); g.clip();
    // specular highlights: a soft window reflection + a crisp catch, plus a lime glint when joined
    const hl = g.createRadialGradient(cx - R * 0.38, cy - R * 0.46, 0, cx - R * 0.38, cy - R * 0.46, R * 0.62);
    hl.addColorStop(0, "rgba(255,255,250,.55)"); hl.addColorStop(0.35, "rgba(255,255,250,.12)"); hl.addColorStop(1, "rgba(255,255,250,0)");
    g.fillStyle = hl; g.fillRect(cx - R * 1.2, cy - R * 1.2, R * 1.6, R * 1.6);
    g.fillStyle = "rgba(255,255,250,.75)"; g.beginPath(); g.ellipse(cx - R * 0.42, cy - R * 0.5, R * 0.13, R * 0.06, -0.6, 0, TAU); g.fill();
    if (joined) { const lg = g.createRadialGradient(cx + R * 0.4, cy + R * 0.5, 0, cx + R * 0.4, cy + R * 0.5, R * 0.9); lg.addColorStop(0, "rgba(208,255,65,.32)"); lg.addColorStop(1, "rgba(208,255,65,0)"); g.fillStyle = lg; g.fillRect(cx - R * 2, cy - R * 2, R * 4, R * 4); }
    g.restore();
    g.lineWidth = 1.2; const rim = g.createLinearGradient(cx - R * 2, cy - R * 2, cx + R * 2, cy + R * 2);
    rim.addColorStop(0, "rgba(255,255,250,.5)"); rim.addColorStop(0.45, "rgba(255,255,250,.05)"); rim.addColorStop(1, "rgba(255,255,250,0)");
    g.strokeStyle = rim; g.stroke();
    // the magnet itself, drawn as a small ink ring with a lime pole when the pointer is over the dish
    if (mag && !kbMag && finePtr) {
      const mx = m + mag.x, my = m + mag.y;
      if (Math.hypot(mag.x, mag.y) < P + 30) {
        g.fillStyle = "#171714"; g.beginPath(); g.arc(mx, my, 9, 0, TAU); g.fill();
        g.fillStyle = "#d0ff41"; g.beginPath(); g.arc(mx, my, 3.4, 0, TAU); g.fill();
      }
    }
    cta.style.transform = `translate(${(cx).toFixed(1)}px, ${(cy).toFixed(1)}px)`;
    let n = 0; for (let k = 0; k < K; k++) if (A[k] > 0.15) n++;
    readout.textContent = `B ${B.toFixed(2)} · ${n} spike${n === 1 ? "" : "s"}`;
  };

  const energy = () => {
    let e = c.vx * c.vx + c.vy * c.vy; for (let i = 0; i < W_N; i += 4) e += uv[i] * uv[i] * 1e3;
    for (let k = 0; k < K; k++) e += Av[k] * Av[k] * 1e3;
    return e + Math.abs(fieldTarget() - B) * 1e3 + crown * 1e3 + Math.abs(angDiff(phi, phiS)) * 50;
  };

  const tick = (now) => {
    raf = 0; if (!visible) return;
    ticking = true;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; acc += dt;
    let n = 0; while (acc >= STEP && n++ < 8) { physics(STEP); acc -= STEP; }
    if (acc > STEP) acc = 0;
    draw();
    ticking = false;
    if (energy() > 0.02) raf = requestAnimationFrame(tick); else last = 0;
  };
  const kick = () => { if (!raf && visible && !ticking) { if (RM) { settle(); draw(); return; } last = 0; raf = requestAnimationFrame(tick); } };
  // reduced motion: jump straight to equilibrium for the current magnet, no animation
  const settle = () => { for (let i = 0; i < 360; i++) physics(STEP); u.fill(0); uv.fill(0); Av.fill(0); c.vx = c.vy = 0; crown = 0; physics(0); };

  /* ---------- input ---------- */
  const toDish = (e) => { const r = dish.getBoundingClientRect(); const k = S / r.width; return { x: (e.clientX - r.left) * k - S / 2, y: (e.clientY - r.top) * k - S / 2 }; };
  let touchDown = false;
  on(host, "pointermove", (e) => { if (e.pointerType !== "mouse" && !touchDown) return; kbMag = false; mag = toDish(e); kick(); });
  on(host, "pointerleave", (e) => { if (e.pointerType === "mouse") { mag = null; kick(); } });
  on(dish, "pointerdown", (e) => { if (e.pointerType !== "mouse") { touchDown = true; dish.setPointerCapture?.(e.pointerId); } kbMag = false; mag = toDish(e); kick(); });
  const lift = (e) => { if (e.pointerType !== "mouse") { touchDown = false; mag = null; kick(); } };
  on(dish, "pointerup", lift); on(dish, "pointercancel", lift);
  on(dish, "pointermove", (e) => { if (touchDown) { mag = toDish(e); kick(); } });

  const kbPlace = () => { kbMag = true; mag = { x: c.x + Math.cos(kbAng) * R * 2.1, y: c.y + Math.sin(kbAng) * R * 2.1 }; kick(); };
  let ptrAt = 0;
  on(host, "pointerdown", () => { ptrAt = performance.now(); }, true);
  on(cta, "focus", () => { if (performance.now() - ptrAt > 400) kbPlace(); });
  on(cta, "blur", () => { if (kbMag) { kbMag = false; mag = null; kick(); } });
  on(cta, "keydown", (e) => {
    const d = { ArrowRight: 0.35, ArrowDown: 0.35, ArrowLeft: -0.35, ArrowUp: -0.35 }[e.key];
    if (d === undefined) return; e.preventDefault(); kbAng += d; kbPlace();
  });

  const setJoined = (v) => {
    joined = v; host.classList.toggle("is-joined", v); cta.setAttribute("aria-pressed", String(v));
    label.textContent = v ? "You're in" : "Join";
    stateEl.textContent = v ? "you're #0144 · we'll write" : "143 ahead of you";
    live.textContent = v ? "Joined the waitlist. You are number 144." : "Left the waitlist.";
  };
  on(cta, "click", () => {
    setJoined(!joined);
    if (joined) { crown = 1.25; if (!mag) phi = phiS; c.vy -= 120; uv.forEach((_, i) => { uv[i] += Math.sin(i / W_N * TAU * 5) * 0.8; }); }
    kick();
  });

  const ro = new ResizeObserver(() => resize()); ro.observe(dish);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) { if (raf) { cancelAnimationFrame(raf); raf = 0; } } else kick(); });

  resize();
  return () => {
    offs.forEach((f) => f()); ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    host.classList.remove("is-joined"); cta.style.transform = "";
  };
}
