import { clamp, reduced } from "../../js/core.js";

// Marble Run Steps — an onboarding checklist as a marble run.
// The marble is a circle under gravity colliding with capsule rails (ramps, walls, cup) and with the gates, which are
// hinged flaps on damped springs (θ'' = k(θ* − θ) − cθ'); contact resolves against the gate's surface velocity so a
// swinging gate shoves the marble. While touching a surface, gravity's component along it is scaled by 5/7 — a solid
// sphere rolling without slipping — and the marble's spin follows ω = v_t / r for the swirl. Between ramps it falls free.

const W = 320, H = 430, R = 10, GR = 2600, SUB = 1 / 480, E = 0.32, ROLL = 5 / 7;
const STEPS = [
  { t: "Create the workspace", m: "1 min" },
  { t: "Invite a teammate", m: "copy a link" },
  { t: "Connect GitHub", m: "oauth" },
  { t: "Pick a theme", m: "paper or ink" },
  { t: "Ship your first page", m: "the fun one" },
];
const N = STEPS.length;

export default function mount(root) {
  const host = root.querySelector(".ma-marble-run-steps");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const cv = q("[data-mr-canvas]"), stepsEl = q("[data-mr-steps]"), meter = q("[data-mr-meter]"), fill = q("[data-mr-fill]"), live = q("[data-mr-live]"), metaEl = q("[data-mr-meta]"), resetBtn = q("[data-mr-reset]");
  const g = cv.getContext("2d");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const uid = "mr" + Math.random().toString(36).slice(2, 8);

  /* ---------- board ---------- */
  const segs = [];
  const seg = (ax, ay, bx, by, r = 2.2) => segs.push({ ax, ay, bx, by, r });
  const ramps = [], gates = [];
  for (let i = 0; i < N; i++) {
    const y = 50 + i * 68, dir = i % 2 === 0 ? 1 : -1;
    const a = dir > 0 ? { x: 9, y: y - 1.6 } : { x: 311, y: y - 1.6 }, b = dir > 0 ? { x: 280, y: y + 32 } : { x: 40, y: y + 32 };
    ramps.push({ a, b, dir }); seg(a.x, a.y, b.x, b.y, 2.6);
    const hx = b.x - dir * 8, hy = b.y - (8 / 271) * 33.6 - 25;
    gates.push({ hx, hy, L: 23, dir, th: Math.PI / 2, w: 0, open: false, i });
  }
  seg(8, 20, 8, H - 8); seg(312, 20, 312, H - 8);      // side walls
  const CUP = { x: 290, y: 404 };
  seg(266, 372, 268, 412); seg(268, 412, 312, 412);   // cup
  const restX = (i) => gates[i].hx - gates[i].dir * (R + 3.2);
  const rampY = (i, x) => { const r = ramps[i]; return r.a.y + ((x - r.a.x) / (r.b.x - r.a.x)) * (r.b.y - r.a.y); };

  /* ---------- state ---------- */
  const done = new Array(N).fill(false);
  const initDone = clamp(parseInt(host.dataset.done, 10) || 0, 0, N);
  for (let i = 0; i < initDone; i++) done[i] = true;
  const ball = { x: 40, y: 50 - R - 4, vx: 0, vy: 0, phi: 0, contact: 0 };
  let at = -1, lift = null, raf = 0, last = 0, acc = 0, visible = true, still = 0, lastAt = -2;
  gates.forEach((gt, i) => { gt.open = done[i]; gt.th = gt.open ? openAngle(gt) : Math.PI / 2; });
  function openAngle(gt) { return Math.PI / 2 - gt.dir * 1.42; }

  // start the marble resting at the first closed gate (or in the cup)
  const firstClosed = () => { const i = done.findIndex((d) => !d); return i < 0 ? N : i; };
  const placeAtRest = () => {
    const k = firstClosed();
    if (k >= N) { ball.x = CUP.x; ball.y = 412 - R - 2.2; }
    else { ball.x = restX(k); const r = ramps[k]; const s = Math.atan2(r.b.y - r.a.y, r.b.x - r.a.x); ball.y = rampY(k, ball.x) - (R + 2.6) / Math.cos(s); }
    ball.vx = ball.vy = 0;
  };

  /* ---------- steps UI ---------- */
  const rows = STEPS.map((st, i) => {
    const li = document.createElement("li"); li.className = "mr-step";
    const lab = document.createElement("label");
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.id = `${uid}-s${i}`; cb.checked = done[i];
    const num = document.createElement("span"); num.className = "mr-num"; num.textContent = String(i + 1).padStart(2, "0");
    const tx = document.createElement("span"); tx.className = "mr-txt"; tx.textContent = st.t;
    const sm = document.createElement("small"); sm.textContent = st.m;
    lab.htmlFor = cb.id; lab.append(cb, num, tx, sm); li.append(lab); stepsEl.append(li);
    on(cb, "change", () => setStep(i, cb.checked));
    return { li, cb };
  });
  const syncUI = () => {
    const n = done.filter(Boolean).length;
    fill.style.width = `${(n / N) * 100}%`;
    meter.setAttribute("aria-valuenow", String(n)); meter.setAttribute("aria-valuetext", `${n} of ${N} steps done`);
    rows.forEach((r, i) => { r.li.classList.toggle("is-done", done[i]); r.li.classList.toggle("is-here", i === at); r.cb.checked = done[i]; });
  };
  const setStep = (i, v) => {
    done[i] = v; gates[i].open = v;
    if (v && i === at) { at = -1; lastAt = -2; metaEl.textContent = "rolling"; }
    syncUI();
    host.dispatchEvent(new CustomEvent("mr:progress", { bubbles: true, detail: { done: done.filter(Boolean).length, at } }));
    if (RM) { placeAtRest(); detectAt(true); draw(); return; }
    kick();
  };

  /* ---------- where is the marble ---------- */
  const detectAt = (force) => {
    let k = -1;
    if (ball.y > 380 && ball.x > 262) k = N;
    else for (let i = 0; i < N; i++) { const gt = gates[i]; if (!gt.open && Math.abs(ball.x - restX(i)) < 16 && Math.abs(ball.y - (gt.hy + 12)) < 26) { k = i; break; } }
    if (k < 0) return;
    at = k;
    if (k !== lastAt || force) {
      lastAt = k; syncUI();
      if (k >= N) { metaEl.textContent = "in the cup · done"; say(`All ${N} steps done. The marble is in the cup.`); }
      else { metaEl.textContent = `at gate ${String(k + 1).padStart(2, "0")}`; say(`Marble at step ${k + 1} of ${N}: ${STEPS[k].t}`); }
      host.dispatchEvent(new CustomEvent("mr:progress", { bubbles: true, detail: { done: done.filter(Boolean).length, at: k } }));
    }
  };

  /* ---------- canvas ---------- */
  let scale = 1, dpr = 1, fg = "#f2f1ea", muted = "#8a877b";
  const staticLayer = document.createElement("canvas"); const sg = staticLayer.getContext("2d");
  const resize = () => {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.width * (H / W) * dpr); scale = cv.width / W;
    staticLayer.width = cv.width; staticLayer.height = cv.height;
    const cs = getComputedStyle(host); fg = cs.color || fg; muted = cs.getPropertyValue("--ma-fg-subtle").trim() || muted;
    drawStatic(); draw();
  };
  const ro = new ResizeObserver(resize); ro.observe(cv);
  const drawStatic = () => {
    const c = sg; c.setTransform(scale, 0, 0, scale, 0, 0); c.clearRect(0, 0, W, H);
    // pegboard dots
    c.fillStyle = fg; c.globalAlpha = 0.07;
    for (let y = 30; y < H; y += 20) for (let x = 20; x < W; x += 20) { c.beginPath(); c.arc(x, y, 0.9, 0, 7); c.fill(); }
    c.globalAlpha = 1; c.lineCap = "round";
    ramps.forEach((r, i) => {
      // rail: two parallel lines (a channel) + supports
      const ang = Math.atan2(r.b.y - r.a.y, r.b.x - r.a.x), nx = -Math.sin(ang), ny = Math.cos(ang);
      c.strokeStyle = fg; c.globalAlpha = 0.85; c.lineWidth = 3; c.beginPath(); c.moveTo(r.a.x, r.a.y); c.lineTo(r.b.x, r.b.y); c.stroke();
      c.globalAlpha = 0.25; c.lineWidth = 1; c.beginPath(); c.moveTo(r.a.x + nx * 5, r.a.y + ny * 5); c.lineTo(r.b.x + nx * 5, r.b.y + ny * 5); c.stroke();
      c.globalAlpha = 0.2;
      for (const t of [0.2, 0.8]) { const x = r.a.x + (r.b.x - r.a.x) * t, y = r.a.y + (r.b.y - r.a.y) * t; c.beginPath(); c.moveTo(x, y + 2); c.lineTo(x, y + 14); c.stroke(); c.beginPath(); c.arc(x, y + 15, 1.6, 0, 7); c.fill(); }
      c.globalAlpha = 0.55; c.fillStyle = fg; c.font = "500 8.5px ui-monospace, Menlo, monospace"; c.textAlign = r.dir > 0 ? "left" : "right";
      c.fillText(String(i + 1).padStart(2, "0") + "  " + STEPS[i].t.toUpperCase(), r.dir > 0 ? 26 : 294, r.a.y - 14);
      c.globalAlpha = 1;
    });
    c.strokeStyle = fg; c.globalAlpha = 0.85; c.lineWidth = 3;
    c.beginPath(); c.moveTo(266, 372); c.lineTo(268, 412); c.lineTo(312, 412); c.stroke();
    c.globalAlpha = 0.5; c.font = "italic 500 13px Fraunces, Georgia, serif"; c.textAlign = "right"; c.fillStyle = fg; c.fillText("shipped", 258, 408);
    c.globalAlpha = 1;
  };
  const gateTip = (gt) => ({ x: gt.hx + Math.cos(gt.th) * gt.L, y: gt.hy + Math.sin(gt.th) * gt.L });
  const draw = () => {
    if (!cv.width) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(staticLayer, 0, 0);
    g.setTransform(scale, 0, 0, scale, 0, 0); g.lineCap = "round";
    // gates
    for (const gt of gates) {
      const t = gateTip(gt);
      g.strokeStyle = gt.open ? "#d0ff41" : fg; g.globalAlpha = gt.open ? 1 : 0.9; g.lineWidth = 4.5;
      g.beginPath(); g.moveTo(gt.hx, gt.hy); g.lineTo(t.x, t.y); g.stroke();
      g.globalAlpha = 0.6; g.strokeStyle = fg; g.lineWidth = 2; g.beginPath(); g.moveTo(gt.hx, gt.hy); g.lineTo(gt.hx, gt.hy - 9); g.lineTo(gt.hx + gt.dir * 7, gt.hy - 9); g.stroke();
      g.globalAlpha = 1; g.fillStyle = fg; g.beginPath(); g.arc(gt.hx, gt.hy, 2.6, 0, 7); g.fill();
    }
    // lift hook while resetting
    if (lift) { g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = 1; g.beginPath(); g.moveTo(ball.x, 0); g.lineTo(ball.x, ball.y - R); g.stroke(); g.globalAlpha = 1; }
    // marble: glass with a lime ribbon that rolls with the spin
    const { x, y } = ball;
    g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(x + 2, y + R + 1.5, R * 0.8, 2, 0, 0, 7); g.fill();
    const gr = g.createRadialGradient(x - 3, y - 3.5, 0.5, x, y, R + 0.5);
    gr.addColorStop(0, "rgba(255,255,255,.95)"); gr.addColorStop(0.35, "rgba(214,220,205,.6)"); gr.addColorStop(1, "rgba(60,64,52,.85)");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(x, y, R - 0.8, 0, 7); g.clip();
    g.strokeStyle = "#d0ff41"; g.lineWidth = 3.2;
    const c = Math.cos(ball.phi), s = Math.sin(ball.phi);
    g.beginPath(); g.moveTo(x - c * R, y - s * R); g.bezierCurveTo(x - s * 6, y + c * 6, x + s * 6, y - c * 6, x + c * R, y + s * R); g.stroke();
    g.restore();
    g.fillStyle = "rgba(255,255,255,.9)"; g.beginPath(); g.ellipse(x - 3, y - 3.6, 2.4, 1.4, -0.6, 0, 7); g.fill();
  };

  /* ---------- physics ---------- */
  const contact = (px, py, rad, svx, svy, e) => {
    const dx = ball.x - px, dy = ball.y - py, d = Math.hypot(dx, dy), min = R + rad;
    if (d >= min || d < 1e-6) return null;
    const nx = dx / d, ny = dy / d;
    ball.x = px + nx * min; ball.y = py + ny * min;
    const rvx = ball.vx - svx, rvy = ball.vy - svy, vn = rvx * nx + rvy * ny;
    if (vn < 0) { const ee = -vn < 40 ? 0 : e; ball.vx -= (1 + ee) * vn * nx; ball.vy -= (1 + ee) * vn * ny; }
    return { nx, ny };
  };
  const closest = (ax, ay, bx, by) => {
    const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
    const t = clamp(((ball.x - ax) * ex + (ball.y - ay) * ey) / l2, 0, 1);
    return { x: ax + ex * t, y: ay + ey * t };
  };
  let lastN = null;
  const step = (h) => {
    for (const gt of gates) {
      const target = gt.open ? openAngle(gt) : Math.PI / 2, k = 260;
      gt.w += (k * (target - gt.th) - 2 * 0.42 * Math.sqrt(k) * gt.w) * h; gt.th += gt.w * h;
    }
    if (lift) {
      lift.t += h / lift.dur; const t = Math.min(1, lift.t), e = t * t * (3 - 2 * t);
      const p = (u) => (1 - u) * (1 - u) * (1 - u), q2 = (u) => 3 * (1 - u) * (1 - u) * u, r3 = (u) => 3 * (1 - u) * u * u, s3 = (u) => u * u * u;
      const P = lift.pts;
      ball.x = p(e) * P[0].x + q2(e) * P[1].x + r3(e) * P[2].x + s3(e) * P[3].x;
      ball.y = p(e) * P[0].y + q2(e) * P[1].y + r3(e) * P[2].y + s3(e) * P[3].y;
      ball.phi += h * 3;
      if (t >= 1) { lift = null; ball.vx = 30; ball.vy = 0; }
      return;
    }
    // gravity, with the rolling factor along the last contact surface
    let ax = 0, ay = GR;
    if (lastN && ball.contact > 0) { const tx = -lastN.ny, ty = lastN.nx, gt = ay * ty; ax -= (1 - ROLL) * gt * tx; ay -= (1 - ROLL) * gt * ty; }
    ball.vx += ax * h; ball.vy += ay * h;
    ball.vx *= 1 - 0.06 * h; ball.vy *= 1 - 0.06 * h;
    ball.x += ball.vx * h; ball.y += ball.vy * h;
    let touched = null;
    for (const s of segs) { const c = closest(s.ax, s.ay, s.bx, s.by); const n = contact(c.x, c.y, s.r, 0, 0, E); if (n) touched = n; }
    for (const gt of gates) {
      const t = gateTip(gt), c = closest(gt.hx, gt.hy, t.x, t.y), rx = c.x - gt.hx, ry = c.y - gt.hy;
      const n = contact(c.x, c.y, 2.25, -gt.w * ry, gt.w * rx, 0.25); if (n) touched = n;
    }
    if (touched) {
      lastN = touched; ball.contact = 6;
      const tx = -touched.ny, ty = touched.nx, vt = ball.vx * tx + ball.vy * ty;
      ball.vx -= vt * tx * 0.35 * h; ball.vy -= vt * ty * 0.35 * h;   // rolling resistance
      ball.phi += (vt / R) * h;
    } else { ball.contact = Math.max(0, ball.contact - 1); ball.phi += 0.2 * h; }
    if (ball.y > H + 30 || ball.x < -10 || ball.x > W + 10) placeAtRest();
  };
  const settled = () => !lift && Math.hypot(ball.vx, ball.vy) < 6 && ball.contact > 0 && gates.every((gt) => Math.abs(gt.w) < 0.02 && Math.abs(gt.th - (gt.open ? openAngle(gt) : Math.PI / 2)) < 0.003);
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.034, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= SUB) { step(SUB); acc -= SUB; }
    draw(); if (!lift) detectAt();
    still = settled() ? still + 1 : 0;
    if (still > 20) { ball.vx = ball.vy = 0; return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => { still = 0; if (raf || !visible || document.hidden || RM) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(tick); };

  /* ---------- reset: the lift carries the marble home ---------- */
  const reset = () => {
    for (let i = 0; i < N; i++) { done[i] = false; gates[i].open = false; }
    at = -1; lastAt = -2; syncUI();
    if (RM) { placeAtRest(); detectAt(true); draw(); return; }
    lift = { t: 0, dur: 1.3, pts: [{ x: ball.x, y: ball.y }, { x: ball.x, y: ball.y - 220 }, { x: 60, y: 0 }, { x: 40, y: 50 - R - 4 }] };
    metaEl.textContent = "lifting home"; say("Run reset. Marble back at the start.");
    kick();
  };
  on(resetBtn, "click", reset);

  /* ---------- tap a gate ---------- */
  on(cv, "click", (e) => {
    const r = cv.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
    let best = -1, bd = 34;
    gates.forEach((gt, i) => { const d = Math.hypot(x - gt.hx, y - (gt.hy + 12)); if (d < bd) { bd = d; best = i; } });
    if (best < 0) { const i = Math.round((y - 64) / 68); if (i >= 0 && i < N && Math.abs(y - rampY(i, clamp(x, 40, 280))) < 30) best = i; }
    if (best >= 0) setStep(best, !done[best]);
  });

  host.__mr = { set: (i, v) => { if (i >= 0 && i < N) setStep(i, !!v); }, reset, state: () => ({ x: ball.x, y: ball.y, at, done: done.slice() }) };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { resize(); kick(); } });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });

  if (RM) { placeAtRest(); }
  else {
    // roll in from the top of the run up to the first closed gate: the first thing you see is the marble arriving
    const k = firstClosed();
    if (k >= 1 && k < N) { const pr = ramps[k - 1]; ball.x = pr.a.x + pr.dir * 30; ball.y = rampY(k - 1, ball.x) - R - 4; }
  }
  syncUI(); resize(); detectAt(true);

  return () => {
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    stepsEl.replaceChildren(); fill.style.width = "";
    delete host.__mr;
  };
}
