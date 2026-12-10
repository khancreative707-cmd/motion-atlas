import { clamp, reduced } from "../../js/core.js";

// Whisk Loader — an import whose progress bar is how smooth the batter is (top view of a bowl).
// The batter is a 64² concentration field of cocoa in cream, advected semi-Lagrangian through a velocity field built
// from the whisk: a Gaussian drag of the whisk's own velocity plus a Rankine vortex from its spinning wires, on top of
// a bowl-wide swirl Ω that the whisk spins up by torque (r × v) and viscosity slows, all tapered to no-slip at the rim.
// Smoothness is measured, not drawn: 1 − √(var c / var c₀). A controller works the whisk harder when the measured
// smoothness lags the import's real progress, so what you see is honest. Each finished batch is a flour lump floating in
// the batter; the wires crush the nearest one. Grab the whisk to stir yourself; let go and the swirl coasts down.

const G = 80, BATCHES = 24, ROWS = 2400;

export default function mount(root) {
  const host = root.querySelector(".ma-whisk-loader");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const rig = q("[data-wk-rig]"), cv = q("[data-wk-canvas]"), g = cv.getContext("2d");
  const goBtn = q("[data-wk-go]"), pctEl = q("[data-wk-pct]"), bar = q("[data-wk-bar]"), fill = q("[data-wk-fill]");
  const lumpsEl = q("[data-wk-lumps]"), rowsEl = q("[data-wk-rows]"), speedEl = q("[data-wk-speed]"), readout = q("[data-wk-readout]"), live = q("[data-wk-live]");
  const RM = reduced();
  const uid = "wk" + Math.random().toString(36).slice(2, 8);
  live.id = uid + "-live"; cv.setAttribute("aria-describedby", live.id);
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const rng = (() => { let s = 99991; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

  // field in bowl units: x,y ∈ [−1, 1], bowl radius 1
  let c = new Float32Array(G * G), c2 = new Float32Array(G * G);
  const inside = new Uint8Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const x = (i + 0.5) / G * 2 - 1, y = (j + 0.5) / G * 2 - 1; inside[j * G + i] = x * x + y * y < 0.96 ? 1 : 0; }
  const near = new Int32Array(G * G);   // outside cells show their nearest batter cell, so the clipped edge is smooth
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const k = j * G + i; if (inside[k]) { near[k] = k; continue; } const x = (i + 0.5) / G * 2 - 1, y = (j + 0.5) / G * 2 - 1, r = Math.hypot(x, y) || 1; let ii = i, jj = j, f = 0.97 / r; for (let t = 0; t < 6 && !inside[jj * G + ii]; t++, f -= 0.02) { ii = clamp(Math.floor(((x * f + 1) / 2) * G), 0, G - 1); jj = clamp(Math.floor(((y * f + 1) / 2) * G), 0, G - 1); } near[k] = inside[jj * G + ii] ? jj * G + ii : k; }
  const off = document.createElement("canvas"); off.width = G; off.height = G; const og = off.getContext("2d"); const img = og.createImageData(G, G);

  const S = { state: "idle", p: 0, ou: 0, wx: 0.45, wy: 0.2, wvx: 0, wvy: 0, th: 0.4, om: 0, spin: 0, Om: 0, held: false, hx: 0, hy: 0, lift: 1, liftV: 0, homog: 0, var0: 1, lumps: [], crumbs: [], t: 0, done: 0, cancelled: false, keyStir: 0 };
  const pour = () => {
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const x = (i + 0.5) / G * 2 - 1, y = (j + 0.5) / G * 2 - 1;
      // cocoa drizzled on in a spiral ribbon, plus a puddle where the pour started
      const r = Math.hypot(x, y), a = Math.atan2(y, x), ph = (r / 0.13 - a / (2 * Math.PI)) % 1, band = Math.abs(((ph + 1) % 1) - 0.5);
      const rib = r > 0.12 && r < 0.86 ? clamp((0.085 - band) / 0.04, 0, 1) : 0, d1 = Math.hypot(x + 0.3, y + 0.25);
      c[j * G + i] = inside[j * G + i] ? clamp(rib * 0.95 + clamp(1.2 - d1 / 0.14, 0, 1), 0, 1) : 0;
    }
    S.var0 = variance() || 1; S.homog = 0;
    S.lumps = Array.from({ length: BATCHES }, (_, k) => { const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 0.78; return { x: Math.cos(a) * r, y: Math.sin(a) * r, r: 0.035 + rng() * 0.025, k: rng(), crush: 0 }; });
  };
  const variance = () => { let n = 0, s = 0, s2 = 0; for (let k = 0; k < G * G; k++) if (inside[k]) { n++; s += c[k]; s2 += c[k] * c[k]; } const m = s / n; return s2 / n - m * m; };
  pour();

  let W = 400, H = 400, dpr = 1, R = 150, CXp = 200, CYp = 200, light = false;
  const layout = () => {
    const r = rig.getBoundingClientRect(); W = Math.max(200, r.width); H = Math.max(240, r.height);
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    R = Math.min(W, H) * 0.4; CXp = W / 2; CYp = H / 2 + 6;
    light = document.documentElement.dataset.theme === "light"; draw();
  };

  /* ---------- flow ---------- */
  const vel = (x, y) => {   // velocity at bowl coords (units/s)
    const r2 = x * x + y * y, taper = Math.max(0, 1 - r2 * r2 * 1.05);
    let u = -S.Om * y * taper, v = S.Om * x * taper;
    const dx = x - S.wx, dy = y - S.wy, d2 = dx * dx + dy * dy, wsub = S.lift < 0.5 ? 1 - S.lift * 2 : 0;
    if (wsub > 0) {
      const gw = Math.exp(-d2 / 0.02) * wsub; u += S.wvx * gw * 1.3; v += S.wvy * gw * 1.3;
      const rc = 0.09, sp = S.spin * wsub, tang = d2 < rc * rc ? sp * 0.5 * Math.sqrt(d2) / rc : sp * 0.5 * rc / Math.sqrt(d2);   // Rankine vortex
      const dd = Math.sqrt(d2) || 1; u += -dy / dd * tang * 0.7 * taper; v += dx / dd * tang * 0.7 * taper;
    }
    return [u, v];
  };
  const sample = (src, x, y) => {
    const fx = (x + 1) / 2 * G - 0.5, fy = (y + 1) / 2 * G - 0.5, i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j;
    const at = (ii, jj) => { ii = clamp(ii, 0, G - 1); jj = clamp(jj, 0, G - 1); const k = jj * G + ii; return inside[k] ? src[k] : -1; };
    const v00 = at(i, j), v10 = at(i + 1, j), v01 = at(i, j + 1), v11 = at(i + 1, j + 1);
    const fb = Math.max(v00, v10, v01, v11, 0);   // cells outside the bowl mirror the nearest batter
    const f = (v) => (v < 0 ? fb : v);
    return (f(v00) * (1 - a) + f(v10) * a) * (1 - b) + (f(v01) * (1 - a) + f(v11) * a) * b;
  };
  // velocity at cell centres is cached per step; back-traces use the midpoint rule
  const U = new Float32Array(G * G), V = new Float32Array(G * G), c3 = new Float32Array(G * G), c4 = new Float32Array(G * G);
  const adv = (src, dst, dt) => {
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const k = j * G + i; if (!inside[k]) { dst[k] = 0; continue; }
      const x = (i + 0.5) / G * 2 - 1, y = (j + 0.5) / G * 2 - 1;
      dst[k] = sample(src, x - U[k] * dt, y - V[k] * dt);
    }
  };
  const advect = (dt) => {   // BFECC: forward, backward, correct the error, clamp to the local range (keeps ribbons sharp)
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const k = j * G + i; if (!inside[k]) continue; const x = (i + 0.5) / G * 2 - 1, y = (j + 0.5) / G * 2 - 1; const [u, v] = vel(x, y); const [u2, v2] = vel(x - u * dt * 0.5, y - v * dt * 0.5); U[k] = u2; V[k] = v2; }
    adv(c, c2, dt);
    const sharp = clamp(1 - S.homog * 1.3, 0, 1); if (sharp === 0) { const t = c; c = c2; c2 = t; return; }   // late in the job plain (diffusive) advection finishes the blend
    const plain = c4; plain.set(c2); adv(c2, c3, -dt);
    for (let k = 0; k < G * G; k++) c3[k] = inside[k] ? c[k] + 0.5 * (c[k] - c3[k]) : 0;
    adv(c3, c2, dt);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const k = j * G + i; if (!inside[k]) continue;
      const x = (i + 0.5) / G * 2 - 1 - U[k] * dt, y = (j + 0.5) / G * 2 - 1 - V[k] * dt;
      const fi = clamp(Math.floor((x + 1) / 2 * G - 0.5), 0, G - 2), fj = clamp(Math.floor((y + 1) / 2 * G - 0.5), 0, G - 2);
      let lo = 1, hi = 0; for (const kk of [fj * G + fi, fj * G + fi + 1, (fj + 1) * G + fi, (fj + 1) * G + fi + 1]) if (inside[kk]) { lo = Math.min(lo, c[kk]); hi = Math.max(hi, c[kk]); }
      if (hi >= lo) c2[k] = clamp(c2[k], lo, hi);
      c2[k] = plain[k] + (c2[k] - plain[k]) * sharp;
    }
    const t = c; c = c2; c2 = t;
  };
  const diffuse = (k0) => {
    for (let j = 1; j < G - 1; j++) for (let i = 1; i < G - 1; i++) {
      const k = j * G + i; if (!inside[k]) continue;
      let s = 0, n = 0; for (const kk of [k - 1, k + 1, k - G, k + G]) if (inside[kk]) { s += c[kk]; n++; }
      c2[k] = c[k] + k0 * (s / n - c[k]);
    }
    for (let k = 0; k < G * G; k++) if (inside[k] && (k % G) > 0 && (k % G) < G - 1 && k >= G && k < G * (G - 1)) c[k] = c2[k];
  };

  /* ---------- simulation ---------- */
  const say = (m) => { live.textContent = m; };
  let lastLumps = BATCHES, measureT = 0, advAcc = 0;
  const physics = (dt) => {
    S.t += dt;
    if (S.state === "running") {   // the import: throughput wanders, sometimes waits on the server
      S.ou += -S.ou * 1.2 * dt + Math.sqrt(dt) * 0.8 * (rng() * 2 - 1);
      S.p = Math.min(1, S.p + dt * clamp(0.085 * (1 + 0.6 * S.ou), 0.01, 0.16));
    }
    // whisk: hand, keyboard, or the controller's circuit
    const behind = Math.max(0, S.p - S.homog);
    const work = S.state === "running" ? 0.9 + 30 * behind : S.state === "done" ? 0 : 0;
    S.om += (work - S.om) * (1 - Math.exp(-dt * 3));
    let tx, ty;
    if (S.held) { tx = S.hx; ty = S.hy; }
    else { S.th += (S.om + S.keyStir) * dt * 0.55; const rr = 0.46 + 0.16 * Math.sin(S.th * 0.37); tx = Math.cos(S.th) * rr; ty = Math.sin(S.th) * rr * (0.82 + 0.18 * Math.cos(S.th * 2)); }
    const rr = Math.hypot(tx, ty); if (rr > 0.8) { tx *= 0.8 / rr; ty *= 0.8 / rr; }
    const ax = 260 * (tx - S.wx) - 30 * S.wvx, ay = 260 * (ty - S.wy) - 30 * S.wvy;
    S.wvx += ax * dt; S.wvy += ay * dt; S.wx += S.wvx * dt; S.wy += S.wvy * dt;
    S.keyStir *= Math.exp(-dt * 1.5);
    const sp = Math.hypot(S.wvx, S.wvy);
    S.spin += (sp * 9 - S.spin) * (1 - Math.exp(-dt * 4));
    // lift the whisk out when idle/done/cancelled
    const liftT = S.state === "running" || S.held ? 0 : 1;
    S.liftV += (120 * (liftT - S.lift) - 20 * S.liftV) * dt; S.lift = clamp(S.lift + S.liftV * dt, 0, 1.1);
    // bowl swirl: torque from the whisk's tangential velocity, viscous decay
    const tq = S.lift < 0.5 ? (S.wx * S.wvy - S.wy * S.wvx) : 0;
    S.Om += (tq * 3.2 - S.Om * 0.5) * dt;
    advAcc += dt; if (advAcc >= 1 / 30) { advect(advAcc); advAcc = 0; }
    if (S.state === "done") diffuse(Math.min(1, dt * 3)); else diffuse(Math.min(1, dt * (0.06 + 1.4 * S.p * S.p)));
    // lumps ride the flow; the controller's batches crush the nearest one
    for (const l of S.lumps) { const [u, v] = vel(l.x, l.y); l.x += u * dt; l.y += v * dt; const r = Math.hypot(l.x, l.y); if (r > 0.86) { l.x *= 0.86 / r; l.y *= 0.86 / r; } if (l.crush) l.crush += dt * 3.5; }
    const want = Math.round((1 - S.p) * BATCHES), alive = S.lumps.filter((l) => !l.crush);
    if (alive.length > want) {
      let best = alive[0], bd = 9; for (const l of alive) { const d = Math.hypot(l.x - S.wx, l.y - S.wy); if (d < bd) { bd = d; best = l; } }
      best.crush = 0.001;
      for (let k = 0; k < 6; k++) { const a = rng() * 6.28; S.crumbs.push({ x: best.x, y: best.y, vx: Math.cos(a) * 0.25, vy: Math.sin(a) * 0.25, life: 0.6 }); }
    }
    S.lumps = S.lumps.filter((l) => l.crush < 1);
    for (let i = S.crumbs.length - 1; i >= 0; i--) { const cr = S.crumbs[i]; cr.x += cr.vx * dt; cr.y += cr.vy * dt; cr.vx *= 0.92; cr.vy *= 0.92; cr.life -= dt; if (cr.life <= 0) S.crumbs.splice(i, 1); }
    measureT -= dt; if (measureT <= 0) { measureT = 0.15; S.homog = clamp(1 - Math.sqrt(Math.max(0, variance()) / S.var0), 0, 1); }
    if (S.state === "running" && S.p >= 1 && S.homog > 0.97) { S.state = "done"; finish(); }
    if (S.state === "running" && S.p >= 1) diffuse(Math.min(1, dt * 1.5));   // last folds
  };
  const moving = () => S.state === "running" || S.held || Math.abs(S.Om) > 0.01 || Math.abs(S.liftV) > 0.01 || Math.abs(S.wvx) + Math.abs(S.wvy) > 0.01 || S.crumbs.length || S.lumps.some((l) => l.crush) || (S.state === "done" && S.homog < 0.995);

  /* ---------- drawing ---------- */
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const fgc = light ? "23,23,20" : "242,241,234";
    // bowl: shadow, rim, inner wall
    g.fillStyle = light ? "rgba(40,30,10,.14)" : "rgba(0,0,0,.45)"; g.beginPath(); g.ellipse(CXp + 6, CYp + 12, R * 1.17, R * 1.15, 0, 0, Math.PI * 2); g.fill();
    let gr = g.createRadialGradient(CXp - R * 0.4, CYp - R * 0.5, R * 0.2, CXp, CYp, R * 1.18);
    gr.addColorStop(0, light ? "#ffffff" : "#e9e6dc"); gr.addColorStop(0.8, light ? "#ece8dd" : "#bdb8aa"); gr.addColorStop(1, light ? "#d6d0c0" : "#8e897c");
    g.fillStyle = gr; g.beginPath(); g.arc(CXp, CYp, R * 1.15, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(0,0,0,.12)"; g.lineWidth = 1; g.beginPath(); g.arc(CXp, CYp, R * 1.06, 0, Math.PI * 2); g.stroke();
    // batter
    const d = img.data;
    for (let k = 0; k < G * G; k++) {
      const v = clamp(c[near[k]], 0, 1), o = k * 4;
      d[o] = 242 + (112 - 242) * v; d[o + 1] = 228 + (70 - 228) * v; d[o + 2] = 198 + (42 - 198) * v; d[o + 3] = 255;
    }
    og.putImageData(img, 0, 0);
    g.save(); g.beginPath(); g.arc(CXp, CYp, R * 0.98, 0, Math.PI * 2); g.clip();
    g.imageSmoothingEnabled = true; g.drawImage(off, CXp - R, CYp - R, R * 2, R * 2);
    // meniscus shading + gloss
    gr = g.createRadialGradient(CXp, CYp, R * 0.7, CXp, CYp, R); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(60,40,20,.28)"); g.fillStyle = gr; g.fillRect(CXp - R, CYp - R, R * 2, R * 2);
    gr = g.createRadialGradient(CXp - R * 0.35, CYp - R * 0.4, 0, CXp - R * 0.35, CYp - R * 0.4, R * 0.5); gr.addColorStop(0, "rgba(255,255,255,.22)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(CXp - R, CYp - R, R * 2, R * 2);
    // swirl streaks show the bowl's rotation
    if (Math.abs(S.Om) > 0.05) { g.strokeStyle = `rgba(255,255,255,${Math.min(0.18, Math.abs(S.Om) * 0.08)})`; g.lineWidth = 1; for (let k = 0; k < 5; k++) { const rr = R * (0.3 + k * 0.13), a0 = S.t * S.Om * 0.5 + k * 1.3; g.beginPath(); g.arc(CXp, CYp, rr, a0, a0 + 0.5 * Math.sign(S.Om), S.Om < 0); g.stroke(); } }
    // lumps of flour (batches still to fold)
    for (const l of S.lumps) {
      const s = 1 - (l.crush || 0), x = CXp + l.x * R, y = CYp + l.y * R, r = l.r * R * s;
      if (r < 0.3) continue;
      g.fillStyle = "rgba(90,60,30,.22)"; g.beginPath(); g.arc(x + r * 0.25, y + r * 0.3, r, 0, Math.PI * 2); g.fill();
      const lg = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r); lg.addColorStop(0, "#fffdf6"); lg.addColorStop(1, "#e4d8bf");
      g.fillStyle = lg; g.beginPath(); for (let a = 0; a <= 6.3; a += 0.7) { const rr = r * (0.85 + 0.15 * Math.sin(a * 3 + l.k * 9)); a ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + rr, y); } g.closePath(); g.fill();
    }
    g.fillStyle = "rgba(255,252,240,.8)"; for (const cr of S.crumbs) { g.beginPath(); g.arc(CXp + cr.x * R, CYp + cr.y * R, 1.2 + cr.life * 2, 0, Math.PI * 2); g.fill(); }
    g.restore();
    // whisk: balloon head seen from above (foreshortened wire loops spinning) + handle out over the rim
    const lift = clamp(S.lift, 0, 1.1), hx = CXp + S.wx * R, hy = CYp + S.wy * R, hs = R * (0.17 + lift * 0.04);
    const hxL = hx - lift * R * 0.06, hyL = hy - lift * R * 0.12;
    g.fillStyle = `rgba(0,0,0,${0.18 - lift * 0.1})`; g.beginPath(); g.ellipse(hx + 4 + lift * 16, hy + 6 + lift * 16, hs * 1.05, hs * 0.95, 0, 0, Math.PI * 2); g.fill();
    if (lift < 0.5) { g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1.2; g.beginPath(); g.arc(hx, hy, hs * 1.08, S.th, S.th + 2.4); g.stroke(); }
    let ox_ = hxL - CXp + R * 0.35, oy_ = hyL - CYp + R * 0.45; const ol = Math.hypot(ox_, oy_) || 1;   // handle leans out over the rim, away from the centre
    const ang = Math.atan2(-oy_ / ol, -ox_ / ol), hl = Math.min(R * 0.95, Math.max(R * 0.5, Math.min(W - 8 - hxL, H - 8 - hyL, hxL - 8, hyL - 8 + 999) / Math.max(0.3, Math.abs(Math.cos(ang)))));
    const ex = hxL - Math.cos(ang) * hl, ey = hyL - Math.sin(ang) * hl;
    g.lineCap = "round";
    g.strokeStyle = "#2a2a26"; g.lineWidth = hs * 0.42; g.beginPath(); g.moveTo(hxL - Math.cos(ang) * hs * 0.6, hyL - Math.sin(ang) * hs * 0.6); g.lineTo(ex, ey); g.stroke();
    g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = hs * 0.1; g.beginPath(); g.moveTo(hxL - Math.cos(ang) * hs * 0.8, hyL - Math.sin(ang) * hs * 0.8 - hs * 0.08); g.lineTo(ex, ey - hs * 0.08); g.stroke();
    g.fillStyle = "#d0ff41"; g.beginPath(); g.arc(ex, ey, hs * 0.24, 0, Math.PI * 2); g.fill();
    const spinA = S.t * S.spin * 0.6;
    for (let k = 0; k < 8; k++) {
      const a = spinA + (k * Math.PI) / 8, cs = Math.cos(a);
      g.strokeStyle = `rgba(${light ? "70,70,66" : "214,214,206"},${0.55 + 0.35 * Math.abs(cs)})`; g.lineWidth = 1.3;
      g.beginPath(); g.ellipse(hxL, hyL, hs * Math.max(0.06, Math.abs(cs)), hs, a * 0 + ang + Math.PI / 2 + (k * Math.PI) / 8, 0, Math.PI * 2); g.stroke();
    }
    g.fillStyle = "#9a978d"; g.beginPath(); g.arc(hxL - Math.cos(ang) * hs * 0.65, hyL - Math.sin(ang) * hs * 0.65, hs * 0.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = `rgba(${fgc},.6)`; g.font = `500 10px ui-monospace, "Geist Mono", monospace`; g.textAlign = "center";
    readout.textContent = S.state === "idle" ? "bowl idle" : `σ² ${(variance() / S.var0 * 100).toFixed(1)}% · Ω ${S.Om.toFixed(2)}`;
  };

  /* ---------- ui ---------- */
  let lastPct = -1;
  const ui = () => {
    const pct = S.state === "done" ? 100 : Math.max(lastPct, Math.floor(Math.min(S.p, S.homog + 0.02) * 100));
    if (pct !== lastPct) {
      lastPct = pct; pctEl.textContent = pct; fill.style.width = `${pct}%`;
      bar.setAttribute("aria-valuenow", pct); bar.setAttribute("aria-valuetext", `${pct}% imported`);
      if (S.state === "running" && pct > 0 && pct % 25 === 0) say(`${pct}% folded in.`);
    }
    const left = S.lumps.filter((l) => !l.crush).length;
    if (left !== lastLumps) { lastLumps = left; lumpsEl.textContent = left; rowsEl.textContent = ((BATCHES - left) * ROWS / BATCHES).toLocaleString("en-US"); }
    speedEl.textContent = `${(S.spin / 6.28 * (S.lift < 0.5 ? 1 : 0)).toFixed(1)} rev/s`;
  };
  const finish = () => { say("Import finished: 2,400 rows, smooth."); goBtn.textContent = "Import again"; };

  let raf = 0, last = 0, visible = false, dead = false, everSeen = false, rmTimer = 0;
  const frame = (now) => {
    raf = 0; if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const n = dt > 1 / 40 ? 2 : 1; for (let i = 0; i < n; i++) physics(dt / n);
    draw(); ui();
    if (moving()) raf = requestAnimationFrame(frame);
  };
  // reduced motion: no swirling; the batter simply evens out with progress (blend toward the mean) twice a second
  const rmStep = () => {
    rmTimer = 0; if (dead || !visible || document.hidden) return;
    if (S.state === "running") {
      S.p = Math.min(1, S.p + 0.045);
      let n = 0, s = 0; for (let k = 0; k < G * G; k++) if (inside[k]) { n++; s += c[k]; } const m = s / n;
      const target = Math.sqrt(S.var0) * (1 - S.p); const cur = Math.sqrt(Math.max(1e-9, variance())); const f = Math.min(1, target / cur);
      for (let k = 0; k < G * G; k++) if (inside[k]) c[k] = m + (c[k] - m) * f;
      S.homog = clamp(1 - Math.sqrt(Math.max(0, variance()) / S.var0), 0, 1);
      const want = Math.round((1 - S.p) * BATCHES); while (S.lumps.length > want) S.lumps.pop();
      if (S.p >= 1) { S.state = "done"; finish(); }
    }
    S.lift = S.state === "running" ? 0 : 1; S.spin = 0; S.Om = 0;
    draw(); ui();
    if (S.state === "running") rmTimer = setTimeout(rmStep, 500);
  };
  const kick = () => { if (dead || !visible || document.hidden) return; if (RM) { if (!rmTimer) rmStep(); return; } if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; clearTimeout(rmTimer); rmTimer = 0; };

  const start = () => {
    if (S.state === "running") { S.state = "cancelled"; goBtn.textContent = "Resume import"; say(`Paused at ${lastPct}%. The swirl coasts down.`); kick(); return; }
    if (S.state === "done" || S.state === "idle") { pour(); S.p = 0; lastLumps = -1; lastPct = -1; S.Om = 0; }
    S.state = "running"; goBtn.textContent = "Pause"; say(S.p > 0 ? "Resuming." : "Importing 2,400 rows in 24 batches."); kick();
  };
  on(goBtn, "click", start);
  const toBowl = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left - CXp) / R, (e.clientY - r.top - CYp) / R]; };
  let pid = null;
  on(cv, "pointerdown", (e) => { [S.hx, S.hy] = toBowl(e); if (Math.hypot(S.hx, S.hy) > 1.25) return; pid = e.pointerId; S.held = true; cv.classList.add("is-held"); cv.setPointerCapture?.(e.pointerId); e.preventDefault(); kick(); });
  on(cv, "pointermove", (e) => { if (pid === e.pointerId) { [S.hx, S.hy] = toBowl(e); } });
  const up = (e) => { if (pid !== e.pointerId) return; pid = null; S.held = false; cv.classList.remove("is-held"); S.th = Math.atan2(S.wy, S.wx); kick(); };
  on(cv, "pointerup", up); on(cv, "pointercancel", up);
  on(cv, "keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); if (S.state !== "running") { S.state = S.state === "done" ? "done" : S.state; } S.keyStir += e.key === "ArrowRight" ? 3 : -3; if (S.lift > 0.5 && S.state !== "running") { S.held = false; } kick(); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); start(); }
  });

  const ro = new ResizeObserver(layout); ro.observe(rig);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { if (!everSeen) { everSeen = true; start(); } kick(); } else stop(); }); io.observe(rig);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  const mo = new MutationObserver(layout); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  layout(); ui();
  host.whisk = { start, progress: (p) => { if (typeof p === "number") S.p = clamp(p, 0, 1); return S.p; }, smooth: () => S.homog };

  return () => { dead = true; stop(); offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); mo.disconnect(); delete host.whisk; };
}
