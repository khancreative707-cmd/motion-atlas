import { clamp, reduced } from "../../js/core.js";

// Spinning Top Loader — a heavy symmetric top integrated as vectors.
// Axis a (unit), angular momentum about the tip L. With L⊥ = L − (L·a)a = I₁·a×ȧ we get ȧ = (L⊥ × a)/I₁ and
// ω₃ = (L·a)/I₃. Torques: gravity MGL·(up × a) (that's what makes it precess), a tip-friction "rising" torque toward
// upright that only works above the critical speed, light transverse damping, and along the axis either the job's drive
// (spin tracks throughput) or bearing friction once it's done. Below ω_c = 2√(MGL·I₁)/I₃ the sleeping state is unstable
// and the same equations wobble it out; when the rim touches the table it rolls on its rim and stops.

const I1 = 1.4, I3 = 1, MGL = 9, SUB = 1 / 2400, EL = 0.42;   // nutation runs ~40 rad/s: explicit L needs fine steps
const PROFILE = [[0, 0.02], [0.14, 0.1], [0.5, 0.5], [0.85, 0.88], [0.97, 1], [1.08, 1], [1.16, 0.86], [1.22, 0.5], [1.26, 0.18], [1.9, 0.13], [1.98, 0.1]];
const RIM_S = 1.02, RIM_R = 1, LIE = Math.atan2(RIM_S, RIM_R);   // tip + rim on the table
const UP = [0, 1, 0];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const fromAngles = (th, az) => [Math.sin(th) * Math.cos(az), Math.cos(th), Math.sin(th) * Math.sin(az)];
const radAt = (s) => { for (let i = 1; i < PROFILE.length; i++) if (s <= PROFILE[i][0]) { const [s0, r0] = PROFILE[i - 1], [s1, r1] = PROFILE[i]; return r0 + ((s - s0) / (s1 - s0)) * (r1 - r0); } return 0.1; };

export default function mount(root) {
  const host = root.querySelector(".ma-spinning-top-loader");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const cv = q("[data-st-canvas]"), btn = q("[data-st-start]"), bar = q("[data-st-bar]"), fill = q("[data-st-fill]"), pctEl = q("[data-st-pct]"), stateEl = q("[data-st-state]");
  const spinEl = q("[data-st-spin]"), tiltEl = q("[data-st-tilt]"), precEl = q("[data-st-prec]"), metaEl = q("[data-st-meta]"), live = q("[data-st-live]");
  const g = cv.getContext("2d");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };

  /* ---------- state ---------- */
  let mode = "lying";            // lying | lift | spin | coast | rim | rested
  let a = fromAngles(LIE, 0.5), L = [0, 0, 0], psi = 0, tip = [0, 0, 0], az = 0.5, azV = 0, lift = null;
  let progress = 0, rate = 1, working = false, finished = false, target = 0, prevAz = 0, precRate = 0;
  let raf = 0, last = 0, acc = 0, visible = true, mile = 0;

  /* ---------- canvas ---------- */
  let cw = 0, ch = 0, dpr = 1, sc = 70, cx = 0, cy = 0, fg = "#f2f1ea";
  const resize = () => {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cw = r.width; ch = r.height;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    sc = Math.min(cw / 4.6, ch / 4.4); cx = cw / 2; cy = ch * 0.74; fg = getComputedStyle(host).color || fg;
    draw();
  };
  const ro = new ResizeObserver(resize); ro.observe(cv);
  const P = (v) => ({ x: cx + v[0] * sc, y: cy - (v[1] * Math.cos(EL) - v[2] * Math.sin(EL)) * sc });
  const VIEW = [0, Math.sin(EL), Math.cos(EL)];

  const draw = () => {
    if (!cw) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    // table ring + tip trail
    g.strokeStyle = fg; g.globalAlpha = 0.12; g.lineWidth = 1;
    g.beginPath(); for (let k = 0; k <= 48; k++) { const t = (k / 48) * Math.PI * 2, p = P([Math.cos(t) * 1.9, 0, Math.sin(t) * 1.9]); k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } g.stroke();
    g.globalAlpha = 0.06; g.beginPath(); for (let k = 0; k <= 48; k++) { const t = (k / 48) * Math.PI * 2, p = P([Math.cos(t) * 1.2, 0, Math.sin(t) * 1.2]); k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } g.stroke();
    g.globalAlpha = 1;
    // shadow under the body
    const com = add(tip, a, 0.85), sh = P([com[0], 0, com[2]]), tp = P(tip);
    const spread = 0.75 + Math.hypot(a[0], a[2]) * 0.6;
    g.fillStyle = "rgba(0,0,0,.32)"; g.beginPath(); g.ellipse((sh.x + tp.x) / 2, (sh.y + tp.y) / 2 + 2, sc * spread, sc * spread * Math.sin(EL) * 0.9, 0, 0, 7); g.fill();
    // lathe sections
    const u0 = norm(Math.abs(a[1]) < 0.95 ? cross(a, UP) : cross(a, [1, 0, 0])), v0 = cross(a, u0);
    const sections = [];
    for (let s = 0.02; s <= 1.98; s += 0.045) sections.push(s);
    const towardCam = dot(a, VIEW) > 0;
    if (!towardCam) sections.reverse();
    const w3 = Math.abs(dot(L, a) / I3);
    for (const s of sections) {
      const r = radAt(s), c = add(tip, a, s), pc = P(c);
      g.beginPath();
      for (let k = 0; k <= 22; k++) { const t = (k / 22) * Math.PI * 2, p = P(add(c, add(u0.map((x) => x * Math.cos(t) * r), v0, Math.sin(t) * r))); k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); }
      const shade = 0.55 + 0.45 * clamp((s - 0.1) / 1.0, 0, 1);
      if (s > 0.93 && s < 1.12) g.fillStyle = `rgb(${Math.round(208 * shade)},${Math.round(255 * shade)},${Math.round(65 * shade)})`;
      else if (s >= 1.12) g.fillStyle = s > 1.24 ? "#2a2a25" : "#22221e";
      else { const l = Math.round(150 + 85 * shade); g.fillStyle = `rgb(${l},${l - 3},${l - 12})`; }
      g.fill();
      if (s > 0.93 && s < 0.98) { g.strokeStyle = "rgba(23,23,20,.35)"; g.lineWidth = 1; g.stroke(); }
    }
    // spin marks on the cone and the crown, or a smear when they're too fast to see
    const marks = (s, rr, col, wdt) => {
      const c = add(tip, a, s);
      if (w3 > 24) { g.strokeStyle = col; g.globalAlpha = 0.25; g.lineWidth = wdt; g.beginPath(); for (let k = 0; k <= 30; k++) { const t = (k / 30) * Math.PI * 2, p = P(add(c, add(u0.map((x) => x * Math.cos(t) * rr), v0, Math.sin(t) * rr))); k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } g.stroke(); g.globalAlpha = 1; return; }
      for (let k = 0; k < 3; k++) {
        const t = psi + (k * Math.PI * 2) / 3, dir = add(u0.map((x) => x * Math.cos(t)), v0, Math.sin(t));
        if (dot(dir, VIEW) < -0.1) continue;
        const p0 = P(add(c, dir, rr * 0.92)), p1 = P(add(add(c, dir, rr * 0.6), a, -0.25));
        g.strokeStyle = col; g.lineWidth = wdt; g.lineCap = "round"; g.globalAlpha = w3 > 12 ? 0.55 : 0.9;
        g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y); g.stroke(); g.globalAlpha = 1;
      }
    };
    if (towardCam) marks(0.9, 0.86, "#171714", 2.2);
    // crown: progress ring in lime on ink
    const cc = add(tip, a, 1.235), rr = 0.36;
    g.strokeStyle = "rgba(246,244,239,.16)"; g.lineWidth = 3; g.beginPath();
    for (let k = 0; k <= 40; k++) { const t = (k / 40) * Math.PI * 2, p = P(add(cc, add(u0.map((x) => x * Math.cos(t) * rr), v0, Math.sin(t) * rr))); k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } g.stroke();
    if (progress > 0.003) {
      g.strokeStyle = "#d0ff41"; g.lineWidth = 3.2; g.lineCap = "round"; g.beginPath();
      const n = Math.max(2, Math.round(40 * progress));
      for (let k = 0; k <= n; k++) { const t = -psi * (working ? 0 : 0) + (k / 40) * Math.PI * 2, p = P(add(cc, add(u0.map((x) => x * Math.cos(t) * rr), v0, Math.sin(t) * rr))); k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); }
      g.stroke();
    }
    // handle highlight
    const hp = P(add(tip, a, 1.98)); g.fillStyle = "rgba(246,244,239,.5)"; g.beginPath(); g.arc(hp.x - 1, hp.y - 1, 1.6, 0, 7); g.fill();
    if (mode === "rested" || mode === "lying") {
      g.fillStyle = fg; g.globalAlpha = 0.55; g.font = "500 10px ui-monospace, Menlo, monospace"; g.textAlign = "center";
      g.fillText(finished ? "DONE · AT REST" : "READY", cx, ch - 16); g.globalAlpha = 1;
    }
  };

  /* ---------- readouts ---------- */
  let lastRead = 0;
  const readouts = (force) => {
    const now = performance.now(); if (!force && now - lastRead < 120) return; lastRead = now;
    const w3 = Math.abs(dot(L, a) / I3), th = Math.acos(clamp(a[1], -1, 1));
    spinEl.textContent = `${Math.round((w3 * 60) / (2 * Math.PI))} rpm`;
    tiltEl.textContent = `${Math.round((th * 180) / Math.PI)}°`;
    precEl.textContent = `${Math.round(Math.abs(precRate) * 60 / (2 * Math.PI))} rpm`;
  };
  const setProgress = (p) => {
    progress = p; const pc = Math.floor(p * 100);
    fill.style.width = `${p * 100}%`; pctEl.textContent = `${pc}%`; bar.setAttribute("aria-valuenow", String(pc));
    const m = Math.floor(pc / 25); if (m > mile && m < 4) { mile = m; say(`Export ${m * 25}%`); }
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    if (mode === "lift") {
      lift.t += h / 0.7; const t = Math.min(1, lift.t), e = t * t * (3 - 2 * t);
      a = norm(fromAngles(LIE + (0.09 - LIE) * e, lift.az + e * 1.3));
      const w = 44 * Math.min(1, lift.t * 1.4); L = a.map((x) => x * I3 * w); psi += w * h;
      if (t >= 1) { mode = "spin"; metaEl.textContent = "asleep · working"; L = add(a.map((x) => x * I3 * w), cross(a, [0, 0, 1]), 0.05); }
      return;
    }
    if (mode === "spin" || mode === "coast") {
      const w3 = dot(L, a) / I3;
      let tau = cross(UP, a).map((x) => x * MGL);                        // gravity
      const upPerp = add(UP, a, -a[1]), th = Math.acos(clamp(a[1], -1, 1));
      const rise = Math.max(0, w3 - 9) * (mode === "spin" ? 0.6 : 0.12) * clamp((th - 0.06) * 10, -0.3, 1);
      tau = add(tau, upPerp, rise);                                     // tip friction raises a fast top
      // nutation damping only: bleed the part of the transverse momentum that differs from steady precession
      const Lp = add(L, a, -dot(L, a)), steady = upPerp.map((x) => (x * I1 * MGL) / (I3 * Math.max(4, w3)));
      tau = add(tau, add(Lp, steady, -1), -(mode === "spin" ? 0.3 : 0.04) * clamp(w3 / 20, 0, 1));
      const axial = mode === "spin" ? I3 * 3.2 * (target - w3) : -(0.75 * w3 + 1.5) * I3;
      tau = add(tau, a, axial);
      L = add(L, tau, h);
      // rotate a about ω⊥ = L⊥/I₁ by |ω⊥|·h (Rodrigues) — norm-preserving, so nutation doesn't pump energy
      const wp = add(L, a, -dot(L, a)).map((x) => x / I1), wl = Math.hypot(wp[0], wp[1], wp[2]);
      const ad = cross(wp, a);
      if (wl > 1e-9) { const k = wp.map((x) => x / wl), ang = wl * h, c = Math.cos(ang), sn = Math.sin(ang); a = norm(add(add(a.map((x) => x * c), cross(k, a), sn), k, dot(k, a) * (1 - c))); }
      psi += (dot(L, a) / I3) * h;
      // the tip wanders a little, rolling on its point
      const hz = [a[0], 0, a[2]];
      tip = add(tip, cross(UP, hz), 0.012 * w3 * h); tip = add(tip, tip, -0.6 * h);
      if (Math.acos(clamp(a[1], -1, 1)) >= LIE) {
        mode = "rim"; az = Math.atan2(a[2], a[0]);
        const hzv = [ad[0], 0, ad[2]], tang = [-Math.sin(az), 0, Math.cos(az)];
        azV = clamp(dot(hzv, tang) / Math.sin(LIE), -9, 9) || 1.2; metaEl.textContent = "on its rim";
      }
      return;
    }
    if (mode === "rim") {
      azV -= (Math.sign(azV) * 0.9 + azV * 0.9) * h;
      if (Math.abs(azV) < 0.04) { azV = 0; if (working) { lift = { t: 0, az }; mode = "lift"; metaEl.textContent = "picked back up"; } else rested(); return; }
      az += azV * h; a = fromAngles(LIE, az); psi -= azV * 1.2 * h; L = [0, 0, 0];
      tip = add(tip, tip, -1.5 * h);
    }
  };
  const rested = () => {
    mode = "rested"; precRate = 0; metaEl.textContent = "done · at rest"; stateEl.textContent = "done";
    btn.disabled = false; btn.textContent = "Spin again";
    say("Export finished. launch-film.mp4, 24 MB, is ready.");
    host.dispatchEvent(new CustomEvent("st:done", { bubbles: true }));
  };
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.034, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= SUB) { step(SUB); acc -= SUB; }
    const azn = Math.atan2(a[2], a[0]); let d = azn - prevAz; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; prevAz = azn;
    precRate = precRate * 0.9 + (d / dt) * 0.1 * (Math.hypot(a[0], a[2]) > 0.02 ? 1 : 0);
    draw(); readouts();
    if (mode === "rested" || mode === "lying") { readouts(true); draw(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => { if (raf || !visible || document.hidden || RM) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(tick); };

  /* ---------- the job ---------- */
  const dur = () => parseInt(host.dataset.duration, 10) || 6500;
  let stallT = 0, tAcc = 0;
  const jobTick = () => {
    if (!working) return;
    tAcc += 0.1;
    if (stallT <= 0 && Math.random() < 0.03 && progress > 0.2 && progress < 0.8) stallT = 0.9 + Math.random() * 0.8;
    rate = stallT > 0 ? 0.08 : 0.75 + 0.5 * Math.sin(tAcc * 1.7) * 0.5 + Math.random() * 0.3;
    stallT -= 0.1;
    target = 36 + 24 * clamp(rate, 0, 1.2);
    stateEl.textContent = stallT > 0 ? "waiting on disk" : rate > 1 ? "encoding · fast" : "encoding";
    setProgress(Math.min(1, progress + (rate * 100) / dur()));
    if (progress >= 1) { done(); return; }
    later(jobTick, 100);
  };
  const start = () => {
    if (working || mode === "lift" || mode === "spin" || mode === "coast" || mode === "rim") return;
    finished = false; working = true; mile = 0; setProgress(0); tAcc = 0; stallT = 0;
    btn.disabled = true; btn.textContent = "Exporting…"; stateEl.textContent = "encoding";
    say("Export started.");
    if (RM) { a = [0, 1, 0]; L = [0, 0, 0]; mode = "spin"; metaEl.textContent = "working"; draw(); }
    else { lift = { t: 0, az: Math.atan2(a[2], a[0]) }; mode = "lift"; target = 44; metaEl.textContent = "spinning up"; kick(); }
    later(jobTick, 100);
  };
  const done = () => {
    working = false; finished = true; setProgress(1); stateEl.textContent = "finishing";
    if (RM) { a = fromAngles(LIE, 0.5); mode = "lying"; rested(); mode = "rested"; draw(); return; }
    if (mode === "spin") { mode = "coast"; metaEl.textContent = "coasting"; }
    kick();
  };
  on(btn, "click", start);
  host.__st = {
    start, done,
    progress: (p, r) => { if (!working) start(); working = false; if (r != null) target = 36 + 24 * clamp(r, 0, 1.2); setProgress(clamp(p, 0, 1)); if (p >= 1) done(); },
    state: () => ({ mode, tilt: Math.acos(clamp(a[1], -1, 1)), w3: dot(L, a) / I3, progress }),
  };

  /* ---------- flick ---------- */
  let flick = null;
  on(cv, "pointerdown", (e) => { if (e.button > 0) return; flick = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { cv.setPointerCapture(e.pointerId); } catch {} });
  on(cv, "pointermove", (e) => {
    if (!flick || e.pointerId !== flick.id) return;
    const dx = e.clientX - flick.x, dy = e.clientY - flick.y; flick.x = e.clientX; flick.y = e.clientY;
    if (mode === "spin" || mode === "coast") { L = add(L, cross(UP, [dx, 0, dy]), 0.03); kick(); }
    else if (mode === "rim" || mode === "rested") { if (mode === "rested") { mode = "rim"; } azV += dx * 0.02; kick(); }
  });
  const up = () => { flick = null; };
  on(cv, "pointerup", up); on(cv, "pointercancel", up);

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { resize(); if (mode !== "rested" && mode !== "lying") kick(); } });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && mode !== "rested" && mode !== "lying") kick(); });
  resize(); readouts(true);

  return () => {
    working = false;
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    btn.disabled = false; btn.textContent = "Start export"; fill.style.width = "";
    delete host.__st;
  };
}
