import { clamp, reduced } from "../../js/core.js";

// Seismograph Activity: a heartbeat monitor drawn by a stylus on a rotating paper drum.
// The pen is a damped mass on a spring (7 Hz, ζ 0.22) driven by "ground motion": a quiet hum (two slow sines plus an
// Ornstein–Uhlenbeck microseism) and, for every event, a P-wave burst followed by a larger S-wave coda. The pen swings
// on an arm from a pivot, so its tip draws true arcs; ink is thinner where the pen moves fast. The paper is wrapped
// on a cylinder, so time lines crowd toward the drum's edges and the shading follows cos φ. A clock relay nudges the
// pen every 10 s, like the timing marks on a real seismogram. Hover/drag/arrow keys scrub back and read timestamps.

const STEP = 1 / 240;          // physics step (s)
const SAMPLE_EVERY = 4;        // ink sample every 4 steps = 60 Hz
const CAP = 2048;              // ring buffer of ink samples
const PHI_MAX = 1.1;           // visible half-angle of the drum (rad)
const K = (2 * Math.PI * 7) ** 2;
const C = 2 * 0.22 * Math.sqrt(K);
const INK = "#1d1c19";

const pad2 = (n) => String(n).padStart(2, "0");
const clock = (ms, tenths) => { const d = new Date(ms); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}${tenths ? "." + Math.floor(d.getMilliseconds() / 100) : ""}`; };
const randn = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.22;

export default function mount(root) {
  const host = root.querySelector(".ma-seismograph-activity");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const card = q("[data-sg-card]"), drum = q("[data-sg-drum]"), canvas = q(".sg-canvas"), table = q("[data-sg-table]");
  const tip = q("[data-sg-tip]"), tipTime = q("[data-sg-tip-time]"), tipAmp = q("[data-sg-tip-amp]");
  const bigEl = q("[data-sg-big]"), eventsEl = q("[data-sg-events]"), peakEl = q("[data-sg-peak]"), uptimeEl = q("[data-sg-uptime]"), clockEl = q("[data-sg-clock]"), live = q("[data-sg-live]");
  const ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
  if (!drum || !ctx) return () => {};

  const RM = reduced();
  const coarse = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  if (uptimeEl && host.dataset.uptime) uptimeEl.textContent = host.dataset.uptime + "%";

  /* ---------- geometry ---------- */
  let W = 600, H = 250, dpr = 1, cx = 300, R = 340, v = 30, visSec = 16, midY = 125, A = 90, Px = 570, L = 150;
  let shade = null;        // cached cylinder shading
  let base = null;         // cached paper + value grid
  const layout = () => {
    const r = drum.getBoundingClientRect();
    W = Math.max(200, r.width); H = Math.max(120, r.height);
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    cx = W / 2; R = cx / Math.sin(PHI_MAX);
    visSec = clamp(W / 42, 8, 18);
    v = (2 * PHI_MAX * R) / visSec;
    midY = H / 2 + 6; A = H / 2 - 34;
    Px = W - 30; L = Math.max(A * 1.55, Math.min(W * 0.36, A * 2.4));
    base = paintBase(); shade = paintShade();
    [tipX, tipY] = tipFor(y);
    draw();
  };
  const offscreen = () => { const c = document.createElement("canvas"); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); return [c, g]; };
  const paintBase = () => {
    const [c, g] = offscreen();
    g.fillStyle = "#efe9d8"; g.fillRect(0, 0, W, H);
    // paper fibre
    g.globalAlpha = 0.05; g.fillStyle = "#6b5f45";
    for (let i = 0; i < W * H / 260; i++) g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 2.4, 0.6);
    g.globalAlpha = 1;
    // value grid: straight, the drum axis is vertical
    for (let i = -5; i <= 5; i++) {
      const y = midY - (i / 5) * A;
      g.strokeStyle = i === 0 ? "rgba(29,28,25,.28)" : i % 5 === 0 ? "rgba(29,28,25,.2)" : "rgba(29,28,25,.09)";
      g.lineWidth = 1; g.beginPath(); g.moveTo(0, Math.round(y) + 0.5); g.lineTo(W, Math.round(y) + 0.5); g.stroke();
    }
    return c;
  };
  const paintShade = () => {
    const [c, g] = offscreen();
    const gr = g.createLinearGradient(0, 0, W, 0);
    for (let i = 0; i <= 16; i++) { const x = i / 16, phi = (x * 2 - 1) * PHI_MAX, lum = Math.cos(phi); gr.addColorStop(x, `rgba(30,24,12,${(0.62 * (1 - lum) ** 1.4).toFixed(3)})`); }
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const hl = g.createLinearGradient(0, 0, W, 0);
    hl.addColorStop(0.3, "rgba(255,255,255,0)"); hl.addColorStop(0.42, "rgba(255,255,255,.22)"); hl.addColorStop(0.5, "rgba(255,255,255,0)");
    g.fillStyle = hl; g.fillRect(0, 0, W, H);
    // drum flanges
    const fl = (y0, y1, up) => { const gg = g.createLinearGradient(0, y0, 0, y1); gg.addColorStop(0, up ? "#2b2a25" : "#6d6a5f"); gg.addColorStop(1, up ? "#6d6a5f" : "#2b2a25"); g.fillStyle = gg; g.fillRect(0, y0, W, y1 - y0); };
    fl(0, 7, true); fl(H - 7, H, false);
    return c;
  };
  const project = (a) => { const phi = ((a - rot) * v) / R; return phi < -PHI_MAX || phi > PHI_MAX ? null : cx + R * Math.sin(phi); };

  /* ---------- simulation state ---------- */
  let simT = 0, rot = 0, y = 0, vy = 0, ou = 0, sub = 0;
  let wallBase = Date.now() - 0;                 // wall clock of paper-second 0
  const ringA = new Float32Array(CAP), ringY = new Float32Array(CAP);
  let start = 0, count = 0;
  const events = [];                             // active ground motions
  const marks = [];                              // recorded spikes: { a, mag, wall }
  let tipX = 0, tipY = 0;

  const groundAt = (t) => {
    let g = 0.024 * Math.sin(2 * Math.PI * 0.7 * t) + 0.014 * Math.sin(2 * Math.PI * 1.9 * t + 1.3) + ou;
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i], dt = t - e.t0;
      if (dt < 0) continue;
      if (dt > 5) { events.splice(i, 1); continue; }
      g += e.amp * 0.32 * Math.exp(-dt / 0.22) * Math.sin(2 * Math.PI * 12 * dt);                       // P: quick, sharp
      const ds = dt - 0.16;
      if (ds > 0) g += e.amp * Math.exp(-ds / e.tau) * (Math.sin(2 * Math.PI * 4.6 * ds + e.ph) + 0.45 * Math.sin(2 * Math.PI * 8.3 * ds)); // S + coda
    }
    return g;
  };
  const tipFor = (yy) => { const dy = clamp(yy * A, -L * 0.94, L * 0.94); return [Px - Math.sqrt(L * L - dy * dy), midY - dy]; };
  const record = () => {
    const mark = rot % 10 < 0.22 ? 0.05 : 0;      // clock relay timing mark
    const [tx] = tipFor(y);
    const a = rot + (R * Math.asin(clamp((tx - cx) / R, -1, 1))) / v;
    const i = (start + count) % CAP;
    ringA[i] = a; ringY[i] = y + mark;
    if (count < CAP) count++; else start = (start + 1) % CAP;
  };
  const step = (h) => {
    simT += h; rot += h;
    ou += -ou * 1.6 * h + 0.03 * Math.sqrt(h) * randn();
    const g = groundAt(simT);
    vy += (-K * (y - g) - C * vy) * h;
    y += vy * h;
    if (y > 1.12) { y = 1.12; vy *= -0.3; } else if (y < -1.12) { y = -1.12; vy *= -0.3; } // the pen hits its stops
    if (++sub % SAMPLE_EVERY === 0) record();
  };
  const simulate = (secs) => { const n = Math.round(secs / STEP); for (let i = 0; i < n; i++) step(STEP); };

  /* ---------- events ---------- */
  let lastSay = -Infinity;
  const say = (msg) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = msg; }, 30); };
  const push = (value, { quiet = false } = {}) => {
    const mag = clamp(+value || 0, 0, 1);
    if (!mag) return;
    events.push({ t0: simT, amp: mag * 0.42, tau: 0.45 + mag * 0.55, ph: Math.random() * 6.28 });
    vy += mag * 9;
    const [tx] = tipFor(y);
    const a = rot + (R * Math.asin(clamp((tx - cx) / R, -1, 1))) / v;
    const wall = wallBase + a * 1000;
    marks.push({ a, mag, wall });
    while (marks.length && marks[0].a < rot - visSec * 4) marks.shift();
    host.dispatchEvent(new CustomEvent("sg:event", { bubbles: true, detail: { value: mag, time: wall } }));
    if (!quiet && mag >= 0.3 && performance.now() - lastSay > 1800) { lastSay = performance.now(); say(`Spike ${mag.toFixed(2)} at ${clock(wall)}.`); }
    stats(true);
    kick();
  };

  /* ---------- drawing ---------- */
  let scrub = null;              // { x } (pointer, screen-anchored) or { a } (keyboard, paper-anchored)
  const sampleAt = (a) => {
    if (!count) return -1;
    let lo = 0, hi = count - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (ringA[(start + m) % CAP] < a) lo = m + 1; else hi = m; }
    return (start + lo) % CAP;
  };
  const strokeBuckets = [[], [], []];
  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(base, 0, 0, W, H);
    // time lines: rotate with the paper, crowd toward the edges
    const aMin = rot - (PHI_MAX * R) / v, aMax = rot + (PHI_MAX * R) / v;
    ctx.lineWidth = 1;
    ctx.font = `500 9.5px "Geist Mono", ui-monospace, monospace`;
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (let k = Math.ceil(aMin); k <= aMax; k++) {
      const x = project(k); if (x === null) continue;
      const major = k % 5 === 0;
      ctx.strokeStyle = major ? "rgba(29,28,25,.24)" : "rgba(29,28,25,.09)";
      ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, 12); ctx.lineTo(Math.round(x) + 0.5, H - 12); ctx.stroke();
      if (major) {
        const sx = Math.cos(((k - rot) * v) / R);
        if (sx > 0.45) { ctx.save(); ctx.translate(x, 13); ctx.scale(sx, 1); ctx.fillStyle = "rgba(29,28,25,.55)"; ctx.fillText(clock(wallBase + k * 1000), 0, 0); ctx.restore(); }
      }
    }
    // ink
    strokeBuckets[0].length = strokeBuckets[1].length = strokeBuckets[2].length = 0;
    ctx.beginPath();
    let px = null, py = 0, started = false;
    for (let n = 0; n < count; n++) {
      const i = (start + n) % CAP, x = project(ringA[i]);
      if (x === null) { px = null; continue; }
      const yy = midY - ringY[i] * A;
      if (px !== null) {
        const sp = Math.abs(yy - py) / Math.max(0.3, Math.abs(x - px));
        strokeBuckets[sp < 1.2 ? 0 : sp < 5 ? 1 : 2].push(px, py, x, yy);
        ctx.lineTo(x, yy);
      } else { ctx.moveTo(x, yy); started = true; }
      px = x; py = yy;
    }
    if (started && px !== null) { strokeBuckets[0].push(px, py, tipX, tipY); ctx.lineTo(tipX, tipY); }
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(29,28,25,.13)"; ctx.lineWidth = 3.4; ctx.stroke();         // bleed into the fibre
    const widths = [1.7, 1.15, 0.7], alphas = [0.92, 0.85, 0.72];
    for (let b = 0; b < 3; b++) {
      const s = strokeBuckets[b]; if (!s.length) continue;
      ctx.beginPath();
      for (let j = 0; j < s.length; j += 4) { ctx.moveTo(s[j], s[j + 1]); ctx.lineTo(s[j + 2], s[j + 3]); }
      ctx.strokeStyle = `rgba(29,28,25,${alphas[b]})`; ctx.lineWidth = widths[b]; ctx.stroke();
    }
    // spike flags
    ctx.font = `600 9.5px "Geist Mono", ui-monospace, monospace`; ctx.textBaseline = "middle";
    const drawn = [];
    for (const m of marks.filter((mm) => mm.mag >= 0.3).sort((p, q) => q.mag - p.mag)) {
      const x = project(m.a); if (x === null || drawn.some((d) => Math.abs(d - x) < 34)) continue;
      drawn.push(x);
      const sx = Math.cos(((m.a - rot) * v) / R); if (sx < 0.5) continue;
      const label = m.mag.toFixed(2), w = 30 * sx, yTop = H - 30;
      ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, yTop, w, 15, 7) : ctx.rect(x - w / 2, yTop, w, 15); ctx.fill();
      ctx.save(); ctx.translate(x, yTop + 8); ctx.scale(sx, 1); ctx.fillStyle = INK; ctx.fillText(label, 0, 0); ctx.restore();
      ctx.strokeStyle = "rgba(29,28,25,.5)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, yTop); ctx.lineTo(x, yTop - 7); ctx.stroke();
    }
    // scrub hairline
    let sxPos = null, sIdx = -1;
    if (scrub) {
      if (scrub.a !== undefined) { sxPos = project(scrub.a); sIdx = sampleAt(scrub.a); }
      else { sxPos = scrub.x; const phi = Math.asin(clamp((scrub.x - cx) / R, -1, 1)); sIdx = sampleAt(rot + (phi * R) / v); }
      if (sxPos !== null && sIdx >= 0 && project(ringA[sIdx]) !== null) {
        const yy = midY - ringY[sIdx] * A;
        ctx.setLineDash([3, 3]); ctx.strokeStyle = "rgba(29,28,25,.55)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(Math.round(sxPos) + 0.5, 10); ctx.lineTo(Math.round(sxPos) + 0.5, H - 10); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = "#d0ff41"; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sxPos, yy, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else sIdx = -1;
    }
    ctx.drawImage(shade, 0, 0, W, H);
    // the pen arm: shadow, arm, pivot, tip
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(20,16,8,.18)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(Px + 3, midY + 6); ctx.lineTo(tipX + 3, tipY + 6); ctx.stroke();
    const armG = ctx.createLinearGradient(0, midY - 3, 0, midY + 3); armG.addColorStop(0, "#d9d6cb"); armG.addColorStop(0.5, "#8a877c"); armG.addColorStop(1, "#4a4840");
    ctx.strokeStyle = armG; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(Px, midY); ctx.lineTo(tipX, tipY); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(tipX, tipY, 2.6, 0, Math.PI * 2); ctx.fill();
    const pg = ctx.createRadialGradient(Px - 3, midY - 3, 1, Px, midY, 12); pg.addColorStop(0, "#f2f0e6"); pg.addColorStop(0.55, "#9b988c"); pg.addColorStop(1, "#3a3934");
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(Px, midY, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(23,23,20,.6)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(Px - 5, midY - 3); ctx.lineTo(Px + 5, midY + 3); ctx.stroke();
    return sIdx;
  };

  /* ---------- readouts ---------- */
  let lastWord = "", lastStats = 0, lastAgo = -1;
  const WORDS = { quiet: "All <em>quiet.</em>", tremor: "A <em>tremor.</em>", shaking: "It’s <em>shaking.</em>" };
  const stats = (force) => {
    const now = performance.now();
    if (!force && now - lastStats < 250) return;
    lastStats = now;
    let peak = 0;
    for (let n = Math.max(0, count - 240); n < count; n++) peak = Math.max(peak, Math.abs(ringY[(start + n) % CAP]));
    const word = peak > 0.42 ? "shaking" : peak > 0.16 ? "tremor" : "quiet";
    if (word !== lastWord) { lastWord = word; bigEl.innerHTML = WORDS[word]; bigEl.classList.toggle("is-loud", word === "shaking"); }
    const recent = marks.filter((m) => m.a > rot - 60);
    eventsEl.textContent = pad2(recent.length);
    const top = recent.reduce((b, m) => (!b || m.mag > b.mag ? m : b), null);
    peakEl.textContent = top ? `${top.mag.toFixed(2)} · ${clock(top.wall).slice(0, 5)}` : "—";
    if (clockEl) clockEl.textContent = `live · ${clock(wallBase + rot * 1000)}`;
  };

  const showTip = (sIdx) => {
    if (sIdx < 0 || !scrub) { tip.hidden = true; return; }
    const a = ringA[sIdx], amp = Math.abs(ringY[sIdx]);
    const near = marks.find((m) => Math.abs(m.a - a) < 1.2 && m.mag >= 0.3);
    tipTime.textContent = clock(wallBase + a * 1000, true);
    tipAmp.textContent = near ? `spike ${near.mag.toFixed(2)}` : `amp ${amp.toFixed(2)} · ${amp > 0.16 ? "busy" : "quiet"}`;
    tip.classList.toggle("is-spike", !!near);
    tip.hidden = false;
    const x = scrub.a !== undefined ? project(scrub.a) : scrub.x;
    if (x === null) { tip.hidden = true; return; }
    const tw = tip.offsetWidth || 110;
    const left = x + 12 + tw > W - 8 ? x - 12 - tw : x + 12;
    tip.style.transform = `translate3d(${clamp(left, 8, W - tw - 8).toFixed(1)}px, 0, 0)`;
    const ago = Math.max(0, Math.round(rot - a));
    if (ago !== lastAgo) {
      lastAgo = ago;
      drum.setAttribute("aria-valuenow", String(Math.min(ago, Math.round(visSec))));
      drum.setAttribute("aria-valuetext", `${clock(wallBase + a * 1000)}, ${near ? "spike " + near.mag.toFixed(2) : "amplitude " + amp.toFixed(2)}`);
    }
  };

  const frame = () => {
    [tipX, tipY] = tipFor(y);
    const s = draw();
    showTip(s);
    stats(false);
  };

  /* ---------- loop ---------- */
  let raf = 0, last = 0, acc = 0, visible = true, odd = false, rmTimer = 0, hiddenAt = 0;
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.1, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    odd = !odd;
    if (!coarse || odd) frame();            // ~30 fps paint on phones, physics stays at 240 Hz
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const rmTick = () => { rmTimer = 0; simulate(1); frame(); if (visible && !document.hidden) rmTimer = later(rmTick, 1000); };
  const kick = () => {
    if (!visible || document.hidden) return;
    if (RM) { if (!rmTimer) { frame(); rmTimer = later(rmTick, 1000); } return; }
    if (raf) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };
  const pause = () => { if (!hiddenAt) hiddenAt = performance.now(); cancelAnimationFrame(raf); raf = 0; if (rmTimer) { clearTimeout(rmTimer); timers.delete(rmTimer); rmTimer = 0; } };
  const resume = () => {
    if (hiddenAt) {
      // catch the paper up (hum only), keep the wall clock honest beyond the drum's memory
      const gap = (performance.now() - hiddenAt) / 1000;
      const sim = Math.min(gap, visSec);
      simulate(sim);
      wallBase += (gap - sim) * 1000;
      hiddenAt = 0;
    }
    kick();
  };

  /* ---------- input ---------- */
  const knock = (e) => {
    const r = table.getBoundingClientRect();
    const pointer = e && e.detail > 0 && e.clientX;
    const mag = pointer ? clamp(0.5 + Math.random() * 0.4, 0, 1) : 0.7;
    push(mag);
    if (!RM) {
      const ring = document.createElement("span"); ring.className = "sg-ring";
      ring.style.left = (pointer ? e.clientX - r.left : r.width / 2) + "px"; ring.style.top = (pointer ? e.clientY - r.top : r.height / 2) + "px";
      table.append(ring); later(() => ring.remove(), 760);
      card.animate && card.animate([{ transform: "translate(0,0)" }, { transform: "translate(-1.5px,1px)" }, { transform: "translate(1.2px,-.6px)" }, { transform: "translate(-.5px,.3px)" }, { transform: "translate(0,0)" }], { duration: 260, easing: "ease-out" });
    }
  };
  on(table, "click", knock);

  const localX = (e) => e.clientX - drum.getBoundingClientRect().left;
  let hideTimer = 0;
  const setScrub = (s) => { scrub = s; clearTimeout(hideTimer); timers.delete(hideTimer); if (RM || !raf) frame(); };
  on(drum, "pointermove", (e) => { if (e.pointerType === "mouse" || e.buttons) setScrub({ x: localX(e) }); });
  on(drum, "pointerdown", (e) => { setScrub({ x: localX(e) }); });
  on(drum, "pointerleave", (e) => { if (e.pointerType === "mouse") setScrub(null); });
  on(drum, "pointerup", (e) => { if (e.pointerType !== "mouse") hideTimer = later(() => setScrub(null), 1400); });
  on(drum, "pointercancel", () => setScrub(null));
  on(drum, "keydown", (e) => {
    const cur = scrub && scrub.a !== undefined ? scrub.a : rot - 0.5;
    let a = null;
    switch (e.key) {
      case "ArrowLeft": case "ArrowDown": a = cur - (e.shiftKey ? 5 : 1); break;
      case "ArrowRight": case "ArrowUp": a = cur + (e.shiftKey ? 5 : 1); break;
      case "PageDown": a = cur - 5; break;
      case "PageUp": a = cur + 5; break;
      case "Home": a = rot - visSec * 0.9; break;
      case "End": a = rot - 0.5; break;
      case "Escape": setScrub(null); return;
      case " ": case "Enter": e.preventDefault(); push(0.7); return;
      default: return;
    }
    e.preventDefault();
    setScrub({ a: clamp(a, rot - visSec * 0.95, rot - 0.2) });
  });
  on(drum, "focus", () => { if (!scrub) setScrub({ a: rot - 0.5 }); });
  on(drum, "blur", () => { if (scrub && scrub.a !== undefined) setScrub(null); });
  const onPush = (e) => push(e.detail && typeof e.detail === "object" ? e.detail.value : e.detail);
  on(host, "sg:push", onPush);
  host.seismograph = { push: (value) => push(value) };

  // simulated traffic: small requests now and then (data-traffic="off" to feed it only from your own push())
  let trafficTimer = 0;
  const traffic = () => {
    if (visible && !document.hidden) push(0.07 + Math.random() * 0.16, { quiet: true });
    trafficTimer = later(traffic, 3500 + Math.random() * 5500);
  };

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(layout);
  ro.observe(drum);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) resume(); else pause(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) pause(); else if (visible) resume(); });

  layout();
  // warm the drum with recent history so it never starts blank
  wallBase = Date.now() - visSec * 1000;
  const warm = [[0.3, 0.12], [0.55, 0.2], [0.7, 0.52], [0.86, 0.1]];
  let tw = 0;
  for (const [at, mag] of warm) { simulate(at * visSec - tw); tw = at * visSec; push(mag, { quiet: true }); }
  simulate(visSec - tw);
  frame();
  if (host.dataset.traffic !== "off") trafficTimer = later(traffic, 2500);
  kick();

  return () => {
    offs.forEach((f) => f());
    timers.forEach(clearTimeout); timers.clear();
    cancelAnimationFrame(raf); raf = 0;
    ro.disconnect(); io.disconnect();
    delete host.seismograph;
    table.querySelectorAll(".sg-ring").forEach((n) => n.remove());
    tip.hidden = true;
  };
}
