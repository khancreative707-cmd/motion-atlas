import { clamp, reduced } from "../../js/core.js";

// Stethoscope Health Check — auscultate a dashboard.
// Hearts: each service fires beats at RR = 60/bpm (racing: shortened complexes; irregular: RR × U(0.6, 1.4) with the odd
// dropped beat). The waveform since the last beat is a PQRST complex built from Gaussians (P, Q, R, S, T at their usual
// offsets). Coupling: the chestpiece hears a tile with strength s = exp(−d² / 2σ²), d = distance to that tile's point of
// maximal impulse, σ = 0.32 × the tile's short side — so you have to search for the loudest spot. Noise floor is an
// Ornstein–Uhlenbeck hiss. The chestpiece is a damped spring chasing the hand; every R-wave it hears knocks it by
// ∝ s. Tubing: 20-node verlet rope from the headset, gravity, damped. The monitor sweeps like a real one (write head,
// erase gap ahead). The loop stops when the stethoscope is hung up and the tube is still.

const SERVICES = [
  { name: "API gateway", metric: "1.2k req/s · p95 84 ms", bpm: 72, rhythm: "steady", pmi: [0.7, 0.62] },
  { name: "Payments", metric: "queue 418 · busy", bpm: 118, rhythm: "racing", pmi: [0.3, 0.66] },
  { name: "Search", metric: "212 req/s · idle-ish", bpm: 52, rhythm: "steady", pmi: [0.62, 0.36] },
  { name: "Auth", metric: "retries 7% · flapping", bpm: 84, rhythm: "irregular", pmi: [0.38, 0.4] },
];
const SWEEP = 4, NR = 20;
const g = (t, m, s) => Math.exp(-((t - m) * (t - m)) / (2 * s * s));
const ecg = (t, k) => { t /= k; return 0.13 * g(t, 0.08, 0.022) - 0.12 * g(t, 0.17, 0.008) + g(t, 0.19, 0.009) - 0.26 * g(t, 0.212, 0.01) + 0.3 * g(t, 0.4, 0.045); };

export default function mount(root) {
  const host = root.querySelector(".ma-heartbeat-stethoscope");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-hs-stage]"), grid = q("[data-hs-grid]"), cv = q("[data-hs-canvas]"), trace = q("[data-hs-trace]"), hang = q("[data-hs-hang]");
  const bpmEl = q("[data-hs-bpm]"), sigEl = q("[data-hs-sig]"), readout = q("[data-hs-readout]"), live = q("[data-hs-live]");
  const ctx = cv.getContext("2d"), tctx = trace.getContext("2d");
  if (!ctx || !tctx) return () => {};
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  // ---------- tiles ----------
  const tiles = SERVICES.map((sv, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "hs-tile"; b.dataset.rhythm = sv.rhythm;
    b.innerHTML = `<span><span class="hs-name"></span><br><span class="hs-metric"></span></span><span class="hs-state"></span>`;
    b.querySelector(".hs-name").textContent = sv.name; b.querySelector(".hs-metric").textContent = sv.metric; b.querySelector(".hs-state").textContent = sv.rhythm;
    b.setAttribute("aria-label", `${sv.name}, ${sv.metric}. Press Enter to listen.`);
    const click = (e) => { if (e.detail === 0 || RM) placeOn(i); }; b.addEventListener("click", click); offs.push(() => b.removeEventListener("click", click));
    grid.appendChild(b);
    return { el: b, sv, last: -10, next: Math.random() * 0.6, k: sv.rhythm === "racing" ? 0.72 : 1, pulse: 0, r: null };
  });

  let SW = 0, SH = 0, OX = 10, OY = 30, dpr = 1, fg = "#f2f1ea";
  let cx = 0, cy = 0, vx = 0, vy = 0, tx = 0, ty = 0, park = [0, 0], anchor = [0, 0], dragging = false, parked = true;
  const rx = new Float32Array(NR), ry = new Float32Array(NR), rpx = new Float32Array(NR), rpy = new Float32Array(NR);
  let segL = 10, clock = 0, noise = 0, listened = -1, strength = 0, lastSaid = "", sayT = 0;
  let tw = 0, th = 0, head = 0, prevY = null;
  let raf = 0, last = 0, visible = true, dead = false;

  const measure = () => {
    const sr = stage.getBoundingClientRect();
    SW = sr.width; SH = sr.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round((SW + 20) * dpr); cv.height = Math.round((SH + 40) * dpr);
    const narrow = SW < 520;
    park = narrow ? [SW - 36, SH - 30] : [SW - 30, 70];
    anchor = narrow ? [SW - 8, SH + 8] : [SW - 30, 2];
    tiles.forEach((t) => { const r = t.el.getBoundingClientRect(); t.r = { x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height }; });
    segL = (Math.hypot(anchor[0], anchor[1] - SH) * 1.04) / (NR - 1);
    const tr = trace.getBoundingClientRect(); tw = Math.max(1, tr.width); th = Math.max(1, tr.height);
    trace.width = Math.round(tw * dpr); trace.height = Math.round(th * dpr);
    fg = getComputedStyle(stage).color || fg;
  };
  const resetRope = () => { for (let i = 0; i < NR; i++) { const t = i / (NR - 1); rx[i] = rpx[i] = anchor[0] + (cx - anchor[0]) * t; ry[i] = rpy[i] = anchor[1] + (cy - anchor[1]) * t + Math.sin(t * Math.PI) * 40; } };

  // ---------- physics ----------
  const rope = (dt) => {
    const gg = 320 * dt * dt; let e = 0;
    for (let i = 1; i < NR - 1; i++) { const dx = (rx[i] - rpx[i]) * 0.96, dy = (ry[i] - rpy[i]) * 0.96; rpx[i] = rx[i]; rpy[i] = ry[i]; rx[i] += dx; ry[i] += dy + gg; e += Math.abs(dx) + Math.abs(dy); }
    rx[0] = anchor[0]; ry[0] = anchor[1]; rx[NR - 1] = cx; ry[NR - 1] = cy;
    for (let it = 0; it < 12; it++) for (let i = 0; i < NR - 1; i++) {
      const dx = rx[i + 1] - rx[i], dy = ry[i + 1] - ry[i], d = Math.hypot(dx, dy) || 1e-6; if (d <= segL) continue; // rope: tension only
      const f = (d - segL) / d, a = i === 0 ? 0 : 0.5, b = i + 1 === NR - 1 ? 0 : 0.5, s = a + b || 1;
      rx[i] += dx * f * a / s; ry[i] += dy * f * a / s; rx[i + 1] -= dx * f * b / s; ry[i + 1] -= dy * f * b / s;
    }
    // bending stiffness: a rubber tube resists kinks, so it bows in a smooth arc instead of hanging in a V
    for (let it = 0; it < 3; it++) for (let i = 1; i < NR - 1; i++) { rx[i] += ((rx[i - 1] + rx[i + 1]) / 2 - rx[i]) * 0.18; ry[i] += ((ry[i - 1] + ry[i + 1]) / 2 - ry[i]) * 0.18; }
    return e;
  };
  const hearts = (dt) => {
    let fired = -1;
    tiles.forEach((t, i) => {
      t.pulse *= Math.exp(-dt * 9);
      if (clock >= t.next) {
        t.last = clock;
        let rr = 60 / t.sv.bpm; if (t.sv.rhythm === "irregular") { rr *= 0.6 + Math.random() * 0.8; if (Math.random() < 0.12) rr *= 1.9; }
        t.next = clock + rr;
      }
      // R peak instant
      const since = clock - t.last;
      if (since >= 0.19 * t.k && since - dt < 0.19 * t.k) { t.pulse = 1; if (i === listened) fired = i; }
    });
    return fired;
  };
  const hear = () => {
    let best = -1, s = 0;
    tiles.forEach((t, i) => {
      const r = t.r; if (!r) return;
      if (cx < r.x - 6 || cx > r.x + r.w + 6 || cy < r.y - 6 || cy > r.y + r.h + 6) return;
      const pxm = r.x + r.w * t.sv.pmi[0], pym = r.y + r.h * t.sv.pmi[1], sig = 0.32 * Math.min(r.w, r.h);
      const v = Math.exp(-((cx - pxm) ** 2 + (cy - pym) ** 2) / (2 * sig * sig)); if (v > s) { s = v; best = i; }
    });
    return [best, s];
  };

  const step = (dt) => {
    clock += dt;
    if (!dragging) { tx = parked ? park[0] : tx; ty = parked ? park[1] : ty; }
    const ax = (tx - cx) * (dragging ? 900 : 260) - vx * (dragging ? 55 : 24), ay = (ty - cy) * (dragging ? 900 : 260) - vy * (dragging ? 55 : 24);
    vx += ax * dt; vy += ay * dt; cx += vx * dt; cy += vy * dt;
    const fired = hearts(dt);
    [listened, strength] = parked && Math.hypot(cx - park[0], cy - park[1]) < 20 ? [-1, 0] : hear();
    if (fired >= 0 && strength > 0.15) { vy += 140 * strength; vx += (Math.random() - 0.5) * 60 * strength; }
    tiles.forEach((t, i) => { const p = i === listened ? t.pulse * strength : 0; t.el.style.transform = p > 0.01 ? `scale(${(1 + 0.006 * p).toFixed(4)})` : ""; t.el.classList.toggle("is-on", i === listened && strength > 0.08); });
    noise += -noise * dt * 30 + (Math.random() - 0.5) * Math.sqrt(dt) * 1.6;
    const e = rope(dt);
    return e + Math.abs(vx) + Math.abs(vy);
  };
  const sample = () => {
    if (listened < 0) return noise * 0.25;
    const t = tiles[listened]; return strength * ecg(clock - t.last, t.k) + noise * (0.35 + 0.2 * (1 - strength));
  };

  // ---------- draw ----------
  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, OX * dpr, OY * dpr); ctx.clearRect(-OX, -OY, SW + 20, SH + 40);
    // hook
    ctx.strokeStyle = fg; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(park[0], park[1] - 2, 21, 0, 6.2832); ctx.setLineDash([3, 4]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    // headset: the binaural Y the tube hangs from
    if (SW >= 520) { ctx.strokeStyle = fg; ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(anchor[0] - 11, anchor[1] - 22); ctx.quadraticCurveTo(anchor[0] - 10, anchor[1] - 2, anchor[0], anchor[1]); ctx.quadraticCurveTo(anchor[0] + 10, anchor[1] - 2, anchor[0] + 11, anchor[1] - 22); ctx.stroke(); ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(anchor[0] - 11, anchor[1] - 24, 3, 0, 6.2832); ctx.arc(anchor[0] + 11, anchor[1] - 24, 3, 0, 6.2832); ctx.fill(); }
    // tube
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = fg; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(rx[0], ry[0]); for (let i = 1; i < NR - 1; i++) ctx.quadraticCurveTo(rx[i], ry[i], (rx[i] + rx[i + 1]) / 2, (ry[i] + ry[i + 1]) / 2); ctx.lineTo(rx[NR - 1], ry[NR - 1]); ctx.stroke();
    // chestpiece: stem, bell ring, lime diaphragm
    const a = Math.atan2(cy - ry[NR - 3], cx - rx[NR - 3]);
    ctx.save(); ctx.translate(cx, cy);
    ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 12; ctx.shadowOffsetY = 6;
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(0, 0, 19, 0, 6.2832); ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.arc(0, 0, 14.5, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = "#171714"; ctx.lineWidth = 1; ctx.globalAlpha = 0.35;
    for (let r = 4; r < 14; r += 4) { ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.rotate(a + Math.PI); ctx.fillStyle = fg; ctx.fillRect(16, -3, 9, 6);
    ctx.restore();
    if (strength > 0.05) { ctx.strokeStyle = "#d0ff41"; ctx.globalAlpha = strength * 0.6; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 24 + (tiles[listened]?.pulse || 0) * 10 * strength, 0, 6.2832); ctx.stroke(); ctx.globalAlpha = 1; }
  };
  const traceStep = (dt) => {
    const x0 = head, x1 = head + (tw / SWEEP) * dt;
    const y = th / 2 - sample() * th * 0.42;
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tctx.clearRect(x0, 0, 14, th); if (x1 > tw) tctx.clearRect(0, 0, 14, th);
    tctx.strokeStyle = "#d0ff41"; tctx.lineWidth = 1.6; tctx.lineJoin = "round";
    if (prevY !== null && x1 <= tw) { tctx.beginPath(); tctx.moveTo(x0, prevY); tctx.lineTo(x1, y); tctx.stroke(); }
    head = x1 > tw ? 0 : x1; prevY = y;
  };
  const staticTrace = () => {
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0); tctx.clearRect(0, 0, tw, th);
    tctx.strokeStyle = "#d0ff41"; tctx.lineWidth = 1.6; tctx.beginPath();
    const t = tiles[listened];
    for (let x = 0; x <= tw; x += 1) { const time = (x / tw) * SWEEP; let v = 0; if (t) { const rr = 60 / t.sv.bpm; v = strength * ecg(time % rr, t.k); } const y = th / 2 - v * th * 0.42; x ? tctx.lineTo(x, y) : tctx.moveTo(x, y); }
    tctx.stroke();
  };
  const vitals = () => {
    const t = tiles[listened];
    bpmEl.textContent = t && strength > 0.12 ? String(t.sv.bpm) : "—";
    sigEl.textContent = `signal ${Math.round(strength * 100)}%`;
    readout.textContent = t ? `listening · ${t.sv.name.toLowerCase()}` : parked ? "hung up" : "listening · nothing";
    const say = t && strength > 0.55 ? `${t.sv.name}: ${t.sv.bpm} beats, ${t.sv.rhythm}. Strong signal.` : t && strength > 0.12 ? `${t.sv.name}: faint. Move closer to its pulse.` : "";
    if (say && say !== lastSaid && clock - sayT > 0.8) { live.textContent = say; lastSaid = say; sayT = clock; }
  };

  // ---------- loop ----------
  const tick = (now) => {
    raf = 0;
    if (!visible || dead) return;
    const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now;
    const e = step(dt); draw(); traceStep(dt); vitals();
    if (!(parked && !dragging && e < 0.5 && Math.hypot(cx - park[0], cy - park[1]) < 1)) raf = requestAnimationFrame(tick);
    else { tctx.setTransform(dpr, 0, 0, dpr, 0, 0); tctx.clearRect(0, 0, tw, th); tctx.strokeStyle = "rgba(208,255,65,.5)"; tctx.lineWidth = 1; tctx.beginPath(); tctx.moveTo(0, th / 2); tctx.lineTo(tw, th / 2); tctx.stroke(); prevY = null; }
  };
  function kick() { if (!raf && visible && !RM && !dead && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } }

  const settleStatic = () => { cx = tx; cy = ty; vx = vy = 0; resetRope(); for (let i = 0; i < 200; i++) rope(1 / 60); [listened, strength] = parked ? [-1, 0] : hear(); tiles.forEach((t, i) => t.el.classList.toggle("is-on", i === listened && strength > 0.08)); draw(); staticTrace(); vitals(); };
  function placeOn(i) {
    const r = tiles[i].r; if (!r) return;
    parked = false; tx = r.x + r.w * tiles[i].sv.pmi[0]; ty = r.y + r.h * tiles[i].sv.pmi[1];
    if (RM) settleStatic(); else kick();
  }
  const hangUp = () => { parked = true; tx = park[0]; ty = park[1]; live.textContent = "Stethoscope hung up."; lastSaid = ""; if (RM) settleStatic(); else kick(); };

  // ---------- input ----------
  const local = (e) => { const r = stage.getBoundingClientRect(); return [clamp(e.clientX - r.left, 0, SW), clamp(e.clientY - r.top, 0, SH + 20)]; };
  on(stage, "pointerdown", (e) => {
    const [x, y] = local(e);
    if (RM) { const i = tiles.findIndex((t) => t.r && x >= t.r.x && x <= t.r.x + t.r.w && y >= t.r.y && y <= t.r.y + t.r.h); if (i >= 0) { parked = false; tx = x; ty = y; settleStatic(); } return; }
    dragging = true; parked = false; tx = x; ty = y; stage.setPointerCapture?.(e.pointerId); kick();
  });
  on(stage, "pointermove", (e) => { if (!dragging) return; [tx, ty] = local(e); kick(); });
  const up = () => { if (!dragging) return; dragging = false; if (Math.hypot(cx - park[0], cy - park[1]) < 34) hangUp(); kick(); };
  on(stage, "pointerup", up); on(stage, "pointercancel", up);
  on(hang, "click", hangUp);
  on(host, "keydown", (e) => {
    if (e.key === "Escape") { hangUp(); return; }
    const i = tiles.findIndex((t) => t.el === document.activeElement); if (i < 0) return;
    const d = { ArrowRight: 1, ArrowDown: 2, ArrowLeft: -1, ArrowUp: -2 }[e.key]; if (d === undefined) return;
    e.preventDefault(); tiles[(i + d + tiles.length * 2) % tiles.length].el.focus();
  });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(); });
  let roT = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(roT); roT = requestAnimationFrame(() => { const wasParked = parked; measure(); if (wasParked) { tx = park[0]; ty = park[1]; cx = tx; cy = ty; resetRope(); } head = 0; prevY = null; if (RM) settleStatic(); else { draw(); kick(); } }); });
  ro.observe(stage); ro.observe(trace);

  measure();
  // start resting on the API gateway, a little off its pulse, so the first thing you see is a faint beat
  const r0 = tiles[0].r; parked = false; tx = r0.x + r0.w * 0.55; ty = r0.y + r0.h * 0.5; cx = tx; cy = ty; resetRope();
  if (RM) settleStatic(); else { for (let i = 0; i < 90; i++) rope(1 / 60); draw(); kick(); }
  return () => { dead = true; offs.forEach((f) => f()); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(roT); raf = 0; };
}
