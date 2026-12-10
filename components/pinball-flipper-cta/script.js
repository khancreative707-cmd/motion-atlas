import { clamp, reduced } from "../../js/core.js";

// Pinball Flipper CTA — three calls-to-action as pop bumpers on a small pinball table.
// Ball: point mass, radius 8, table tilt G, fixed 1/480 s substeps. Walls are capsules (segment + radius);
// contact resolves along the normal with v −= (1+e)(v_rel·n)n where v_rel is relative to the surface
// velocity at the contact point — that is how a flipper (ω × r) and the plunger (spring velocity) throw the ball.
// Flippers: solenoid torque toward the up stop, a return spring toward rest, hard stops with a little bounce.
// Plunger: stiff mass-spring (ω ≈ 81 rad/s); pulled back p·26 units and let go, it throws the ball at ~2100·p.
// Bumpers: e 0.9 plus an active kick along the normal; each has a sprung skirt that rings after a hit.

const W = 300, H = 470, BR = 8, G = 1100, SUB = 1 / 480, E_WALL = 0.42, KICK = 330, VMAX = 2600;
const FL = 58, F_UP = -0.42, F_REST = 0.52, F_DRIVE = 520, F_RET = 230;
const LP = { x: 92, y: 400 }, RP = { x: 208, y: 400 };
const LANE_X = 274, PL_Y = 442, PL_TRAVEL = 26, PL_K = 6561, PL_C = 22;
const TARGETS = [
  { id: "free", label: "Start free", sub: "no card, 14 days", x: 96, y: 176, href: "#start" },
  { id: "demo", label: "Book a demo", sub: "30 min, a human", x: 204, y: 176, href: "#demo" },
  { id: "docs", label: "Read the docs", sub: "quickstart · 5 min", x: 150, y: 250, href: "#docs" },
];
const BUMP_R = 24;

function makeSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC(); const out = ctx.createGain(); out.gain.value = 0.25; out.connect(ctx.destination);
  const blip = (f, d, a, type = "triangle") => {
    const t = ctx.currentTime + 0.003, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + d);
    g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.02);
  };
  return { ctx, bumper: () => blip(880, 0.16, 0.5, "square"), flip: () => blip(140, 0.06, 0.35), wall: (v) => blip(320, 0.04, Math.min(0.3, v / 3000)), close() { ctx.close().catch(() => {}); } };
}

export default function mount(root) {
  const host = root.querySelector(".ma-pinball-flipper-cta");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const cv = q("[data-pb-canvas]"), listEl = q("[data-pb-list]"), cta = q("[data-pb-cta]"), launchBtn = q("[data-pb-launch]");
  const soundBtn = q("[data-pb-sound]"), soundLabel = q("[data-pb-sound-label]"), scoreEl = q("[data-pb-score]"), metaEl = q("[data-pb-meta]"), live = q("[data-pb-live]"), hint = q("[data-pb-hint]");
  const g = cv.getContext("2d");
  const RM = reduced();
  const uid = "pb" + Math.random().toString(36).slice(2, 8);
  if (hint) { hint.id = uid + "-hint"; cta.setAttribute("aria-describedby", hint.id); }
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  /* ---------- geometry ---------- */
  const segs = []; // {ax,ay,bx,by,r,e,kick}
  const seg = (ax, ay, bx, by, o = {}) => segs.push({ ax, ay, bx, by, r: o.r ?? 2, e: o.e ?? E_WALL, kick: o.kick || 0, sling: o.sling || 0 });
  const ARC_N = 22;
  for (let i = 0; i < ARC_N; i++) {
    const a0 = Math.PI + (Math.PI * i) / ARC_N, a1 = Math.PI + (Math.PI * (i + 1)) / ARC_N;
    seg(150 + 136 * Math.cos(a0), 150 + 136 * Math.sin(a0), 150 + 136 * Math.cos(a1), 150 + 136 * Math.sin(a1));
  }
  seg(14, 150, 14, 330); seg(14, 330, LP.x - 3, LP.y - 11);             // left wall + inlane
  seg(286, 150, 286, 470); seg(262, 182, 262, 470, { r: 2.5 });        // plunger lane
  seg(262, 330, RP.x + 3, RP.y - 11);                                   // right inlane
  seg(52, 282, 52, 326, { r: 3 }); seg(52, 326, 84, 348, { r: 3 });     // left slingshot body
  seg(52, 282, 84, 348, { r: 3, e: 0.5, kick: 240, sling: 1 });         // kicking face
  seg(224, 282, 224, 326, { r: 3 }); seg(224, 326, 192, 348, { r: 3 });
  seg(224, 282, 192, 348, { r: 3, e: 0.5, kick: 240, sling: 2 });
  seg(108, 70, 108, 100, { r: 3 }); seg(192, 70, 192, 100, { r: 3 });   // top lane guides
  const bumps = TARGETS.map((t) => ({ ...t, s: 0, sv: 0, lit: 0 }));

  /* ---------- state ---------- */
  const ball = { x: LANE_X, y: PL_Y - BR - 0.5, vx: 0, vy: 0, live: true };
  const fl = [{ p: LP, th: F_REST, w: 0, down: false, side: 1 }, { p: RP, th: F_REST, w: 0, down: false, side: -1 }];
  const pl = { y: 0, v: 0, held: false, pull: 0 };
  let picked = 0, score = 0, ballNo = 1, raf = 0, last = 0, acc = 0, visible = true, still = 0, drainT = 0;
  let synth = null, soundOn = false, lastWallSnd = 0, slingFlash = [0, 0, 0];
  const pointers = new Map();

  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const setMeta = (t) => { if (metaEl) metaEl.textContent = t; };
  const fmtScore = (n) => { const s = String(n).padStart(6, "0"); return `score ${s.slice(0, 3)} ${s.slice(3)}`; };
  const addScore = (n) => { score += n; scoreEl.textContent = fmtScore(score); };

  /* ---------- CTA list ---------- */
  const rows = TARGETS.map((t, i) => {
    const li = document.createElement("li");
    const b = document.createElement("button"); b.type = "button"; b.className = "pb-row"; b.setAttribute("aria-pressed", String(i === picked));
    const dot = document.createElement("span"); dot.className = "pb-dot"; dot.setAttribute("aria-hidden", "true"); dot.textContent = String(i + 1).padStart(2, "0");
    const lead = document.createElement("span"); lead.className = "pb-leader"; lead.textContent = t.label;
    const sm = document.createElement("small"); sm.textContent = t.sub;
    b.append(dot, lead, sm); li.append(b); listEl.append(li);
    on(b, "click", () => pick(i, "list"));
    return b;
  });
  const pick = (i, how) => {
    const t = TARGETS[i];
    rows.forEach((r, k) => r.setAttribute("aria-pressed", String(k === i)));
    if (!RM) { rows[i].classList.remove("is-hit"); void rows[i].offsetWidth; rows[i].classList.add("is-hit"); }
    if (picked !== i) {
      cta.firstChild.textContent = t.label + " ";
      cta.setAttribute("href", t.href);
      if (!RM) { cta.classList.remove("is-swap"); void cta.offsetWidth; cta.classList.add("is-swap"); }
    }
    picked = i;
    bumps.forEach((b, k) => { b.lit = k === i ? 1 : 0; });
    say(how === "list" ? `Selected: ${t.label}` : `Lit: ${t.label}`);
    host.dispatchEvent(new CustomEvent("pb:pick", { bubbles: true, detail: { id: t.id, label: t.label } }));
    draw();
  };

  /* ---------- canvas sizing (DPR ≤ 1.5) ---------- */
  let scale = 1, dpr = 1;
  const staticLayer = document.createElement("canvas"); const sg = staticLayer.getContext("2d");
  const resize = () => {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.width * (H / W) * dpr);
    scale = cv.width / W;
    staticLayer.width = cv.width; staticLayer.height = cv.height;
    drawStatic(); draw();
  };
  const ro = new ResizeObserver(resize); ro.observe(cv);

  const INK = "#171714", PAPER = "#f6f4ef", LIME = "#d0ff41";
  const drawStatic = () => {
    const c = sg; c.setTransform(scale, 0, 0, scale, 0, 0); c.clearRect(0, 0, W, H);
    const bg = c.createRadialGradient(150, 230, 20, 150, 260, 320); bg.addColorStop(0, "#26261f"); bg.addColorStop(1, INK);
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    // printed playfield art
    c.strokeStyle = "rgba(246,244,239,.06)"; c.lineWidth = 1;
    for (let y = 30; y < H; y += 20) { c.beginPath(); c.moveTo(0, y); c.lineTo(262, y); c.stroke(); }
    c.fillStyle = "rgba(246,244,239,.16)"; c.font = "500 7px ui-monospace, monospace"; c.textAlign = "center";
    c.fillText("MOTION ATLAS · ORIGINALS", 138, 312); c.fillText("FIG. 640", 138, 323);
    c.font = "italic 500 21px Fraunces, Georgia, serif"; c.fillStyle = "rgba(246,244,239,.1)"; c.fillText("pick a door", 138, 296);
    // inlane arrows
    c.fillStyle = "rgba(208,255,65,.22)";
    for (const [x, y, d] of [[34, 352, 1], [244, 352, -1]]) { c.beginPath(); c.moveTo(x - 5, y); c.lineTo(x + 5, y); c.lineTo(x + 4 * d, y + 11); c.closePath(); c.fill(); }
    // lane floor
    c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(263, 150, 22, 320);
    // walls
    c.lineCap = "round"; c.strokeStyle = "rgba(246,244,239,.55)";
    for (const s of segs) { if (s.sling) continue; c.lineWidth = s.r * 2; c.beginPath(); c.moveTo(s.ax, s.ay); c.lineTo(s.bx, s.by); c.stroke(); }
    // slingshot bodies
    c.fillStyle = "rgba(246,244,239,.1)";
    c.beginPath(); c.moveTo(52, 282); c.lineTo(52, 326); c.lineTo(84, 348); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(224, 282); c.lineTo(224, 326); c.lineTo(192, 348); c.closePath(); c.fill();
    // flipper pivots' apron + drain shadow
    c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(120, 455, 60, 15);
  };

  const flTip = (f) => { const a = f.side > 0 ? f.th : Math.PI - f.th; return { x: f.p.x + FL * Math.cos(a), y: f.p.y + FL * Math.sin(a), a }; };
  const draw = () => {
    if (!cv.width) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(staticLayer, 0, 0);
    g.setTransform(scale, 0, 0, scale, 0, 0);
    // slingshot faces
    for (const s of segs) if (s.sling) {
      const k = slingFlash[s.sling];
      g.strokeStyle = k > 0.02 ? `rgba(208,255,65,${0.4 + 0.6 * k})` : "rgba(246,244,239,.75)"; g.lineWidth = 6; g.lineCap = "round";
      const mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2, nx = (s.by - s.ay), ny = -(s.bx - s.ax), nl = Math.hypot(nx, ny) || 1, sg2 = s.sling === 1 ? 1 : -1;
      g.beginPath(); g.moveTo(s.ax, s.ay); g.quadraticCurveTo(mx + (nx / nl) * 5 * k * sg2, my + (ny / nl) * 5 * k * sg2, s.bx, s.by); g.stroke();
    }
    // bumpers
    for (const b of bumps) {
      const r = BUMP_R + b.s;
      g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.arc(b.x + 3, b.y + 5, r, 0, 7); g.fill();
      g.fillStyle = b.lit ? LIME : "#22221d"; g.beginPath(); g.arc(b.x, b.y, r, 0, 7); g.fill();
      g.strokeStyle = b.lit ? INK : "rgba(246,244,239,.7)"; g.lineWidth = 1.5; g.beginPath(); g.arc(b.x, b.y, r - 4, 0, 7); g.stroke();
      g.fillStyle = b.lit ? INK : PAPER; g.font = "600 9px ui-monospace, monospace"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(b.id.toUpperCase(), b.x, b.y + 0.5);
    }
    // plunger
    const py = PL_Y + pl.y;
    g.strokeStyle = "rgba(246,244,239,.35)"; g.lineWidth = 1.2; g.beginPath();
    const coils = 7, top = py + 6, bot = 468;
    for (let i = 0; i <= coils * 2; i++) { const y = top + ((bot - top) * i) / (coils * 2); g.lineTo(i % 2 ? 266 : 282, y); }
    g.stroke();
    g.fillStyle = LIME; g.fillRect(264, py, 20, 6);
    // flippers
    for (const f of fl) {
      const t = flTip(f), a = t.a, nx = -Math.sin(a), ny = Math.cos(a);
      g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.moveTo(f.p.x + nx * 9 + 2, f.p.y + ny * 9 + 5); g.lineTo(t.x + nx * 5 + 2, t.y + ny * 5 + 5); g.lineTo(t.x - nx * 5 + 2, t.y - ny * 5 + 5); g.lineTo(f.p.x - nx * 9 + 2, f.p.y - ny * 9 + 5); g.fill();
      g.fillStyle = PAPER;
      g.beginPath(); g.arc(f.p.x, f.p.y, 9, a + Math.PI / 2, a - Math.PI / 2); g.lineTo(t.x - nx * 5, t.y - ny * 5); g.arc(t.x, t.y, 5, a - Math.PI / 2, a + Math.PI / 2); g.closePath(); g.fill();
      g.strokeStyle = LIME; g.lineWidth = 1.6; g.beginPath(); g.moveTo(f.p.x + nx * 8.2, f.p.y + ny * 8.2); g.lineTo(t.x + nx * 4.2, t.y + ny * 4.2); g.stroke();
      g.fillStyle = INK; g.beginPath(); g.arc(f.p.x, f.p.y, 2.6, 0, 7); g.fill();
    }
    // ball
    if (ball.live) {
      g.fillStyle = "rgba(0,0,0,.5)"; g.beginPath(); g.arc(ball.x + 2.5, ball.y + 4, BR, 0, 7); g.fill();
      const gr = g.createRadialGradient(ball.x - 3, ball.y - 3.5, 0.5, ball.x, ball.y, BR + 1);
      gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.3, "#c9c7bd"); gr.addColorStop(0.75, "#55544d"); gr.addColorStop(1, "#22221e");
      g.fillStyle = gr; g.beginPath(); g.arc(ball.x, ball.y, BR, 0, 7); g.fill();
    }
  };

  /* ---------- physics ---------- */
  const contact = (px, py, rad, svx, svy, e, kick) => {
    const dx = ball.x - px, dy = ball.y - py, d = Math.hypot(dx, dy), min = BR + rad;
    if (d >= min || d < 1e-6) return 0;
    const nx = dx / d, ny = dy / d;
    ball.x = px + nx * min; ball.y = py + ny * min;
    const rvx = ball.vx - svx, rvy = ball.vy - svy, vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      ball.vx -= (1 + e) * vn * nx; ball.vy -= (1 + e) * vn * ny;
      const tx = -ny, ty = nx, vt = rvx * tx + rvy * ty; ball.vx -= vt * tx * 0.04; ball.vy -= vt * ty * 0.04;   // rubber grip
      if (kick) { ball.vx += nx * kick; ball.vy += ny * kick; }
      return -vn;
    }
    return 0.0001;
  };
  const closest = (s) => {
    const ex = s.bx - s.ax, ey = s.by - s.ay, l2 = ex * ex + ey * ey;
    const t = clamp(((ball.x - s.ax) * ex + (ball.y - s.ay) * ey) / l2, 0, 1);
    return { x: s.ax + ex * t, y: s.ay + ey * t, t };
  };
  const step = (h) => {
    // flippers: solenoid vs return spring, hard stops
    for (const f of fl) {
      const acc = f.down ? -F_DRIVE : F_RET;
      f.w += acc * h; f.w *= 1 - 0.5 * h; f.th += f.w * h;
      if (f.th < F_UP) { f.th = F_UP; f.w = Math.abs(f.w) > 2 ? -f.w * 0.22 : 0; }
      if (f.th > F_REST) { f.th = F_REST; f.w = Math.abs(f.w) > 2 ? -f.w * 0.18 : 0; }
    }
    // plunger: held = kinematic pull, else stiff spring
    if (pl.held) { const ty = pl.pull * PL_TRAVEL; pl.v = (ty - pl.y) / h * 0.15; pl.y += (ty - pl.y) * Math.min(1, h * 30); }
    else { pl.v += (-PL_K * pl.y - PL_C * pl.v) * h; pl.y += pl.v * h; if (pl.y < -6) { pl.y = -6; pl.v = Math.max(0, pl.v); } }
    // bumper skirts
    for (const b of bumps) { b.sv += (-900 * b.s - 16 * b.sv) * h; b.s += b.sv * h; }
    for (let k = 1; k < 3; k++) slingFlash[k] = Math.max(0, slingFlash[k] - h * 4);
    if (!ball.live) return;
    ball.vy += G * h;
    const sp = Math.hypot(ball.vx, ball.vy); if (sp > VMAX) { ball.vx *= VMAX / sp; ball.vy *= VMAX / sp; }
    ball.x += ball.vx * h; ball.y += ball.vy * h;
    let wallHit = 0;
    for (const s of segs) {
      const c = closest(s);
      const vn = contact(c.x, c.y, s.r, 0, 0, s.e, 0);
      if (vn && s.kick && vn > 60) {
        const dx = ball.x - c.x, dy = ball.y - c.y, d = Math.hypot(dx, dy) || 1; ball.vx += (dx / d) * s.kick; ball.vy += (dy / d) * s.kick;
        slingFlash[s.sling] = 1; addScore(10); if (soundOn && synth) synth.wall(1800);
      } else if (vn > wallHit) wallHit = vn;
    }
    // plunger cap
    if (ball.x > 262 && ball.y > PL_Y - 30) contact(clamp(ball.x, 266, 282), PL_Y + pl.y, 0.5, 0, pl.held ? 0 : pl.v, 0.15, 0);
    // flippers (capsule with tapered radius, moving surface)
    for (const f of fl) {
      const t = flTip(f), s = { ax: f.p.x, ay: f.p.y, bx: t.x, by: t.y };
      const c = closest(s), rad = 9 - 4 * c.t, wa = f.side > 0 ? f.w : -f.w;
      const rx = c.x - f.p.x, ry = c.y - f.p.y;
      contact(c.x, c.y, rad, -wa * ry, wa * rx, 0.32, 0);
    }
    // bumpers
    bumps.forEach((b, i) => {
      const vn = contact(b.x, b.y, BUMP_R + Math.max(0, b.s), 0, 0, 0.9, 0);
      if (vn > 40) {
        const dx = ball.x - b.x, dy = ball.y - b.y, d = Math.hypot(dx, dy) || 1; ball.vx += (dx / d) * KICK; ball.vy += (dy / d) * KICK;
        b.sv += 70; addScore(100); if (soundOn && synth) synth.bumper();
        pickLater(i);
      }
    });
    if (wallHit > 500 && soundOn && synth) { const now = performance.now(); if (now - lastWallSnd > 60) { lastWallSnd = now; synth.wall(wallHit); } }
    // drain / escape
    if (ball.y > H + 24 || ball.x < -20 || ball.x > W + 20 || ball.y < -40) { ball.live = false; drainT = 0.8; setMeta(`ball ${ballNo} · drained`); }
  };
  let pickQ = -1;
  const pickLater = (i) => { pickQ = i; };
  const respawn = () => { ballNo++; ball.x = LANE_X; ball.y = PL_Y - BR - 0.5; ball.vx = ball.vy = 0; ball.live = true; setMeta(`ball ${ballNo} · in the lane`); };
  const inLane = () => ball.live && ball.x > 262 && ball.y > PL_Y - 40;
  const busy = () => pl.held || Math.abs(pl.y) > 0.05 || Math.abs(pl.v) > 0.5 || fl.some((f) => f.down ? f.th > F_UP + 1e-3 : f.th < F_REST - 1e-3 || Math.abs(f.w) > 0.01)
    || bumps.some((b) => Math.abs(b.s) > 0.05 || Math.abs(b.sv) > 0.5) || slingFlash[1] > 0 || slingFlash[2] > 0 || !ball.live;

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.034, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= SUB) { step(SUB); acc -= SUB; }
    if (pickQ >= 0) { const i = pickQ; pickQ = -1; pick(i, "ball"); }
    if (!ball.live) { drainT -= dt; if (drainT <= 0) respawn(); }
    else if (inLane() && Math.hypot(ball.vx, ball.vy) < 30) setMeta(`ball ${ballNo} · in the lane`);
    else if (ball.live && !inLane()) setMeta(`ball ${ballNo} · in play`);
    draw();
    const moving = ball.live && Math.hypot(ball.vx, ball.vy) > 9;
    still = !moving && !busy() ? still + 1 : 0;
    if (still > 24) return;
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    still = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  /* ---------- input ---------- */
  const flip = (i, down) => {
    if (RM) return;
    if (down && !fl[i].down && soundOn && synth) synth.flip();
    fl[i].down = down; kick();
  };
  const pullStart = () => { if (RM) return; pl.held = true; pl.pull = Math.max(pl.pull, 0.05); kick(); };
  const pullEnd = () => { if (!pl.held) return; pl.held = false; pl.v = 0; pl.pull = 0; kick(); };
  let pullTimer = 0;
  const holdPull = () => { if (!pl.held) return; pl.pull = Math.min(1, pl.pull + 0.045); kick(); pullTimer = later(holdPull, 16); };
  const launch = (p = 0.86) => {
    if (RM) { const i = Math.floor(Math.random() * TARGETS.length); pick(i, "ball"); addScore(100); return; }
    if (!ball.live) return;
    if (!inLane()) { say("Ball is already in play"); return; }
    pl.held = true; pl.pull = 0; kick();
    const t0 = performance.now(), dur = 420;
    const wind = () => { const k = Math.min(1, (performance.now() - t0) / dur); pl.pull = p * (1 - (1 - k) * (1 - k)); kick(); if (k < 1) later(wind, 16); else later(pullEnd, 90); };
    wind();
  };
  host.__pb = { launch: (p) => launch(clamp(p ?? 0.86, 0, 1)), pick: (i) => pick(clamp(i | 0, 0, TARGETS.length - 1), "api"), state: () => ({ x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, live: ball.live, picked: TARGETS[picked].id, score }) };

  const toTable = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  on(cv, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch {}
    const p = toTable(e);
    if (RM) { const i = bumps.findIndex((b) => Math.hypot(p.x - b.x, p.y - b.y) < BUMP_R + 8); if (i >= 0) pick(i, "list"); else if (p.x > 258) launch(); return; }
    if (p.x > 258 && p.y > 300) { pointers.set(e.pointerId, { kind: "pl", y0: p.y }); pl.held = true; pl.pull = 0.02; kick(); return; }
    const side = p.x < W / 2 ? 0 : 1;
    pointers.set(e.pointerId, { kind: "fl", side }); flip(side, true);
  });
  on(cv, "pointermove", (e) => {
    const k = pointers.get(e.pointerId); if (!k || k.kind !== "pl") return;
    const p = toTable(e); pl.pull = clamp((p.y - k.y0) / 70, 0.02, 1); k.moved = k.moved || pl.pull > 0.12; kick();
  });
  const up = (e) => {
    const k = pointers.get(e.pointerId); if (!k) return;
    pointers.delete(e.pointerId);
    if (k.kind === "fl") { if (![...pointers.values()].some((o) => o.kind === "fl" && o.side === k.side)) flip(k.side, false); }
    else { if (!k.moved) { pl.held = false; pl.pull = 0; launch(); } else pullEnd(); }
  };
  on(cv, "pointerup", up); on(cv, "pointercancel", up);
  on(cv, "contextmenu", (e) => e.preventDefault());
  const keyMap = (k) => (k === "ArrowLeft" || k === "z" || k === "Z" || k === "a" || k === "A" ? 0 : k === "ArrowRight" || k === "m" || k === "M" || k === "/" ? 1 : -1);
  on(cv, "keydown", (e) => {
    const s = keyMap(e.key);
    if (s >= 0) { e.preventDefault(); if (!e.repeat) flip(s, true); if (RM) pick(s === 0 ? 0 : 1, "list"); return; }
    if (e.key === " " || e.key === "ArrowDown" || e.key === "Enter") {
      e.preventDefault(); if (e.repeat) return;
      if (RM) { launch(); return; }
      if (!inLane()) return;
      pullStart(); clearTimeout(pullTimer); timers.delete(pullTimer); holdPull();
    }
  });
  on(cv, "keyup", (e) => {
    const s = keyMap(e.key);
    if (s >= 0) { flip(s, false); return; }
    if (e.key === " " || e.key === "ArrowDown" || e.key === "Enter") { clearTimeout(pullTimer); timers.delete(pullTimer); pullEnd(); }
  });
  on(cv, "blur", () => { fl.forEach((f) => { f.down = false; }); pullEnd(); kick(); });
  on(launchBtn, "click", () => launch());
  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn && !synth) { synth = makeSound(); if (!synth) { soundOn = false; soundLabel.textContent = "No audio"; return; } }
    if (soundOn) synth.ctx.resume().catch(() => {});
    soundBtn.setAttribute("aria-pressed", String(soundOn)); soundLabel.textContent = soundOn ? "Sound on" : "Sound off";
  });

  /* ---------- lifecycle ---------- */
  let booted = false;
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible && !booted) { booted = true; resize(); if (host.dataset.auto !== "false" && !RM) later(() => { if (visible && inLane() && !pl.held) launch(0.9); }, 1100); }
    if (visible) kick();
  });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); else fl.forEach((f) => { f.down = false; }); });

  bumps[picked].lit = 1;
  rows[picked].setAttribute("aria-pressed", "true");
  scoreEl.textContent = fmtScore(0);
  resize();

  return () => {
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    if (synth) { synth.close(); synth = null; }
    listEl.replaceChildren();
    if (hint) hint.removeAttribute("id");
    cta.removeAttribute("aria-describedby");
    delete host.__pb;
  };
}
