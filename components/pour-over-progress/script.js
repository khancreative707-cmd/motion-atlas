import { clamp, reduced } from "../../js/core.js";

// Pour-over Progress — a two-stage progress (uploaded vs processed) brewed as a V60 pour-over.
// The task's own progress is how much water the kettle has to pour; the kettle chases it with a lagging, tilting pour.
// The stream is a chain of ballistic parcels (gravity, spout velocity, width from continuity w ∝ 1/√v) that lands on
// the slurry surface, a 1D damped wave equation. The first water is absorbed by dry grounds (bloom): CO₂ swells the bed
// as a dome on a spring and bubbles break through. Free water drains by Darcy's law (q = K·head) through the bed, so a
// fast pour stacks up in the cone and the cup lags; below a flow threshold the tip forms drops that grow until their
// weight wins and fall (Plateau–Rayleigh), above it a thin stream. The cup level is the processed part, honestly lagging.

const TOTAL = 300, DOSE_VOL = 40, ABSORB = 36, VFULL = 380, CONE_H = 150, TAN = 0.64, K = 0.3, MB = 248 / (TOTAL - ABSORB);
const DW = 400, DH = 440, CX = 246, TIPY = 322, RIMY = TIPY - CONE_H;

export default function mount(root) {
  const host = root.querySelector(".ma-pour-over-progress");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const cv = q("[data-po-canvas]"), rig = cv.parentElement, g = cv.getContext("2d");
  const goBtn = q("[data-po-go]"), soundBtn = q("[data-po-sound]"), soundLabel = q("[data-po-sound-label]");
  const pctEl = q("[data-po-pct]"), bar = q("[data-po-bar]"), sentBar = q("[data-po-sent-bar]"), doneBar = q("[data-po-done-bar]");
  const sentEl = q("[data-po-sent]"), doneEl = q("[data-po-done]"), stageEl = q("[data-po-stage]"), readout = q("[data-po-readout]"), live = q("[data-po-live]");
  const RM = reduced();
  const uid = "po" + Math.random().toString(36).slice(2, 8);
  live.id = uid + "-live"; cv.setAttribute("aria-describedby", live.id);
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

  /* ---------- state ---------- */
  let W = 400, H = 440, dpr = 1, sc = 1, ox = 0, oy = 0;
  let col = { fg: "#f2f1ea", muted: "#8a877b", line: "#2a2a26", surf: "#1c1c19", light: false };
  const S = {};
  const N = 28, NS = 18;
  const reset = () => {
    Object.assign(S, { state: "idle", target: 0, poured: 0, rate: 0, free: 0, absorbed: 0, co2: 0, dome: 0, domeV: 0, cup: 0, dropM: 0, ou: 0, stall: 0,
      spoutX: CX - 40, spoutV: 0, aim: CX - 40, aimHand: null, tilt: 0, tiltV: 0, t: 0, steam: 0, bloomHold: 0, marks: 0 });
    S.u = new Float32Array(N); S.uv = new Float32Array(N); S.cu = new Float32Array(NS); S.cuv = new Float32Array(NS);
    S.parts = []; S.drops = []; S.bubbles = []; S.rings = [];
  };
  reset();
  // grounds texture, in normalised (s across, d down from bed top) coordinates
  const grains = Array.from({ length: 170 }, () => ({ s: rnd() * 2 - 1, d: rnd(), r: 0.5 + rnd() * 1.1, k: rnd() }));

  const hOf = (v) => CONE_H * Math.cbrt(clamp(v, 0, VFULL) / VFULL);   // height above tip for a filled volume
  const bedH = () => hOf(DOSE_VOL + Math.min(S.absorbed, ABSORB) * 0.35);
  const surfH = () => hOf(DOSE_VOL + Math.min(S.absorbed, ABSORB) * 0.35 + S.free);
  const cupLevel = (m) => 412 - (m / (TOTAL - ABSORB)) * 66;

  /* ---------- sound (opt-in) ---------- */
  let ac = null, soundOn = false, noise = null, pourGain = null;
  const ensureAudio = () => {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ac = new AC();
    const len = ac.sampleRate * 1.5, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    noise = ac.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1800; bp.Q.value = 0.7;
    pourGain = ac.createGain(); pourGain.gain.value = 0;
    noise.connect(bp).connect(pourGain).connect(ac.destination); noise.start();
    return ac;
  };
  const plink = (m) => {   // a drop into the cup: pitch rises as the air column above the coffee shortens
    if (!soundOn || !ac || ac.state !== "running") return;
    const t0 = ac.currentTime, o = ac.createOscillator(), gn = ac.createGain();
    const f = 520 + (m / (TOTAL - ABSORB)) * 620 + rnd() * 40;
    o.frequency.setValueAtTime(f * 0.8, t0); o.frequency.exponentialRampToValueAtTime(f, t0 + 0.03);
    gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(0.06, t0 + 0.006); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
    o.connect(gn).connect(ac.destination); o.start(t0); o.stop(t0 + 0.14);
  };
  const chime = () => {
    if (!soundOn || !ac || ac.state !== "running") return;
    [880, 1318].forEach((f, i) => { const t0 = ac.currentTime + i * 0.14, o = ac.createOscillator(), gn = ac.createGain(); o.type = "sine"; o.frequency.value = f;
      gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(0.08, t0 + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9); o.connect(gn).connect(ac.destination); o.start(t0); o.stop(t0 + 1); });
  };

  /* ---------- layout ---------- */
  const readColors = () => {
    const cs = getComputedStyle(host);
    col = { fg: cs.getPropertyValue("--ma-fg").trim() || "#f2f1ea", muted: cs.getPropertyValue("--ma-fg-subtle").trim() || "#8a877b",
      line: cs.getPropertyValue("--ma-border-strong").trim() || "#3a3a34", surf: cs.getPropertyValue("--ma-surface").trim() || "#1c1c19",
      light: document.documentElement.dataset.theme === "light" };
  };
  const layout = () => {
    const r = rig.getBoundingClientRect(); W = Math.max(200, r.width); H = Math.max(200, r.height);
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    sc = Math.min(W / DW, H / DH); ox = (W - DW * sc) / 2; oy = (H - DH * sc) / 2;
    readColors(); draw();
  };

  /* ---------- simulation ---------- */
  const stageName = () => S.state === "idle" ? "waiting" : S.state === "done" ? "ready" : S.state === "paused" ? "paused" : S.bloomHold > 0 || (S.absorbed < ABSORB && S.poured > 0) ? "bloom" : S.poured >= TOTAL - 0.5 ? "drawdown" : "pouring";
  const say = (m) => { live.textContent = m; };
  const physics = (dt) => {
    S.t += dt;
    // the task: an export whose throughput wanders (OU) with an occasional stall; bloom pauses after the first 45 g
    if (S.state === "brewing") {
      if (S.bloomHold > 0) { S.bloomHold -= dt; }
      else {
        S.ou += (-S.ou * 1.4) * dt + Math.sqrt(dt) * 0.9 * (rnd() * 2 - 1);
        if (S.stall > 0) S.stall -= dt; else if (rnd() < dt * 0.06 && S.target > 60) S.stall = 0.9;
        const thr = S.stall > 0 ? 0 : clamp(24 * (1 + 0.55 * S.ou), 4, 40);
        const was = S.target; S.target = Math.min(TOTAL, S.target + thr * dt);
        if (was < 45 && S.target >= 45 && S.marks === 0) { S.target = 45; S.bloomHold = 2.4; S.marks = 1; say("Blooming: the grounds take the first water and release their gas."); }
      }
    }
    // kettle chases the target: pour rate limited by the spout, tilt follows the rate
    const want = S.state === "paused" ? 0 : clamp((S.target - S.poured) * 3.2, 0, 26);
    S.rate += (want - S.rate) * (1 - Math.exp(-dt * 6));
    if (S.rate < 0.15 && want === 0) S.rate = 0;
    const tiltT = S.rate > 0.1 ? 0.22 + S.rate / 26 * 0.3 : 0;
    S.tiltV += (-90 * (S.tilt - tiltT) - 14 * S.tiltV) * dt; S.tilt += S.tiltV * dt;
    // aim: hand if held, otherwise the barista's slow spiral
    const hw = surfH() * TAN * 0.78;
    const auto = CX + Math.sin(S.t * 2.1) * hw * (0.35 + 0.35 * Math.sin(S.t * 0.37));
    const aim = clamp(S.aimHand ?? auto, CX - 100, CX + 100);
    S.spoutV += (-60 * (S.spoutX - aim) - 13 * S.spoutV) * dt; S.spoutX += S.spoutV * dt;
    // stream parcels
    const pourNow = Math.min(S.rate * dt, TOTAL - S.poured);
    if (pourNow > 0) {
      S.poured += pourNow;
      const tx = Math.cos(-0.5 - S.tilt) * 52;
      S.parts.push({ x: S.spoutX + 2, y: 96, vx: tx * 0.6 + S.spoutV * 0.3, vy: 40 + S.rate * 3, m: pourNow, t: S.t, a: 1 });
    }
    const sy = TIPY - surfH();
    for (let i = S.parts.length - 1; i >= 0; i--) {
      const p = S.parts[i];
      p.vy += 2600 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y >= sy) {
        S.free += p.m;
        const half = surfH() * TAN; const j = Math.round(((p.x - (CX - half)) / (2 * half)) * (N - 1));
        if (j >= 0 && j < N) { S.uv[j] -= p.m * 22; if (j > 0) S.uv[j - 1] -= p.m * 9; if (j < N - 1) S.uv[j + 1] -= p.m * 9; }
        if (rnd() < 0.12) S.rings.push({ x: p.x, y: sy, r: 1, a: 0.6 });
        S.parts.splice(i, 1);
      }
    }
    // surface wave in the cone (1D damped wave equation, free ends)
    for (let i = 0; i < N; i++) {
      const l = S.u[i > 0 ? i - 1 : 0], r = S.u[i < N - 1 ? i + 1 : N - 1];
      S.uv[i] += (900 * (l - 2 * S.u[i] + r) - 40 * S.u[i] - 3.2 * S.uv[i]) * dt;
    }
    for (let i = 0; i < N; i++) S.u[i] = clamp(S.u[i] + S.uv[i] * dt, -7, 7);
    // absorption → bloom CO₂ → dome on a spring
    if (S.absorbed < ABSORB && S.free > 0) { const a = Math.min(S.free, (ABSORB - S.absorbed) * 2.4 * dt + 0.02); S.free -= a; S.absorbed += a; S.co2 += a * 0.05; }
    S.co2 *= Math.exp(-dt / 4.5);
    S.domeV += (-70 * (S.dome - S.co2 * 9) - 9 * S.domeV) * dt; S.dome += S.domeV * dt;
    if (S.co2 > 0.05 && rnd() < S.co2 * dt * 30 && S.bubbles.length < 40) {
      const half = bedH() * TAN * 0.85; S.bubbles.push({ s: (rnd() * 2 - 1) * 0.85, y: 0, r: 0.6, a: 1, grow: 2 + rnd() * 4, life: 0.5 + rnd() * 0.9, half });
    }
    for (let i = S.bubbles.length - 1; i >= 0; i--) { const b = S.bubbles[i]; b.life -= dt; b.r += b.grow * dt; b.y += (S.free > 1 ? 30 : 0) * dt; if (b.life <= 0) { S.rings.push({ x: CX + b.s * b.half, y: TIPY - bedH() - S.dome - b.y, r: b.r, a: 0.5 }); S.bubbles.splice(i, 1); } }
    for (let i = S.rings.length - 1; i >= 0; i--) { const r = S.rings[i]; r.r += 26 * dt; r.a -= 1.4 * dt; if (r.a <= 0) S.rings.splice(i, 1); }
    // Darcy drain through the bed: q = K · head, only once the grounds are saturated
    const head = S.absorbed >= ABSORB * 0.97 ? Math.max(0, surfH() - bedH() * 0.55) : 0;
    const qd = Math.min(S.free, K * head * dt); S.free -= qd;
    const q = qd / Math.max(dt, 1e-4);
    if (q > 4.2) { // thin stream from the tip
      S.drops.push({ x: CX + Math.sin(S.t * 9) * 0.6, y: TIPY + 5, vy: 30, m: qd, stream: true });
    } else if (qd > 0 || S.dropM > 0) {
      S.dropM += qd;
      if (S.dropM > 0.32) { S.drops.push({ x: CX, y: TIPY + 6 + S.dropM * 4, vy: 10, m: S.dropM, stream: false }); S.dropM = 0; }
    }
    const cy = cupLevel(S.cup);
    for (let i = S.drops.length - 1; i >= 0; i--) {
      const d = S.drops[i]; d.vy += 2600 * dt; d.y += d.vy * dt;
      if (d.y >= cy) {
        S.cup += d.m; const j = Math.round(NS / 2 + (d.x - CX) / 6); if (j >= 0 && j < NS) S.cuv[j] -= (d.stream ? 1.2 : 18) * Math.min(1, d.m * 2);
        if (!d.stream) { S.rings.push({ x: d.x, y: cy, r: 1, a: 0.5, cup: true }); plink(S.cup); }
        S.drops.splice(i, 1);
      }
    }
    for (let i = 0; i < NS; i++) { const l = S.cu[i > 0 ? i - 1 : 0], r = S.cu[i < NS - 1 ? i + 1 : NS - 1]; S.cuv[i] += (700 * (l - 2 * S.cu[i] + r) - 30 * S.cu[i] - 4 * S.cuv[i]) * dt; }
    for (let i = 0; i < NS; i++) S.cu[i] = clamp(S.cu[i] + S.cuv[i] * dt, -5, 5);
    // finished: everything poured, cone drained, nothing falling
    if (S.state === "brewing" && S.poured >= TOTAL - 0.01 && S.free < 0.4 && !S.parts.length && !S.drops.length) {
      S.cup += S.free + S.dropM; S.free = 0; S.dropM = 0; S.state = "done"; S.steam = 1; finish();
    }
    S.steam = S.state === "done" ? Math.max(0, S.steam - dt / 9) : Math.min(1, S.cup / 60);
    if (pourGain && ac) pourGain.gain.setTargetAtTime(soundOn ? Math.min(0.09, S.rate / 26 * 0.09) : 0, ac.currentTime, 0.05);
  };
  const moving = () => S.state === "brewing" || S.parts.length || S.drops.length || S.bubbles.length || S.rings.length || S.free > 0.05 || S.steam > 0.01 ||
    Math.abs(S.spoutV) > 0.5 || Math.abs(S.tiltV) > 0.02 || Math.abs(S.domeV) > 0.05 || S.rate > 0 || S.u.some((v) => Math.abs(v) > 0.05) || S.cu.some((v) => Math.abs(v) > 0.05);

  /* ---------- drawing ---------- */
  const coffee = (a) => col.light ? `rgba(74,42,20,${a})` : `rgba(122,74,38,${a})`;
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
    g.lineJoin = "round"; g.lineCap = "round";
    const fg = col.fg, hair = 1.1 / Math.max(0.6, sc);
    // ---- server (glass carafe) ----
    const cupTop = 340, cupBot = 418, cy = cupLevel(S.cup);
    const cupPath = () => { g.beginPath(); g.moveTo(CX - 46, cupTop); g.bezierCurveTo(CX - 46, cupTop + 16, CX - 92, cupTop + 22, CX - 92, cupTop + 50); g.lineTo(CX - 88, cupBot - 8); g.quadraticCurveTo(CX - 86, cupBot, CX - 76, cupBot); g.lineTo(CX + 76, cupBot); g.quadraticCurveTo(CX + 86, cupBot, CX + 88, cupBot - 8); g.lineTo(CX + 92, cupTop + 50); g.bezierCurveTo(CX + 92, cupTop + 22, CX + 46, cupTop + 16, CX + 46, cupTop); };
    if (S.cup > 0.05) {
      g.save(); cupPath(); g.clip();
      g.beginPath(); g.moveTo(CX - 100, cupBot + 4);
      for (let i = 0; i < NS; i++) g.lineTo(CX - 100 + (i / (NS - 1)) * 200, cy + S.cu[i]);
      g.lineTo(CX + 100, cupBot + 4); g.closePath();
      const gr = g.createLinearGradient(0, cy, 0, cupBot); gr.addColorStop(0, col.light ? "#7a4a22" : "#8a5326"); gr.addColorStop(0.3, col.light ? "#4a2a14" : "#4b2a12"); gr.addColorStop(1, "#2a160a");
      g.fillStyle = gr; g.fill();
      g.strokeStyle = "rgba(230,170,100,.55)"; g.lineWidth = hair; g.beginPath(); for (let i = 0; i < NS; i++) { const x = CX - 100 + (i / (NS - 1)) * 200; i ? g.lineTo(x, cy + S.cu[i]) : g.moveTo(x, cy + S.cu[i]); } g.stroke();
      g.restore();
    }
    cupPath(); g.strokeStyle = fg; g.globalAlpha = 0.55; g.lineWidth = hair * 1.3; g.stroke(); g.globalAlpha = 1;
    g.strokeStyle = fg; g.globalAlpha = 0.18; g.lineWidth = 3; g.beginPath(); g.moveTo(CX - 80, cupTop + 54); g.lineTo(CX - 78, cupBot - 14); g.stroke(); g.globalAlpha = 1;
    // graduations + the lime target tick (full cup)
    g.font = `500 ${8.5}px ui-monospace, "Geist Mono", monospace`; g.fillStyle = col.muted; g.textAlign = "left";
    for (let k = 1; k <= 4; k++) { const y = cupLevel((TOTAL - ABSORB) * k / 4); g.strokeStyle = col.muted; g.lineWidth = hair; g.beginPath(); g.moveTo(CX + 72, y); g.lineTo(CX + 84, y); g.stroke(); if (k % 2 === 0) g.fillText(String(Math.round((TOTAL - ABSORB) * k / 4)), CX + 98, y + 3); }
    g.fillStyle = "#d0ff41"; g.beginPath(); g.roundRect(CX + 86, cupLevel(TOTAL - ABSORB) - 2, 8, 4, 2); g.fill();
    // steam
    if (S.steam > 0.02) {
      g.strokeStyle = fg; g.lineWidth = 1.4;
      for (let k = 0; k < 3; k++) { const x0 = CX - 20 + k * 20, ph = S.t * 1.3 + k * 2.1; g.globalAlpha = S.steam * 0.22; g.beginPath();
        for (let j = 0; j <= 10; j++) { const yy = cupTop - 4 - j * 3.4, xx = x0 + Math.sin(ph + j * 0.6) * (2 + j * 0.7); j ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.stroke(); }
      g.globalAlpha = 1;
    }
    // ---- dripper cone ----
    const rimL = CX - CONE_H * TAN, rimR = CX + CONE_H * TAN;
    const conePath = () => { g.beginPath(); g.moveTo(rimL - 6, RIMY); g.lineTo(CX - 6, TIPY); g.lineTo(CX + 6, TIPY); g.lineTo(rimR + 6, RIMY); };
    // paper filter inside
    g.beginPath(); g.moveTo(rimL + 2, RIMY - 8); g.lineTo(CX, TIPY - 3); g.lineTo(rimR - 2, RIMY - 8); g.closePath();
    g.fillStyle = col.light ? "#f1ece0" : "#d9d3c4"; g.globalAlpha = col.light ? 1 : 0.13; g.fill(); g.globalAlpha = 1;
    // bed of grounds with bloom dome
    const bh = bedH(), bt = TIPY - bh, bhalf = bh * TAN;
    g.save(); g.beginPath(); g.moveTo(CX - bhalf, bt); g.lineTo(CX, TIPY - 2); g.lineTo(CX + bhalf, bt); g.closePath(); g.rect(CX - bhalf, bt - 30, bhalf * 2, 30);
    g.clip();
    g.beginPath(); g.moveTo(CX - bhalf - 2, bt + 2); for (let i = 0; i <= 20; i++) { const s = i / 20 * 2 - 1; g.lineTo(CX + s * bhalf, bt - S.dome * (1 - s * s) - (S.absorbed > 1 ? 0 : 0)); }
    g.lineTo(CX + bhalf + 2, bt + 2); g.lineTo(CX, TIPY); g.closePath();
    const wet = clamp(S.absorbed / ABSORB, 0, 1);
    const bg = g.createLinearGradient(0, bt - 10, 0, TIPY); bg.addColorStop(0, wet > 0.1 ? "#5a3418" : "#8b6142"); bg.addColorStop(1, wet > 0.1 ? "#2e1a0c" : "#5b3b24");
    g.fillStyle = bg; g.fill();
    g.fillStyle = wet > 0.1 ? "rgba(255,214,160,.16)" : "rgba(255,230,190,.22)";
    for (const p of grains) { const y = bt + p.d * bh * 0.98, half = (TIPY - y) * TAN; const x = CX + p.s * half * 0.96; if (p.k < 0.5) continue; g.fillRect(x, y - S.dome * (1 - p.s * p.s) * (1 - p.d), p.r, p.r); }
    g.restore();
    // bubbles at the bed surface
    for (const b of S.bubbles) { const x = CX + b.s * b.half, y = TIPY - bedH() - S.dome * (1 - b.s * b.s) - b.y; g.strokeStyle = "rgba(235,200,150,.75)"; g.lineWidth = 0.8; g.beginPath(); g.arc(x, y, b.r, 0, Math.PI * 2); g.stroke(); }
    // water / slurry above the bed
    if (S.free > 0.05) {
      const sh = surfH(), sy = TIPY - sh, half = sh * TAN;
      g.beginPath(); g.moveTo(CX - half, sy + S.u[0]);
      for (let i = 0; i < N; i++) g.lineTo(CX - half + (i / (N - 1)) * 2 * half, sy + S.u[i]);
      g.lineTo(CX + bhalf, bt); g.lineTo(CX - bhalf, bt); g.closePath();
      const wg = g.createLinearGradient(0, sy, 0, bt); wg.addColorStop(0, "rgba(176,110,58,.55)"); wg.addColorStop(1, "rgba(92,52,24,.8)");
      g.fillStyle = wg; g.fill();
      g.strokeStyle = "rgba(255,225,180,.55)"; g.lineWidth = hair; g.beginPath(); for (let i = 0; i < N; i++) { const x = CX - half + (i / (N - 1)) * 2 * half; i ? g.lineTo(x, sy + S.u[i]) : g.moveTo(x, sy + S.u[i]); } g.stroke();
    }
    for (const r of S.rings) { g.strokeStyle = r.cup ? `rgba(230,170,100,${r.a})` : `rgba(255,232,196,${r.a})`; g.lineWidth = 0.8; g.beginPath(); g.ellipse(r.x, r.y, r.r, r.r * 0.3, 0, 0, Math.PI * 2); g.stroke(); }
    // cone body (ceramic, hairline) + ribs
    conePath(); g.strokeStyle = fg; g.lineWidth = hair * 1.4; g.globalAlpha = 0.9; g.stroke(); g.globalAlpha = 1;
    g.globalAlpha = 0.25; g.lineWidth = hair; for (let k = -2; k <= 2; k++) { if (!k) continue; g.beginPath(); g.moveTo(CX + k * 30, RIMY + 6); g.lineTo(CX + k * 7, TIPY - 18); g.stroke(); } g.globalAlpha = 1;
    g.strokeStyle = fg; g.lineWidth = hair * 1.4; g.beginPath(); g.moveTo(rimL - 22, RIMY); g.lineTo(rimR + 22, RIMY); g.stroke();
    g.beginPath(); g.moveTo(CX - 52, cupTop - 6); g.lineTo(CX + 52, cupTop - 6); g.moveTo(CX - 8, TIPY); g.lineTo(CX - 8, cupTop - 6); g.moveTo(CX + 8, TIPY); g.lineTo(CX + 8, cupTop - 6); g.globalAlpha = 0.55; g.stroke(); g.globalAlpha = 1;
    // tip drop / falling drops
    if (S.dropM > 0.01) { const r = 1.4 + S.dropM * 6; g.fillStyle = "#6a3d1c"; g.beginPath(); g.ellipse(CX, TIPY + 3 + r, r * 0.85, r, 0, 0, Math.PI * 2); g.fill(); }
    const streamDrops = S.drops.filter((d) => d.stream);
    if (streamDrops.length > 1) { g.strokeStyle = "#6a3d1c"; g.lineWidth = 1.6; g.beginPath(); streamDrops.forEach((d, i) => i ? g.lineTo(d.x, d.y) : g.moveTo(d.x, d.y)); g.stroke(); }
    for (const d of S.drops) if (!d.stream) { g.fillStyle = "#6a3d1c"; const r = 1.6 + d.m * 3.4, st = clamp(d.vy / 500, 0, 1); g.beginPath(); g.ellipse(d.x, d.y, r * (1 - st * 0.2), r * (1 + st * 0.7), 0, 0, Math.PI * 2); g.fill(); }
    // ---- kettle stream: continuity-thinned ribbon through the parcels ----
    if (S.parts.length > 1) {
      g.fillStyle = col.light ? "rgba(120,150,170,.55)" : "rgba(200,220,235,.55)";
      const P = S.parts;
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i]; if (b.t - a.t > 0.06) continue;
        const v = Math.hypot(b.vx, b.vy) + 1, w = clamp(2.8 * Math.sqrt(S.rate / 20 + 0.15) * Math.sqrt(60 / v) + 0.5, 0.7, 3.4);
        const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2;
        g.beginPath(); g.moveTo(a.x + nx, a.y + ny); g.lineTo(b.x + nx, b.y + ny); g.lineTo(b.x - nx, b.y - ny); g.lineTo(a.x - nx, a.y - ny); g.fill();
      }
      const first = P[P.length - 1]; g.beginPath(); g.arc(first.x, first.y, 1.6, 0, Math.PI * 2); g.fill();
    }
    // ---- gooseneck kettle, pivoting about its base so the spout dips as it tilts ----
    g.save(); const px = S.spoutX - 118, py = 132; g.translate(px, py); g.rotate(S.tilt * 0.5); g.translate(-px, -py);
    const kx = S.spoutX - 160, ky = 52;
    g.beginPath(); g.moveTo(kx + 8, ky + 80); g.lineTo(kx + 4, ky + 22); g.quadraticCurveTo(kx + 4, ky + 6, kx + 20, ky + 4); g.lineTo(kx + 64, ky + 4); g.quadraticCurveTo(kx + 80, ky + 6, kx + 80, ky + 22); g.lineTo(kx + 76, ky + 80); g.closePath();
    g.fillStyle = col.surf; g.fill(); g.strokeStyle = fg; g.lineWidth = hair * 1.4; g.stroke();
    g.globalAlpha = 0.25; g.beginPath(); g.moveTo(kx + 16, ky + 16); g.lineTo(kx + 14, ky + 70); g.stroke(); g.globalAlpha = 1;
    g.beginPath(); g.moveTo(kx + 30, ky + 4); g.lineTo(kx + 34, ky - 4); g.lineTo(kx + 50, ky - 4); g.lineTo(kx + 54, ky + 4); g.stroke();
    g.beginPath(); g.arc(kx + 42, ky - 7, 3, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(kx + 4, ky + 20); g.bezierCurveTo(kx - 22, ky + 22, kx - 22, ky + 64, kx + 6, ky + 66); g.lineWidth = hair * 3; g.stroke(); g.lineWidth = hair * 1.4;
    g.beginPath(); g.moveTo(kx + 76, ky + 66); g.bezierCurveTo(kx + 120, ky + 66, kx + 118, ky + 12, kx + 146, ky + 20); g.quadraticCurveTo(kx + 156, ky + 24, kx + 160, ky + 44); g.lineWidth = hair * 3.6; g.stroke();
    g.fillStyle = "#d0ff41"; g.beginPath(); g.roundRect(kx + 28, ky + 50, 28, 7, 3.5); g.fill();
    g.restore();
    // readouts
    readout.textContent = S.state === "idle" ? "dry · 0 g" : `${Math.round(S.poured)} g poured · ${Math.round(S.cup)} g in cup`;
  };

  /* ---------- ui ---------- */
  let lastPct = -1, lastStage = "";
  const ui = () => {
    const out = TOTAL - ABSORB, done = clamp(S.cup / out, 0, 1), sent = clamp(S.poured / TOTAL, 0, 1);
    const pct = S.state === "done" ? 100 : Math.min(99, Math.floor(done * 100));
    if (pct !== lastPct) {
      lastPct = pct; pctEl.textContent = pct; bar.setAttribute("aria-valuenow", pct); bar.setAttribute("aria-valuetext", `${pct}% processed, ${Math.round(sent * 100)}% uploaded`);
      if (S.state === "brewing" && pct > 0 && pct % 25 === 0) say(`${pct}% in the cup.`);
    }
    sentBar.style.width = `${sent * 100}%`; doneBar.style.width = `${(S.state === "done" ? 1 : done) * 100}%`;
    sentEl.textContent = `${Math.round(sent * 248)} MB`; doneEl.textContent = `${Math.round((S.state === "done" ? 1 : done) * 248)} MB`;
    const st = stageName(); if (st !== lastStage) { lastStage = st; stageEl.textContent = st; }
  };
  const finish = () => { say("Ready: export finished, 248 megabytes in the cup."); goBtn.textContent = "Brew again"; goBtn.classList.remove("is-quiet"); chime(); };

  let raf = 0, last = 0, visible = false, dead = false, everSeen = false, rmTimer = 0;
  const frame = (dt) => { const n = Math.max(1, Math.ceil(dt / (1 / 120))); for (let i = 0; i < n; i++) physics(dt / n); draw(); ui(); };
  const tick = (now) => {
    raf = 0; if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    frame(dt);
    if (moving()) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (dead || !visible || document.hidden) return;
    if (RM) { if (!rmTimer && S.state === "brewing") rmStep(); return; }
    if (!raf) { last = 0; raf = requestAnimationFrame(tick); }
  };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; clearTimeout(rmTimer); rmTimer = 0; };
  // reduced motion: no stream, no waves — the levels step every half second from the same hydraulics, run silently
  const rmStep = () => {
    rmTimer = 0; if (dead || !visible || document.hidden) return;
    for (let i = 0; i < 60; i++) physics(0.5 / 60);
    S.parts.length = 0; S.rings.length = 0; S.bubbles.length = 0; S.u.fill(0); S.cu.fill(0); S.dome = Math.min(S.dome, 4); S.spoutX = CX - 40; S.spoutV = 0;
    draw(); ui();
    if (S.state === "brewing") rmTimer = setTimeout(rmStep, 500);
  };

  const start = () => {
    ensureAudio(); if (ac && ac.state === "suspended" && soundOn) ac.resume();
    if (S.state === "done" || S.state === "idle") { reset(); S.state = "brewing"; say("Brewing: pouring the bloom."); }
    else if (S.state === "brewing") { S.state = "paused"; say("Pour paused."); }
    else if (S.state === "paused") { S.state = "brewing"; say("Pouring again."); }
    goBtn.textContent = S.state === "brewing" ? "Pause pour" : S.state === "paused" ? "Resume pour" : "Start brew";
    goBtn.classList.toggle("is-quiet", S.state === "brewing");
    ui(); draw(); kick();
  };
  on(goBtn, "click", start);
  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn) { if (!ensureAudio()) { soundOn = false; soundLabel.textContent = "No audio"; return; } ac.resume?.(); }
    soundBtn.setAttribute("aria-checked", String(soundOn)); soundLabel.textContent = soundOn ? "Sound on" : "Sound off";
  });
  const toDesign = (e) => { const r = cv.getBoundingClientRect(); return (e.clientX - r.left - ox) / sc; };
  let held = null;
  on(cv, "pointerdown", (e) => { held = e.pointerId; cv.setPointerCapture?.(e.pointerId); S.aimHand = toDesign(e) + 20; if (S.state === "idle" || S.state === "done") start(); kick(); });
  on(cv, "pointermove", (e) => { if (held !== null || e.pointerType === "mouse") { S.aimHand = toDesign(e) + 20; kick(); } });
  const up = (e) => { if (held === e.pointerId) held = null; if (e.pointerType !== "mouse") S.aimHand = null; };
  on(cv, "pointerup", up); on(cv, "pointercancel", up); on(cv, "pointerleave", (e) => { if (e.pointerType === "mouse" && held === null) S.aimHand = null; });
  on(cv, "keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); S.aimHand = clamp((S.aimHand ?? S.spoutX) + (e.key === "ArrowLeft" ? -14 : 14), CX - 100, CX + 100); say(`Aiming ${S.aimHand < CX - 20 ? "left of" : S.aimHand > CX + 20 ? "right of" : "at"} the centre.`); kick(); }
    else if (e.key === " " || e.key === "Enter") { e.preventDefault(); start(); }
    else if (e.key === "Escape") { S.aimHand = null; }
  });

  const ro = new ResizeObserver(layout); ro.observe(rig);
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible) { if (!everSeen) { everSeen = true; if (S.state === "idle") start(); } kick(); } else stop();
  });
  io.observe(rig);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  const mo = new MutationObserver(() => { readColors(); draw(); }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  layout(); ui();
  host.pourOver = { start, state: () => S.state, progress: () => S.cup / (TOTAL - ABSORB) };

  return () => {
    dead = true; stop(); offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); mo.disconnect();
    try { noise?.stop(); ac?.close(); } catch (_) {}
    delete host.pourOver;
  };
}
