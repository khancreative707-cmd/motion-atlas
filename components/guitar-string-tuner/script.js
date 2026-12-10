import { clamp, reduced } from "../../js/core.js";

// Guitar String Tuner — settings as strings; tension is the value.
// Each string is the 1D wave equation y_tt = c²·y_xx − γ·y_t (+ a velocity-Laplacian term that damps high harmonics
// harder), N nodes, fixed at nut and bridge, leapfrog finite differences with substeps keeping c·dt/dx ≤ 0.9.
// Pitch: value 0–100 spans 24 semitones from G2; c ∝ f ∝ √T. The visible frequency is the real one ÷ 40 so the
// standing wave can be seen. A pull holds a triangle (so release excites the harmonics), a sweep across strings strums.
// The tuner reads the selected string only while it rings: cents from the recommended note, needle = damped spring.

const N = 72, DAMP = 0.85, HDAMP = 0.0009, SPAN = 24, F0 = 98, VIS = 40;
const W = 760, NUT = 124, BRIDGE = 700;
const NAMES = [["Alert", "volume"], ["Haptic", "strength"], ["Screen", "glow"], ["Snooze", "length"]];
const NOTE = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const freq = (v) => F0 * Math.pow(2, ((v / 100) * SPAN) / 12);
const noteOf = (f) => { const m = 69 + 12 * Math.log2(f / 440), r = Math.round(m); return `${NOTE[((r % 12) + 12) % 12]}${Math.floor(r / 12) - 1}`; };
const centsBetween = (f, t) => 1200 * Math.log2(f / t);

function makeSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const out = ctx.createGain(); out.gain.value = 0.3; out.connect(ctx.destination);
  return {
    ctx,
    pluck(f, amp) { // Karplus–Strong at the string's real pitch
      const sr = ctx.sampleRate, len = Math.max(2, Math.round(sr / f)), dur = 2.2, buf = ctx.createBuffer(1, Math.round(sr * dur), sr), d = buf.getChannelData(0);
      const ring = new Float32Array(len); for (let i = 0; i < len; i++) ring[i] = (Math.random() * 2 - 1) * amp;
      let p = 0; for (let i = 0; i < d.length; i++) { const nx = (p + 1) % len; const v = 0.996 * 0.5 * (ring[p] + ring[nx]); d[i] = ring[p]; ring[p] = v; p = nx; }
      const s = ctx.createBufferSource(); s.buffer = buf; s.connect(out); s.start();
    },
    close() { ctx.close().catch(() => {}); },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-guitar-string-tuner");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const neck = q("[data-gs-neck]"), canvas = q("[data-gs-canvas]"), pegsEl = q("[data-gs-pegs]"), tagsEl = q("[data-gs-tags]");
  const nameEl = q("[data-gs-name]"), valEl = q("[data-gs-val]"), recEl = q("[data-gs-rec]"), noteEl = q("[data-gs-note]"), centsEl = q("[data-gs-cents]"), metaEl = q("[data-gs-meta]");
  const needle = q("[data-gs-needle]"), scaleG = q("[data-gs-scale]"), tuneBtn = q("[data-gs-tune]"), soundBtn = q("[data-gs-sound]"), soundLabel = q("[data-gs-sound-label]"), live = q("[data-gs-live]");
  const g = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const vals = (host.dataset.values || "38,62,80,20").split(",").map((x) => clamp(parseFloat(x) || 0, 0, 100));
  const tgts = (host.dataset.targets || "58,46,72,33").split(",").map((x) => clamp(parseFloat(x) || 50, 0, 100));

  /* ---------- tuner scale ---------- */
  const NS = "http://www.w3.org/2000/svg";
  const mk = (tag, a) => { const n = document.createElementNS(NS, tag); for (const k in a) n.setAttribute(k, a[k]); scaleG.append(n); return n; };
  const pol = (r, deg) => { const t = (deg * Math.PI) / 180; return [110 + r * Math.sin(t), 118 - r * Math.cos(t)]; };
  { const [x0, y0] = pol(98, -8), [x1, y1] = pol(98, 8); mk("path", { class: "gs-zone", d: `M${x0} ${y0} A98 98 0 0 1 ${x1} ${y1}` }); }
  for (let c = -50; c <= 50; c += 5) { const a = (c / 50) * 50, [x0, y0] = pol(c % 25 ? 90 : 86, a), [x1, y1] = pol(96, a); mk("line", { class: "gs-tick" + (c % 25 ? "" : " is-major"), x1: x0, y1: y0, x2: x1, y2: y1 }); }
  [["♭", -50], ["0", 0], ["♯", 50]].forEach(([t, c]) => { const [x, y] = pol(108, (c / 50) * 50); const n = mk("text", { x, y: y + 3, "text-anchor": "middle" }); n.textContent = t; });

  /* ---------- strings ---------- */
  const strings = vals.map((v, i) => ({
    i, v, target: tgts[i] ?? 50, peg: v, pegV: 0, tuning: false,
    y: new Float32Array(N + 1), yo: new Float32Array(N + 1), held: -1, holdAmp: 0, energy: 0, gauge: [2.6, 2.1, 1.6, 1.2][i] || 1.4,
    pegEl: null, tagEl: null,
  }));
  strings.forEach((st, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "gs-peg"; b.setAttribute("role", "slider");
    b.setAttribute("aria-valuemin", "0"); b.setAttribute("aria-valuemax", "100"); b.setAttribute("aria-label", `${NAMES[i].join(" ")} peg`);
    b.innerHTML = "<i></i>"; pegsEl.append(b); st.pegEl = b;
    const t = document.createElement("span"); tagsEl.append(t); st.tagEl = t;
  });
  let sel = 0;
  const rowY = (i) => 0.2 + i * 0.2;
  strings.forEach((st, i) => { st.pegEl.style.top = `${rowY(i) * 100}%`; st.tagEl.style.top = `${rowY(i) * 100}%`; });

  /* ---------- canvas layers ---------- */
  let S = 1, LH = 260, board = null;
  function buildBoard() {
    const c = document.createElement("canvas"); c.width = Math.round(W * S); c.height = Math.round(LH * S);
    const b = c.getContext("2d"); b.scale(S, S);
    // headstock + rosewood board
    const hs = b.createLinearGradient(0, 0, 0, LH); hs.addColorStop(0, "#2b2723"); hs.addColorStop(1, "#1a1715"); b.fillStyle = hs; b.fillRect(0, 0, NUT, LH);
    const fb = b.createLinearGradient(0, 0, 0, LH); fb.addColorStop(0, "#2a1d16"); fb.addColorStop(0.5, "#33241b"); fb.addColorStop(1, "#24180f"); b.fillStyle = fb; b.fillRect(NUT, 0, BRIDGE - NUT, LH);
    let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let k = 0; k < 90; k++) { b.strokeStyle = `rgba(0,0,0,${0.08 + rnd() * 0.1})`; b.lineWidth = 0.6 + rnd(); const y = rnd() * LH; b.beginPath(); b.moveTo(NUT, y); b.bezierCurveTo(NUT + 200, y + (rnd() - 0.5) * 8, BRIDGE - 200, y + (rnd() - 0.5) * 8, BRIDGE, y + (rnd() - 0.5) * 6); b.stroke(); }
    // frets on a 12-TET scale of the full length (decorative), inlays
    const Lfull = (BRIDGE - NUT) * 1.9;
    let lastX = NUT;
    for (let n = 1; n <= 12; n++) {
      const x = NUT + Lfull * (1 - Math.pow(2, -n / 12)); if (x > BRIDGE - 10) break;
      const fg = b.createLinearGradient(x - 2, 0, x + 2, 0); fg.addColorStop(0, "#6e6b61"); fg.addColorStop(0.5, "#e9e6dc"); fg.addColorStop(1, "#6e6b61");
      b.fillStyle = fg; b.fillRect(x - 1.6, 0, 3.2, LH);
      if ([3, 5, 7, 9].includes(n)) { b.fillStyle = "rgba(242,241,234,.55)"; b.beginPath(); b.arc((x + lastX) / 2, LH / 2, 5, 0, Math.PI * 2); b.fill(); }
      if (n === 12) { b.fillStyle = "rgba(242,241,234,.55)"; [0.3, 0.7].forEach((f) => { b.beginPath(); b.arc((x + lastX) / 2, LH * f, 5, 0, Math.PI * 2); b.fill(); }); }
      lastX = x;
    }
    // nut + bridge saddle
    b.fillStyle = "#e8e3d3"; b.fillRect(NUT - 6, 0, 7, LH);
    b.fillStyle = "#1e1c19"; b.fillRect(BRIDGE, 0, W - BRIDGE, LH);
    b.fillStyle = "#e8e3d3"; b.fillRect(BRIDGE - 1, LH * 0.08, 6, LH * 0.84);
    // edge shading
    const sh = b.createLinearGradient(0, 0, 0, LH); sh.addColorStop(0, "rgba(0,0,0,.45)"); sh.addColorStop(0.12, "rgba(0,0,0,0)"); sh.addColorStop(0.88, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.5)");
    b.fillStyle = sh; b.fillRect(0, 0, W, LH);
    board = c;
  }
  function resize() {
    const w = neck.clientWidth, h = neck.clientHeight; if (!w || !h) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    S = canvas.width / W; LH = (h / w) * W; buildBoard(); draw();
  }
  const amp = () => LH * 0.085;   // full-scale displacement in px
  function draw() {
    if (!board) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(board, 0, 0);
    g.setTransform(S, 0, 0, S, 0, 0);
    const A = amp(), dx = (BRIDGE - NUT) / N;
    strings.forEach((st, i) => {
      const y0 = LH * rowY(i);
      // headstock run to the peg (from nut to peg post)
      g.strokeStyle = "rgba(200,190,160,.55)"; g.lineWidth = st.gauge * 0.8; g.beginPath(); g.moveTo(NUT - 6, y0); g.lineTo(NUT * 0.5, y0); g.stroke();
      // shadow
      g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = st.gauge + 1;
      g.beginPath(); g.moveTo(NUT, y0 + 4); for (let k = 1; k <= N; k++) g.lineTo(NUT + k * dx, y0 + 4 + (RM ? 0 : st.y[k] * A * 0.6)); g.stroke();
      // ghost of last position = cheap motion blur
      if (!RM && st.energy > 1e-5) { g.strokeStyle = "rgba(230,215,170,.18)"; g.lineWidth = st.gauge + 2; g.beginPath(); g.moveTo(NUT, y0); for (let k = 1; k <= N; k++) g.lineTo(NUT + k * dx, y0 + st.yo[k] * A); g.stroke(); }
      const wound = i < 2;
      g.strokeStyle = i === sel ? (wound ? "#e7cf95" : "#f4f2ea") : wound ? "#b89b62" : "#cfccc1"; g.lineWidth = st.gauge;
      g.beginPath(); g.moveTo(NUT, y0); for (let k = 1; k <= N; k++) g.lineTo(NUT + k * dx, y0 + (RM ? 0 : st.y[k] * A)); g.stroke();
      if (RM && st.flash > 0) { g.strokeStyle = `rgba(208,255,65,${st.flash})`; g.lineWidth = st.gauge + 2; g.beginPath(); g.moveTo(NUT, y0); g.lineTo(BRIDGE, y0); g.stroke(); }
    });
  }

  /* ---------- physics ---------- */
  function stepString(st, h) {
    const f = freq(st.v) / VIS, c = 2 * f;     // L = 1 → f1 = c / 2
    const dxn = 1 / N, r2 = (c * h / dxn) ** 2;
    const y = st.y, yo = st.yo, gd = DAMP * h;
    let e = 0;
    const nyArr = stepString.buf || (stepString.buf = new Float32Array(N + 1));
    for (let k = 1; k < N; k++) {
      const lap = y[k + 1] - 2 * y[k] + y[k - 1];
      const vl = (y[k + 1] - yo[k + 1]) - 2 * (y[k] - yo[k]) + (y[k - 1] - yo[k - 1]);
      nyArr[k] = (2 * y[k] - (1 - gd) * yo[k] + r2 * lap + HDAMP * N * vl) / (1 + gd);
    }
    if (st.held > 0) { // the finger holds a triangle: nodes follow it
      const p = st.held;
      for (let k = 1; k < N; k++) nyArr[k] = st.holdAmp * (k <= p ? k / p : (N - k) / (N - p));
    }
    for (let k = 1; k < N; k++) { yo[k] = y[k]; y[k] = nyArr[k]; e += y[k] * y[k] + (y[k] - yo[k]) ** 2 * 40; }
    st.energy = e / N;
  }
  function pluckAt(st, frac, a) {
    const p = clamp(Math.round(frac * N), 2, N - 2);
    for (let k = 1; k < N; k++) { const v = a * (k <= p ? k / p : (N - k) / (N - p)); st.y[k] = v; st.yo[k] = v; }
    st.energy = a * a * 0.4 + 1e-4; st.flash = 1; reading = true;
    if (sound) sound.pluck(freq(st.v), clamp(Math.abs(a), 0.15, 1));
    kick();
  }

  /* ---------- needle + readouts ---------- */
  let nA = -50, nV = 0, reading = false, readT = 0, sayT = 0, lastSaid = "";
  const say = (m) => { clearTimeout(sayT); sayT = setTimeout(() => { if (alive && m !== lastSaid) { lastSaid = m; live.textContent = m; } }, 500); };
  const centsOf = (st) => centsBetween(freq(st.v), freq(st.target));
  const inTune = (st) => Math.abs(centsOf(st)) < 6;
  function describe(st) { const c = centsOf(st); return Math.abs(c) < 6 ? "in tune" : `${Math.round(Math.abs(c))} cents ${c > 0 ? "sharp" : "flat"}`; }
  let shown = "";
  function readouts() {
    const st = strings[sel];
    const key = `${sel}|${Math.round(st.v)}|${reading}|${Math.round(centsOf(st))}`;
    if (key !== shown) {
      shown = key;
      nameEl.innerHTML = ""; nameEl.append(NAMES[sel][0] + " "); const em = document.createElement("em"); em.textContent = NAMES[sel][1]; nameEl.append(em);
      valEl.textContent = String(Math.round(st.v)); recEl.textContent = String(Math.round(st.target));
      noteEl.textContent = noteOf(freq(st.v));
      centsEl.textContent = reading ? describe(st) : "pluck to read";
      host.classList.toggle("is-intune", reading && inTune(st));
      strings.forEach((s2, i) => { s2.pegEl.classList.toggle("is-sel", i === sel); });
    }
    strings.forEach((s2, i) => {
      const t = `${Math.round(s2.v)}`; if (s2.tagEl.textContent !== t) s2.tagEl.textContent = t;
      s2.tagEl.classList.toggle("is-ok", inTune(s2));
      s2.pegEl.querySelector("i").style.setProperty("--r", `${(s2.v * 7.2).toFixed(1)}deg`);
      const vt = `${NAMES[i].join(" ")} ${Math.round(s2.v)}, ${noteOf(freq(s2.v))}, ${describe(s2)} (recommended ${Math.round(s2.target)})`;
      if (s2.pegEl.getAttribute("aria-valuetext") !== vt) { s2.pegEl.setAttribute("aria-valuenow", String(Math.round(s2.v))); s2.pegEl.setAttribute("aria-valuetext", vt); }
    });
    const ok = strings.filter(inTune).length; metaEl.textContent = `${ok} / ${strings.length} in tune`;
  }

  /* ---------- loop ---------- */
  let raf = 0, last = 0, visible = true, alive = true, sound = null;
  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    let busy = false;
    for (const st of strings) {
      // peg winding (Tune to recommended): spring on the value
      if (st.tuning) {
        if (RM) { st.v = st.target; st.tuning = false; }
        else { st.pegV += (90 * (st.target - st.v) - 2 * 0.9 * Math.sqrt(90) * st.pegV) * dt; st.v = clamp(st.v + st.pegV * dt, 0, 100); if (Math.abs(st.target - st.v) < 0.05 && Math.abs(st.pegV) < 0.2) { st.v = st.target; st.tuning = false; st.pegV = 0; if (st.i === sel) pluckAt(st, 0.22, 0.4); } }
        busy = true;
      }
      if (!RM) {
        const c = 2 * freq(st.v) / VIS, n = Math.max(1, Math.ceil((c * dt * N) / 0.9));
        if (st.energy > 2e-6 || st.held > 0) { for (let k = 0; k < n; k++) stepString(st, dt / n); busy = true; }
        else if (st.energy > 0) { st.y.fill(0); st.yo.fill(0); st.energy = 0; }
      } else if (st.flash > 0) { st.flash = Math.max(0, st.flash - dt * 2.5); busy = true; }
    }
    const st = strings[sel];
    const ringing = RM ? st.flash > 0 || readT > 0 : st.energy > 4e-4 || st.held > 0;
    if (ringing) { reading = true; readT = 2.2; } else if (readT > 0) { readT -= dt; busy = true; if (readT <= 0) reading = false; }
    const tgtA = reading ? clamp(centsOf(st), -50, 50) : -50;
    if (RM) { nA = tgtA; nV = 0; } else { nV += (320 * (tgtA - nA) - 2 * 0.45 * Math.sqrt(320) * nV) * dt; nA += nV * dt; if (Math.abs(nV) > 0.05 || Math.abs(tgtA - nA) > 0.05) busy = true; }
    needle.setAttribute("transform", `rotate(${clamp(nA, -56, 56).toFixed(2)} 110 118)`);
    host.classList.toggle("is-reading", reading);
    if (reading && st.held <= 0) say(`${NAMES[sel].join(" ")}: ${describe(st)}.`);
    draw(); readouts();
    if (busy || pid !== null) kick(); else last = 0;
  }
  function kick() { if (!raf && visible && !document.hidden && alive) raf = requestAnimationFrame(tick); }
  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };
  const emit = () => host.dispatchEvent(new CustomEvent("gst:change", { detail: { values: strings.map((s2) => Math.round(s2.v)), inTune: strings.map(inTune) } }));

  /* ---------- pointer on the neck: pull, pluck, strum ---------- */
  let pid = null, lastP = null, grab = null;
  const toL = (e) => { const r = neck.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * LH }; };
  const near = (p) => { let best = -1, bd = 1e9; strings.forEach((st, i) => { const d = Math.abs(p.y - LH * rowY(i)); if (d < bd) { bd = d; best = i; } }); return bd < LH * 0.07 ? best : -1; };
  on(neck, "pointerdown", (e) => {
    if (e.button > 0 || pid !== null || e.target.closest(".gs-peg")) return;
    const p = toL(e); if (p.x < NUT || p.x > BRIDGE) return;
    pid = e.pointerId; neck.setPointerCapture(pid); e.preventDefault(); lastP = p;
    const i = near(p);
    if (i >= 0) { grab = { i, y0: LH * rowY(i) }; sel = i; const st = strings[i]; st.held = clamp(Math.round(((p.x - NUT) / (BRIDGE - NUT)) * N), 2, N - 2); st.holdAmp = 0; reading = true; }
    kick();
  });
  on(neck, "pointermove", (e) => {
    if (e.pointerId !== pid) return;
    const p = toL(e);
    if (grab) {
      const st = strings[grab.i];
      const pull = (p.y - grab.y0) / amp();
      st.held = clamp(Math.round(((p.x - NUT) / (BRIDGE - NUT)) * N), 2, N - 2);
      if (Math.abs(pull) > 1.15) { // pulled past breaking grip: it slips off and rings
        st.held = -1; grab = null; if (sound) sound.pluck(freq(st.v), 1);
      } else st.holdAmp = pull;
    } else if (lastP) { // strum: crossing a string plucks it, strength from speed
      strings.forEach((st, i) => {
        const y = LH * rowY(i);
        if ((lastP.y - y) * (p.y - y) < 0 && p.x > NUT && p.x < BRIDGE) { const a = clamp(Math.abs(p.y - lastP.y) / 22, 0.25, 0.9) * Math.sign(p.y - lastP.y); pluckAt(st, (p.x - NUT) / (BRIDGE - NUT), a); sel = i; }
      });
    }
    lastP = p; kick();
  });
  const end = (e) => {
    if (e.pointerId !== pid) return; pid = null; lastP = null;
    if (grab) { const st = strings[grab.i]; st.held = -1; if (Math.abs(st.holdAmp) < 0.04) pluckAt(st, 0.22, 0.55); else if (sound) sound.pluck(freq(st.v), Math.abs(st.holdAmp)); grab = null; }
    kick();
  };
  on(neck, "pointerup", end); on(neck, "pointercancel", end);

  /* ---------- pegs ---------- */
  strings.forEach((st, i) => {
    let ppid = null, y0 = 0, v0 = 0;
    const setV = (v) => {
      const was = Math.round(st.v); st.tuning = false; st.v = clamp(v, 0, 100); sel = i;
      if (st.energy < 2e-4 && !RM) pluckAt(st, 0.25, 0.32); else if (RM) { st.flash = 1; reading = true; readT = 1.4; }
      if (Math.round(st.v) !== was) emit(); kick();
    };
    on(st.pegEl, "pointerdown", (e) => { if (e.button > 0) return; ppid = e.pointerId; st.pegEl.setPointerCapture(ppid); y0 = e.clientY; v0 = st.v; sel = i; e.preventDefault(); st.pegEl.focus({ preventScroll: true }); kick(); });
    on(st.pegEl, "pointermove", (e) => { if (e.pointerId !== ppid) return; setV(v0 + (y0 - e.clientY) / 3); });
    const pend = (e) => { if (e.pointerId === ppid) ppid = null; };
    on(st.pegEl, "pointerup", pend); on(st.pegEl, "pointercancel", pend);
    on(st.pegEl, "wheel", (e) => { e.preventDefault(); setV(st.v - Math.sign(e.deltaY)); }, { passive: false });
    on(st.pegEl, "focus", () => { sel = i; kick(); });
    on(st.pegEl, "keydown", (e) => {
      let n = null;
      if (e.key === "ArrowUp" || e.key === "ArrowRight") n = st.v + 1; else if (e.key === "ArrowDown" || e.key === "ArrowLeft") n = st.v - 1;
      else if (e.key === "PageUp") n = st.v + 10; else if (e.key === "PageDown") n = st.v - 10; else if (e.key === "Home") n = 0; else if (e.key === "End") n = 100;
      else if (e.key === " " || e.key === "Enter") { e.preventDefault(); sel = i; if (RM) { st.flash = 1; reading = true; readT = 1.4; kick(); } else pluckAt(st, 0.22, 0.7); return; }
      if (n === null) return; e.preventDefault(); setV(Math.round(n));
    });
  });
  on(tuneBtn, "click", () => {
    strings.forEach((st) => { st.tuning = true; st.pegV = 0; if (!RM) pluckAt(st, 0.25, 0.45); else st.flash = 1; });
    reading = true; readT = 1.6; say("Tuning every setting to recommended."); emit(); kick();
    setTimeout(() => { if (alive) emit(); }, 1600);
  });
  on(soundBtn, "click", () => {
    if (sound) { sound.close(); sound = null; } else { sound = makeSound(); if (sound && sound.ctx.state === "suspended") sound.ctx.resume(); }
    soundBtn.setAttribute("aria-pressed", String(!!sound)); soundLabel.textContent = sound ? "Sound on" : "Sound off";
  });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(resize); ro.observe(neck);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(host);
  const onVis = () => { if (document.hidden) stop(); else kick(); };
  document.addEventListener("visibilitychange", onVis);
  resize(); readouts(); needle.setAttribute("transform", "rotate(-50 110 118)");

  host.__gst = { get values() { return strings.map((s2) => Math.round(s2.v)); }, tune: () => tuneBtn.click(), pluck: (i) => pluckAt(strings[i], 0.22, 0.7) };
  return () => {
    alive = false; stop(); clearTimeout(sayT); ro.disconnect(); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    offs.forEach((u) => u()); pegsEl.textContent = ""; tagsEl.textContent = ""; scaleG.textContent = "";
    if (sound) sound.close(); sound = null; delete host.__gst;
  };
}
