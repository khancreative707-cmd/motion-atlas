import { clamp, reduced } from "../../js/core.js";

// Dough Stretch Slider — a size picker you stretch like pizza dough (top view, on a floured board).
// The rope is a 1D chain of volume-conserving segments: each keeps its own dough volume, so its radius is √(V/πL) and it
// thins as it lengthens. Tension is E·A·ε (A = πr²), which makes necking real: a slightly leaner segment carries the same
// force with more strain and runs away thinner. Each segment is a Maxwell element: its rest length creeps toward its
// length with time constant τ, so a slow pull flows and a yank stores elastic strain. Nodes sit on the board with
// Coulomb friction, so the dough stays where you leave it after a small elastic shrink. Past 16″ the gluten tightens
// (τ grows, the pull meets rubbery resistance) until the most-strained segment tears: both ends recoil, then the dough is
// pressed back together and settles at the largest size it can hold.

const M = 24, IN_MIN = 10, IN_MAX = 16, EPS_MAX = 0.34, C = 260000, FRICTION = 90, BALL_G = 260;

export default function mount(root) {
  const host = root.querySelector(".ma-dough-stretch-slider");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const board = q("[data-ds-board]"), cv = q("[data-ds-canvas]"), g = cv.getContext("2d"), thumb = q("[data-ds-thumb]"), pill = q("[data-ds-pill]");
  const sizeEl = q("[data-ds-size]"), crustEl = q("[data-ds-crust]"), priceEl = q("[data-ds-price]"), readout = q("[data-ds-readout]"), live = q("[data-ds-live]");
  const addBtn = q("[data-ds-add]"), soundBtn = q("[data-ds-sound]"), soundLabel = q("[data-ds-sound-label]");
  const RM = reduced();
  const uid = "ds" + Math.random().toString(36).slice(2, 8);
  live.id = uid + "-live"; thumb.setAttribute("aria-describedby", live.id);
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const rng = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

  let W = 800, H = 210, dpr = 1, ax = 46, ballR = 40, x10 = 200, x16 = 740, s = 120, cy = 90, R10 = 22, V = 1;
  let light = false;
  const x = new Float64Array(M + 1), v = new Float64Array(M + 1), L0 = new Float64Array(M), w = new Float64Array(M), mv = new Float64Array(M);
  for (let i = 0; i < M; i++) w[i] = 1 + (rng() - 0.5) * 0.16;
  const wsum = w.reduce((a, b) => a + b, 0); for (let i = 0; i < M; i++) w[i] /= wsum;
  const specks = Array.from({ length: M * 5 }, (_, k) => ({ i: k % M, u: rng(), v: rng() * 2 - 1, r: 0.5 + rng() * 0.9 }));
  const flour = Array.from({ length: 150 }, () => ({ x: rng(), y: rng(), r: 0.4 + rng() * 1.2, a: 0.04 + rng() * 0.1 }));

  let relax = 0, lastV = -1, tornAt = 0, held = null, hand = 0, glide = null, torn = -1, tearMsg = "", tugN = 0, tugT = 0, t = 0, value = 12, lastAnn = "";

  const inchToX = (inch) => x10 + ((inch - IN_MIN) / (IN_MAX - IN_MIN)) * (x16 - x10);
  const xToInch = (px) => IN_MIN + ((clamp(px, x10, x16) - x10) / (x16 - x10)) * (IN_MAX - IN_MIN);
  const crust = (inch) => BALL_G / (1.1 * Math.PI * (inch * 2.54 / 2) ** 2) * 10;   // mm, same ball spread over the disc
  const price = (inch) => Math.round((199 + (inch * inch - 100) * 2.6) / 10) * 10;

  /* ---------- geometry ---------- */
  const lay = (xEnd) => {   // evenly lay the rope from the ball to xEnd, fully relaxed
    const x0 = ax + ballR * 0.7;
    for (let i = 0; i <= M; i++) { x[i] = x0 + (xEnd - x0) * (i / M); v[i] = 0; }
    for (let i = 0; i < M; i++) L0[i] = x[i + 1] - x[i];
  };
  const layout = () => {
    const r = board.getBoundingClientRect(); const oldX10 = x10, oldX16 = x16;
    W = Math.max(260, r.width); H = Math.max(150, r.height); dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cy = H * 0.42; R10 = clamp(W * 0.03, 15, 25); ballR = R10 * 1.7; ax = ballR + 14;
    x16 = W - Math.max(64, W * 0.15); x10 = ax + (x16 - ax) * 0.3; s = (W - x16 - R10 * 1.3) / 1.06;
    const x0 = ax + ballR * 0.7; V = Math.PI * R10 * R10 * (x10 - x0);
    for (let i = 0; i < M; i++) mv[i] = V * w[i];
    if (torn >= 0) torn = -1;
    const keep = oldX16 > oldX10 ? value : 12; lay(inchToX(keep)); value = keep;
    light = document.documentElement.dataset.theme === "light";
    draw(); ui();
  };
  const rad = (i) => Math.sqrt(mv[i] / (Math.PI * Math.max(1, x[i + 1] - x[i])));

  /* ---------- sound (opt-in) ---------- */
  let ac = null, soundOn = false;
  const sfx = (kind) => {
    if (!soundOn || !ac || ac.state !== "running") return;
    const t0 = ac.currentTime;
    if (kind === "tear") {
      const len = Math.floor(ac.sampleRate * 0.18), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3) * (Math.random() < 0.3 ? 1 : 0.35);
      const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain(); src.buffer = b; bp.type = "bandpass"; bp.frequency.value = 1100; bp.Q.value = 1.4; gn.gain.value = 0.5;
      src.connect(bp).connect(gn).connect(ac.destination); src.start(t0);
    } else {
      const o = ac.createOscillator(), gn = ac.createGain(); o.frequency.setValueAtTime(120, t0); o.frequency.exponentialRampToValueAtTime(70, t0 + 0.12);
      gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(0.18, t0 + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
      o.connect(gn).connect(ac.destination); o.start(t0); o.stop(t0 + 0.22);
    }
  };

  /* ---------- physics ---------- */
  const say = (m) => { if (m !== lastAnn) { live.textContent = m; lastAnn = m; } };
  const doTear = (j) => {
    torn = j; tornAt = t; sfx("tear");
    tearMsg = `Too thin: tore at ${(10 + 6 * (x[M] - x10) / (x16 - x10)).toFixed(1)}″. Pressing it back to 16″.`;
    say(tearMsg); pill.classList.add("is-torn"); pill.textContent = "tore";
    if (held !== null) { held = null; board.classList.remove("is-held"); }
    glide = x16; hand = x[M];
  };
  const heal = () => {
    torn = -1; relax = 0.45;
    pill.classList.remove("is-torn"); lastV = -1; sfx("thump"); say("Pressed back together at 16 inches, the most this ball will hold.");
  };
  const physics = (dt) => {
    t += dt;
    const over = Math.max(0, (x[M] - x16) / s);
    const tau = 0.09 + 2.4 * over * over + (torn >= 0 ? 0.3 : 0);
    // the hand: held pointer (with rubbery resistance past 16″) or a glide target at a dough-friendly speed
    let target = null;
    if (held !== null) target = hand <= x16 ? hand : x16 + s * (1 - Math.exp(-(hand - x16) / s)) * 1.05;
    else if (glide !== null) { const d = glide - hand; hand += Math.sign(d) * Math.min(Math.abs(d), 520 * dt); target = hand; }
    // segment tensions
    const T = new Float64Array(M);
    let worst = -1, worstE = 0;
    for (let i = 0; i < M; i++) {
      if (i === torn) continue;
      const len = Math.max(1, x[i + 1] - x[i]), r = Math.sqrt(mv[i] / (Math.PI * len)), e = len / L0[i] - 1;
      T[i] = C * Math.min(2.5, (r / R10) ** 2) * (e > 0 ? e : e * 0.45) / M * 6;
      if (e > worstE && r < R10 * 0.64 && i > M * 0.3 && i < M - 3) { worstE = e; worst = i; }
      L0[i] += (len - L0[i]) * Math.min(1, dt / tau);
    }
    if (torn < 0 && (worstE > EPS_MAX || over > 0.9) && worst >= 0) doTear(worst);
    // node dynamics: tension, relative damping, Coulomb friction on the board
    for (let i = 1; i <= M; i++) {
      const mn = i === M ? 2.2 : (w[i - 1] + w[i]) * M / 2;
      let f = (i < M ? T[i] : 0) - T[i - 1];
      const dl = i === torn + 1 ? 0 : v[i - 1] - v[i], dr = i < M && i !== torn ? v[i + 1] - v[i] : 0;
      f += 55 * (dl + dr);
      if (i === M && target !== null) f += 2600 * (target - x[i]) - 90 * v[i];
      if (torn >= 0 && held === null && i === torn + 1 && t - tornAt > 0.55) f += 260 * (x[torn] - x[i]) * mn;   // pressing the ends back together
      v[i] += (f / mn) * dt;
      const fr = (i === M && target !== null ? 0 : FRICTION) * dt;
      v[i] = Math.abs(v[i]) <= fr ? 0 : v[i] - Math.sign(v[i]) * fr;
    }
    for (let i = 1; i <= M; i++) x[i] += v[i] * dt;
    if (relax > 0) {   // kneading the seam: the rope evens out and forgets its stored strain
      relax -= dt; const k = 1 - Math.exp(-dt * 9);
      for (let i = 1; i < M; i++) { const ev = x[0] + (x[M] - x[0]) * i / M; x[i] += (ev - x[i]) * k; v[i] *= 1 - k; }
      for (let i = 0; i < M; i++) L0[i] = x[i + 1] - x[i];
    }
    for (let i = 1; i <= M; i++) if (i !== torn + 1 && x[i] < x[i - 1] + 2) { x[i] = x[i - 1] + 2; v[i] = Math.max(v[i], v[i - 1]); }
    if (torn >= 0 && x[torn + 1] < x[torn] + 1) x[torn + 1] = x[torn] + 1;
    if (glide !== null && held === null && Math.abs(glide - x[M]) < 0.6 && Math.abs(v[M]) < 3) { glide = null; }
    if (torn >= 0 && held === null && t - tornAt > 0.55 && x[torn + 1] - x[torn] < 3.5) heal();
    // back in range after letting go past 16″: the gluten pulls it home
    if (held === null && glide === null && torn < 0 && x[M] > x16 + 0.5) { glide = x16; hand = x[M]; }
    return worstE;
  };
  let strain = 0;
  const moving = () => relax > 0 || held !== null || glide !== null || torn >= 0 || v.some((q) => Math.abs(q) > 0.4);

  /* ---------- drawing ---------- */
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const fg = light ? "23,23,20" : "242,241,234";
    // flour on the board
    for (const f of flour) { g.fillStyle = `rgba(${fg},${f.a})`; g.beginPath(); g.arc(f.x * W, 8 + f.y * (H - 70), f.r, 0, Math.PI * 2); g.fill(); }
    // ruler
    const ry = H - 34;
    g.strokeStyle = `rgba(${fg},.28)`; g.lineWidth = 1; g.beginPath(); g.moveTo(x10 - 12, ry); g.lineTo(W - 8, ry); g.stroke();
    g.save(); g.beginPath(); g.rect(x16 + 3, ry - 9, W - x16, 9); g.clip(); g.strokeStyle = `rgba(${fg},.3)`;
    for (let k = x16; k < W + 20; k += 6) { g.beginPath(); g.moveTo(k, ry); g.lineTo(k + 9, ry - 9); g.stroke(); } g.restore();
    g.font = `500 10px ui-monospace, "Geist Mono", monospace`; g.textAlign = "center";
    for (let inch = IN_MIN; inch <= IN_MAX; inch += 0.5) {
      const xx = inchToX(inch), major = inch % 1 === 0;
      g.strokeStyle = `rgba(${fg},${major ? 0.55 : 0.25})`; g.beginPath(); g.moveTo(xx, ry); g.lineTo(xx, ry + (major ? 8 : 4)); g.stroke();
      if (major && (W > 480 || inch % 2 === 0)) { g.fillStyle = `rgba(${fg},.6)`; g.fillText(`${inch}″`, xx, ry + 21); }
    }
    g.fillStyle = `rgba(${fg},.5)`; g.textAlign = "left"; if (W - x16 > 70) g.fillText("tears", x16 + 26, ry + 21);
    g.fillStyle = "#d0ff41"; g.beginPath(); g.arc(inchToX(value), ry, 3.4, 0, Math.PI * 2); g.fill();
    // shadow under the dough
    g.fillStyle = "rgba(0,0,0,.18)"; g.beginPath(); g.ellipse(ax, cy + ballR * 0.75, ballR * 1.05, ballR * 0.3, 0, 0, Math.PI * 2); g.fill();
    // rope: one quad per segment, thickness from conserved volume, windowpane when thin
    const nodeR = (i) => { const a = i > 0 && i - 1 !== torn ? rad(i - 1) : null, b = i < M && i !== torn ? rad(i) : null; return a == null ? b : b == null ? a : (a + b) / 2; };
    const yOf = (i) => cy + Math.sin(i * 1.7 + 0.6) * R10 * 0.04;
    const pieces = torn >= 0 ? [[0, torn], [torn + 1, M]] : [[0, M]];
    const sr = (cyy, r) => { const gr = g.createLinearGradient(0, cyy - r, 0, cyy + r); gr.addColorStop(0, "#d6b88a"); gr.addColorStop(0.28, "#f6e9cf"); gr.addColorStop(0.55, "#eedcba"); gr.addColorStop(1, "#be9a68"); return gr; };
    for (const [a, b] of pieces) {
      if (b <= a) continue;
      g.beginPath();
      for (let i = a; i <= b; i++) { const r = nodeR(i) * (i === a && a > 0 ? 0.55 : i === b && b < M ? 0.55 : 1); i === a ? g.moveTo(x[i], yOf(i) - r) : g.lineTo(x[i], yOf(i) - r); }
      if (b < M) { const r = nodeR(b); g.lineTo(x[b] + 3, yOf(b) - r * 0.2); g.lineTo(x[b] - 1, yOf(b) + r * 0.1); g.lineTo(x[b] + 2, yOf(b) + r * 0.4); }
      for (let i = b; i >= a; i--) { const r = nodeR(i) * (i === a && a > 0 ? 0.55 : i === b && b < M ? 0.55 : 1); g.lineTo(x[i], yOf(i) + r); }
      if (a > 0) { const r = nodeR(a); g.lineTo(x[a] - 3, yOf(a) + r * 0.25); g.lineTo(x[a] + 1, yOf(a)); g.lineTo(x[a] - 2, yOf(a) - r * 0.35); }
      g.closePath(); g.fillStyle = sr(cy, R10 * 1.1); g.fill();
    }
    for (let i = 0; i < M; i++) {   // windowpane: thin dough lets the board through, gluten strands show
      if (i === torn) continue;
      const rm = rad(i), thin = clamp(1 - (rm - R10 * 0.3) / (R10 * 0.45), 0, 1);
      if (thin < 0.05) continue;
      const x0 = x[i], x1 = x[i + 1], r0 = nodeR(i), r1 = nodeR(i + 1), y0 = yOf(i), y1 = yOf(i + 1);
      g.fillStyle = light ? `rgba(253,252,249,${thin * 0.4})` : `rgba(28,28,25,${thin * 0.45})`;
      g.beginPath(); g.moveTo(x0, y0 - r0 * 0.8); g.lineTo(x1, y1 - r1 * 0.8); g.lineTo(x1, y1 + r1 * 0.8); g.lineTo(x0, y0 + r0 * 0.8); g.fill();
      g.strokeStyle = `rgba(255,248,230,${thin * 0.45})`; g.lineWidth = 0.6;
      for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x0, y0 + k * r0 * 0.33); g.lineTo(x1, y1 + k * r1 * 0.33 + Math.sin(i + k) * 0.6); g.stroke(); }
    }
    for (const p of specks) {
      if (p.i === torn) continue;
      const r = rad(p.i), xx = x[p.i] + (x[p.i + 1] - x[p.i]) * p.u, yy = cy + p.v * r * 0.8;
      g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.arc(xx, yy, p.r * clamp(r / R10, 0.5, 1), 0, Math.PI * 2); g.fill();
    }
    // the ball it comes from + the pinched lump you hold
    const ball = (cx, cyy, r) => {
      const gr = g.createRadialGradient(cx - r * 0.35, cyy - r * 0.4, r * 0.1, cx, cyy, r);
      gr.addColorStop(0, "#fbf1dc"); gr.addColorStop(0.6, "#ecd7ae"); gr.addColorStop(1, "#c9a26b");
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cyy, r, 0, Math.PI * 2); g.fill();
    };
    ball(ax, cy, ballR);
    g.fillStyle = "rgba(0,0,0,.16)"; g.beginPath(); g.ellipse(x[M] + 2, cy + R10 * 0.9, R10 * 0.95, R10 * 0.26, 0, 0, Math.PI * 2); g.fill();
    ball(x[M], cy, R10 * 1.05 * (held !== null ? 0.94 : 1));
    if (held !== null) { g.strokeStyle = "rgba(23,23,20,.25)"; g.lineWidth = 1; g.beginPath(); g.arc(x[M], cy, R10 * 0.45, 0.3, 2.6); g.stroke(); }
    thumb.style.transform = `translate(${x[M]}px, ${cy}px)`;
    readout.textContent = torn >= 0 ? "torn · re-forming" : `strain ${strain.toFixed(2)} · ${value.toFixed(1)}″`;
  };

  /* ---------- ui ---------- */
  const ui = () => {
    if (torn < 0) value = Math.round(xToInch(x[M]) * 2) / 2;
    if (value !== lastV) {
      lastV = value; const c = crust(value), txt = `${value % 1 ? value.toFixed(1) : value}″`;
      sizeEl.textContent = txt; if (torn < 0) pill.textContent = txt; crustEl.textContent = `${c.toFixed(1)} mm`; priceEl.textContent = `₹ ${price(value)}`;
      thumb.setAttribute("aria-valuenow", String(value)); thumb.setAttribute("aria-valuetext", `${value} inch, ${c.toFixed(1)} millimetre crust, ${price(value)} rupees`);
    }
  };

  let raf = 0, last = 0, visible = false, dead = false, rmTimer = 0;
  const tick = (now) => {
    raf = 0; if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.04, (now - (last || now)) / 1000); last = now;
    const n = Math.ceil(dt / (1 / 900)); let e = 0;
    for (let i = 0; i < n; i++) e = physics(dt / n);
    strain += (e - strain) * 0.3;
    ui(); draw();
    if (moving()) raf = requestAnimationFrame(tick); else { strain = 0; draw(); }
  };
  const kick = () => { if (RM) { draw(); ui(); return; } if (!raf && visible && !document.hidden && !dead) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // reduced motion: the rope is laid straight at the value; a tear is a still gap that closes after a beat
  const rmSet = (px) => {
    if (torn >= 0) return;
    if (px > x16 + s * 0.85) {
      lay(x16 + s * 0.5); torn = Math.floor(M * 0.55); for (let i = torn + 1; i <= M; i++) x[i] += 12; sfx("tear");
      say("Too thin: it tore past 16 inches. Back to 16."); pill.classList.add("is-torn"); pill.textContent = "tore"; ui(); draw();
      clearTimeout(rmTimer); rmTimer = setTimeout(() => { torn = -1; lay(x16); pill.classList.remove("is-torn"); lastV = -1; ui(); draw(); }, 900);
      return;
    }
    lay(clamp(px, x10, x16)); ui(); draw();
  };

  /* ---------- input ---------- */
  const local = (e) => e.clientX - board.getBoundingClientRect().left;
  on(board, "pointerdown", (e) => {
    if (e.button > 0) return;
    const px = local(e), near = Math.abs(px - x[M]) < Math.max(44, R10 * 2.2);
    ensureCtx();
    if (RM) { rmSet(px); if (near) { held = e.pointerId; board.setPointerCapture?.(e.pointerId); } return; }
    if (near) { held = e.pointerId; hand = px; glide = null; board.setPointerCapture?.(e.pointerId); board.classList.add("is-held"); e.preventDefault(); }
    else if (px > x10 - 20) { glide = clamp(px, x10, x16); hand = x[M]; }
    thumb.focus({ preventScroll: true }); kick();
  });
  on(board, "pointermove", (e) => {
    if (held !== e.pointerId) return;
    if (RM) { rmSet(local(e)); return; }
    hand = local(e); kick();
  });
  const up = (e) => { if (held !== e.pointerId) return; held = null; board.classList.remove("is-held"); if (!RM) { hand = x[M]; kick(); } };
  on(board, "pointerup", up); on(board, "pointercancel", up);
  const goTo = (inch) => { const px = inchToX(clamp(inch, IN_MIN, IN_MAX)); if (RM) { rmSet(px); return; } hand = x[M]; glide = px; kick(); };
  on(thumb, "keydown", (e) => {
    const k = e.key; let d = 0;
    if (k === "ArrowRight" || k === "ArrowUp") d = 0.5; else if (k === "ArrowLeft" || k === "ArrowDown") d = -0.5;
    else if (k === "PageUp") d = 1; else if (k === "PageDown") d = -1;
    else if (k === "Home") { e.preventDefault(); goTo(IN_MIN); return; } else if (k === "End") { e.preventDefault(); goTo(IN_MAX); return; }
    else return;
    e.preventDefault(); ensureCtx();
    if (d > 0 && value >= IN_MAX && torn < 0) {   // tugging past the limit: the third quick tug tears it
      tugN = performance.now() - tugT < 1400 ? tugN + 1 : 1; tugT = performance.now();
      if (RM) { if (tugN >= 3) rmSet(x16 + s); else say(`Tug ${tugN}: the dough resists. Once more and it may tear.`); return; }
      hand = x[M]; glide = x16 + s * (tugN >= 3 ? 1.05 : 0.32 * tugN);
      say(tugN >= 3 ? "Tugging hard…" : `Tug ${tugN}: the dough resists.`); kick(); return;
    }
    goTo(value + d);
  });
  const ensureCtx = () => { if (soundOn && ac && ac.state === "suspended") ac.resume(); };
  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn && !ac) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ac = new AC(); else { soundOn = false; soundLabel.textContent = "No audio"; return; } }
    if (soundOn) ac.resume?.();
    soundBtn.setAttribute("aria-checked", String(soundOn)); soundLabel.textContent = soundOn ? "Sound on" : "Sound off";
  });
  on(addBtn, "click", () => { say(`Added a ${value} inch Napoletana, ${crust(value).toFixed(1)} millimetre crust, ${price(value)} rupees.`); addBtn.textContent = "Added ✓"; clearTimeout(addT); addT = setTimeout(() => { addBtn.textContent = "Add to order"; }, 1600); });
  let addT = 0;

  const ro = new ResizeObserver(layout); ro.observe(board);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); }); io.observe(board);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  const mo = new MutationObserver(() => { light = document.documentElement.dataset.theme === "light"; draw(); }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  layout();
  host.doughSize = { get: () => value, set: goTo };

  return () => {
    dead = true; stop(); clearTimeout(rmTimer); clearTimeout(addT); offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); mo.disconnect();
    try { ac?.close(); } catch (_) {}
    delete host.doughSize;
  };
}
