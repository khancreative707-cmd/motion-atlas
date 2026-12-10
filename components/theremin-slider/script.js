import { clamp, reduced } from "../../js/core.js";

// Theremin Slider — two values played in the air.
// Pitch: the hand adds capacitance C_h ∝ 1/(d + a) to one oscillator of a heterodyne pair; for small C_h the beat is
// f ≈ f0·C_h/(2C0) = K/(d + a), so equal pitch steps crowd toward the rod (the floor rings are solved from it).
// Volume: height over the loop, closer = quieter (as on a real instrument). Hands are springs to the pointer
// (k 520, ζ 0.8); pitch glides in log space (τ GLIDE), amplitude follows a VCA lag (τ VCA) and a gate.

const K = 83712, A = 20, GLIDE = 0.06, VCA = 0.09;
const W = 600, H = 460, ROD = { x: 520, top: 54, bot: 384 }, FLOOR = 384, LOOP = { x: 92, y: 372, rx: 52, ry: 12 };
const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24].map((s) => 261.63 * Math.pow(2, s / 12));
const fOfD = (d) => K / (Math.max(4, d) + A);
const dOfF = (f) => K / f - A;
const noteName = (f) => { const m = Math.round(69 + 12 * Math.log2(f / 440)); return `${NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`; };

function makeSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
  const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = 440;
  const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.value = 880; const g2 = ctx.createGain(); g2.gain.value = 0.12;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3000;
  o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(out); o.start(); o2.start();
  return {
    ctx,
    set(f, a) { const t = ctx.currentTime; o.frequency.setTargetAtTime(f, t, 0.01); o2.frequency.setTargetAtTime(f * 2, t, 0.01); out.gain.setTargetAtTime(a * 0.22, t, 0.015); },
    close() { try { o.stop(); o2.stop(); } catch {} ctx.close().catch(() => {}); },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-theremin-slider");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q(".th-stage"), canvas = q("[data-th-canvas]"), hVol = q("[data-th-hvol]"), hPitch = q("[data-th-hpitch]");
  const noteEl = q("[data-th-note]"), hzEl = q("[data-th-hz]"), volEl = q("[data-th-vol]"), volBar = q("[data-th-volbar]"), metaEl = q("[data-th-meta]"), savedEl = q("[data-th-saved]");
  const setBtn = q("[data-th-set]"), snapBtn = q("[data-th-snap]"), soundBtn = q("[data-th-sound]"), soundLabel = q("[data-th-sound-label]"), live = q("[data-th-live]");
  const g = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  /* ---------- state ---------- */
  const P = { x: ROD.x - dOfF(440), y: 230, tx: 0, ty: 0, vx: 0, vy: 0 }; P.tx = P.x; P.ty = P.y;
  const V = { x: LOOP.x + 6, y: LOOP.y - (20 + 0.6 * 220), tx: 0, ty: 0, vx: 0, vy: 0 }; V.tx = V.x; V.ty = V.y;
  let snap = host.dataset.snap === "true", f = 440, amp = 0, gate = 0, gateT = 0, phase = 0;
  let sound = null, raf = 0, last = 0, visible = true, alive = true;
  const volOf = () => clamp((LOOP.y - V.y - 20) / 220, 0, 1);
  const fTarget = (x = P.x) => { const raw = clamp(fOfD(ROD.x - x), 220, 1900); if (!snap) return raw; let best = SCALE[0]; for (const s of SCALE) if (Math.abs(Math.log(s / raw)) < Math.abs(Math.log(best / raw))) best = s; return best; };

  /* ---------- canvas ---------- */
  let S = 1, bg = null;
  function buildBg() {
    const c = document.createElement("canvas"); c.width = Math.round(W * S); c.height = Math.round(H * S);
    const b = c.getContext("2d"); b.scale(S, S);
    // cabinet
    const cg = b.createLinearGradient(0, FLOOR, 0, H); cg.addColorStop(0, "#4a3426"); cg.addColorStop(0.08, "#3a281c"); cg.addColorStop(1, "#1c140e"); b.fillStyle = cg; b.fillRect(0, FLOOR, W, H - FLOOR);
    b.fillStyle = "rgba(255,230,200,.14)"; b.fillRect(0, FLOOR, W, 1.5);
    for (let k = 0; k < 18; k++) { b.strokeStyle = `rgba(0,0,0,${0.08 + (k % 3) * 0.04})`; b.lineWidth = 1; b.beginPath(); b.moveTo(0, FLOOR + 8 + k * 4.2); b.bezierCurveTo(200, FLOOR + 6 + k * 4.4, 400, FLOOR + 10 + k * 4, W, FLOOR + 7 + k * 4.3); b.stroke(); }
    b.fillStyle = "#6f6d64"; b.font = "600 8px 'Geist Mono', monospace"; b.textAlign = "left"; b.fillText("ATLAS · ETHERWAVE", 22, H - 18);
    // pitch rod
    const rg = b.createLinearGradient(ROD.x - 4, 0, ROD.x + 4, 0); rg.addColorStop(0, "#5a5850"); rg.addColorStop(0.35, "#ffffff"); rg.addColorStop(0.6, "#bdb9ab"); rg.addColorStop(1, "#4a4943");
    b.fillStyle = rg; b.fillRect(ROD.x - 3.5, ROD.top, 7, ROD.bot - ROD.top);
    b.beginPath(); b.arc(ROD.x, ROD.top, 4.5, 0, Math.PI * 2); b.fill();
    b.fillStyle = "#24231f"; b.fillRect(ROD.x - 12, ROD.bot - 4, 24, 8);
    // volume loop + arm
    b.strokeStyle = "#8a877b"; b.lineWidth = 4; b.beginPath(); b.moveTo(LOOP.x + LOOP.rx, LOOP.y); b.lineTo(LOOP.x + LOOP.rx + 30, FLOOR); b.stroke();
    b.lineWidth = 5; const lg = b.createLinearGradient(0, LOOP.y - LOOP.ry, 0, LOOP.y + LOOP.ry); lg.addColorStop(0, "#f2f1ea"); lg.addColorStop(1, "#6e6b61"); b.strokeStyle = lg;
    b.beginPath(); b.ellipse(LOOP.x, LOOP.y, LOOP.rx, LOOP.ry, 0, 0, Math.PI * 2); b.stroke();
    // floor note rings, solved from the heterodyne law
    b.lineWidth = 1; b.font = "600 7.5px 'Geist Mono', monospace"; b.textAlign = "center";
    SCALE.forEach((sf, i) => {
      const d = dOfF(sf); if (ROD.x - d < 130) return;
      b.strokeStyle = i % 7 === 0 ? "rgba(242,241,234,.32)" : "rgba(242,241,234,.12)";
      b.beginPath(); b.ellipse(ROD.x, FLOOR - 1, d, Math.max(3, d * 0.3), 0, Math.PI, Math.PI * 1.5); b.stroke();
      if (i % 2 === 0 || i === SCALE.length - 1) { b.fillStyle = i % 7 === 0 ? "#b3b0a4" : "#6f6d64"; b.fillText(noteName(sf), ROD.x - d, FLOOR + 14); }
    });
    // scope frame
    b.fillStyle = "#0e0f0c"; b.beginPath(); b.roundRect ? b.roundRect(22, 22, 300, 64, 10) : b.rect(22, 22, 300, 64); b.fill();
    b.strokeStyle = "rgba(208,255,65,.08)"; for (let x = 22; x <= 322; x += 30) { b.beginPath(); b.moveTo(x, 24); b.lineTo(x, 84); b.stroke(); }
    b.beginPath(); b.moveTo(22, 54); b.lineTo(322, 54); b.stroke();
    b.fillStyle = "#6f6d64"; b.textAlign = "left"; b.fillText("SCOPE · OUT", 30, 98);
    bg = c;
  }
  function resize() {
    const w = stage.clientWidth; if (!w) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round((w * H / W) * dpr);
    S = canvas.width / W; buildBg(); draw();
  }
  function handGlow(x, y, a) {
    const gr = g.createRadialGradient(x, y, 2, x, y, 30); gr.addColorStop(0, `rgba(242,241,234,${0.55 + a * 0.35})`); gr.addColorStop(0.4, `rgba(242,241,234,${0.16 + a * 0.12})`); gr.addColorStop(1, "rgba(242,241,234,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, 30, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#f2f1ea"; g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill();
  }
  function draw() {
    if (!bg) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(bg, 0, 0);
    g.setTransform(S, 0, 0, S, 0, 0);
    // active ring under the pitch hand
    const d = ROD.x - P.x;
    g.strokeStyle = "rgba(208,255,65,.85)"; g.lineWidth = 1.4; g.beginPath(); g.ellipse(ROD.x, FLOOR - 1, Math.max(4, d), Math.max(3, d * 0.3), 0, Math.PI, Math.PI * 1.5); g.stroke();
    // field coupling: curves from hand to rod, stronger when close
    const k = clamp(60 / (d + 20), 0.08, 1);
    for (let i = -1; i <= 1; i++) {
      g.strokeStyle = `rgba(208,255,65,${(0.12 + 0.3 * k * (0.4 + amp)) * (i === 0 ? 1 : 0.5)})`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(P.x, P.y); g.quadraticCurveTo((P.x + ROD.x) / 2, P.y + i * 34 * (1 - k * 0.5), ROD.x - 3, clamp(P.y + i * 20, ROD.top + 6, ROD.bot - 6)); g.stroke();
    }
    // volume coupling to the loop
    const vh = LOOP.y - V.y;
    g.strokeStyle = `rgba(242,241,234,${0.1 + 0.25 * clamp(80 / (vh + 20), 0, 1)})`; g.setLineDash([3, 4]);
    g.beginPath(); g.moveTo(V.x, V.y); g.lineTo(V.x, LOOP.y - 2); g.stroke();
    g.beginPath(); g.moveTo(P.x, P.y + 8); g.lineTo(P.x, FLOOR - 2); g.stroke(); g.setLineDash([]);
    handGlow(P.x, P.y, amp); handGlow(V.x, V.y, amp);
    g.fillStyle = "#b3b0a4"; g.font = "600 7.5px 'Geist Mono', monospace"; g.textAlign = "center";
    g.fillText("PITCH", P.x, P.y - 16); g.fillText("VOL", V.x, V.y - 16);
    // scope: the real waveform shape, frequency scaled for the eye
    g.save(); g.beginPath(); g.rect(22, 22, 300, 64); g.clip();
    g.strokeStyle = "#d0ff41"; g.lineWidth = 1.6; g.beginPath();
    const cyc = f / 110, a = amp * 24;
    for (let x = 0; x <= 300; x += 2) { const ph = phase + (x / 300) * cyc * Math.PI * 2; const y = 54 - a * (Math.sin(ph) + 0.12 * Math.sin(2 * ph)); if (x === 0) g.moveTo(22 + x, y); else g.lineTo(22 + x, y); }
    g.stroke(); g.restore();
  }

  /* ---------- readouts ---------- */
  let shown = "", sayT = 0;
  const say = (m) => { clearTimeout(sayT); sayT = setTimeout(() => { if (alive) live.textContent = m; }, 250); };
  function readouts() {
    const vol = Math.round(volOf() * 100), nm = noteName(f), key = `${nm}|${Math.round(f)}|${vol}|${gate > 0}`;
    if (key === shown) return; shown = key;
    noteEl.textContent = nm; hzEl.textContent = `${Math.round(f)} hz`; volEl.textContent = `${vol}%`; volBar.style.setProperty("--v", (vol / 100).toFixed(3));
    metaEl.textContent = gate > 0 ? `playing · ${nm}` : "hands off";
    hPitch.setAttribute("aria-valuenow", String(Math.round(f))); hPitch.setAttribute("aria-valuetext", `${nm}, ${Math.round(f)} hertz`);
    hVol.setAttribute("aria-valuenow", String(vol)); hVol.setAttribute("aria-valuetext", `Volume ${vol} percent`);
    host.dispatchEvent(new CustomEvent("thm:change", { detail: { freq: f, note: nm, volume: vol / 100 } }));
  }

  /* ---------- loop ---------- */
  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    for (const hd of [P, V]) {
      if (RM) { hd.x = hd.tx; hd.y = hd.ty; hd.vx = hd.vy = 0; continue; }
      const kk = 520, c = 2 * 0.8 * Math.sqrt(kk);
      hd.vx += (kk * (hd.tx - hd.x) - c * hd.vx) * dt; hd.vy += (kk * (hd.ty - hd.y) - c * hd.vy) * dt; hd.x += hd.vx * dt; hd.y += hd.vy * dt;
    }
    if (gateT > 0) { gateT -= dt; if (gateT <= 0 && !pointerIn && !pids.size) gate = 0; }
    const ft = fTarget();
    f = RM ? ft : Math.exp(Math.log(f) + (Math.log(ft) - Math.log(f)) * (1 - Math.exp(-dt / GLIDE)));
    const at = gate * volOf();
    amp = RM ? at : amp + (at - amp) * (1 - Math.exp(-dt / VCA));
    if (!RM) phase += dt * f * 0.03;
    if (sound) sound.set(f, amp);
    draw(); readouts();
    const moving = [P, V].some((hd) => Math.abs(hd.tx - hd.x) > 0.05 || Math.abs(hd.ty - hd.y) > 0.05 || Math.abs(hd.vx) > 0.5 || Math.abs(hd.vy) > 0.5);
    if (moving || amp > 0.002 || gate > 0 || Math.abs(Math.log(ft / f)) > 0.0005) kick(); else { last = 0; amp = 0; if (sound) sound.set(f, 0); draw(); }
  }
  function kick() { if (!raf && visible && !document.hidden && alive) raf = requestAnimationFrame(tick); }
  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };

  /* ---------- pointers: left half = volume hand, right = pitch hand; multitouch plays both ---------- */
  const toL = (e) => { const r = stage.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  const place = (hand, p) => {
    if (hand === "vol") { V.tx = clamp(p.x, 24, 190); V.ty = clamp(p.y, LOOP.y - 250, LOOP.y - 14); }
    else { P.tx = clamp(p.x, 140, ROD.x - 8); P.ty = clamp(p.y, ROD.top + 30, FLOOR - 18); }
  };
  const pids = new Map(); let pointerIn = false;
  on(stage, "pointerdown", (e) => {
    if (e.button > 0) return;
    const p = toL(e), hand = p.x < 205 ? "vol" : "pitch";
    pids.set(e.pointerId, hand); stage.setPointerCapture(e.pointerId); e.preventDefault();
    if (e.pointerType === "mouse") (hand === "vol" ? hVol : hPitch).focus({ preventScroll: true });
    place(hand, p); gate = 1; kick();
  });
  on(stage, "pointermove", (e) => {
    const p = toL(e);
    if (pids.has(e.pointerId)) { place(pids.get(e.pointerId), p); kick(); return; }
    if (e.pointerType === "mouse") { pointerIn = true; place(p.x < 205 ? "vol" : "pitch", p); gate = 1; kick(); }
  });
  const up = (e) => { if (!pids.has(e.pointerId)) return; pids.delete(e.pointerId); if (!pids.size && !(e.pointerType === "mouse" && pointerIn)) gate = 0; kick(); };
  on(stage, "pointerup", up); on(stage, "pointercancel", up);
  on(stage, "pointerleave", (e) => { if (e.pointerType === "mouse") { pointerIn = false; if (!pids.size) gate = 0; kick(); } });

  /* ---------- keys ---------- */
  const playFor = (s) => { gate = 1; gateT = s; kick(); };
  on(hPitch, "keydown", (e) => {
    const cur = fTarget(P.tx); let i = SCALE.findIndex((s) => s >= cur * 0.985); if (i < 0) i = SCALE.length - 1;
    let n = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") n = SCALE[Math.min(SCALE.length - 1, Math.abs(SCALE[i] - cur) / cur < 0.015 ? i + 1 : i)];
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") n = SCALE[Math.max(0, Math.abs(SCALE[i] - cur) / cur < 0.015 ? i - 1 : i - 1)];
    else if (e.key === "Home") n = SCALE[0]; else if (e.key === "End") n = SCALE[SCALE.length - 1];
    if (n === null) return; e.preventDefault(); P.tx = ROD.x - dOfF(n); playFor(1.1);
  });
  on(hVol, "keydown", (e) => {
    let v = Math.round(volOf() * 100), n = null;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") n = v + 5; else if (e.key === "ArrowDown" || e.key === "ArrowLeft") n = v - 5; else if (e.key === "Home") n = 0; else if (e.key === "End") n = 100;
    if (n === null) return; e.preventDefault(); n = clamp(n, 0, 100); V.ty = LOOP.y - 20 - (n / 100) * 220; playFor(1.1);
  });
  on(snapBtn, "click", () => { snap = !snap; snapBtn.setAttribute("aria-pressed", String(snap)); say(snap ? "Snap to scale on." : "Snap to scale off."); kick(); });
  let savedT = 0;
  on(setBtn, "click", () => {
    const nm = noteName(fTarget()), vol = Math.round(volOf() * 100);
    savedEl.innerHTML = `current alert · <b></b>`; savedEl.querySelector("b").textContent = `${nm} · ${vol}%`; savedEl.classList.add("is-new");
    clearTimeout(savedT); savedT = setTimeout(() => { if (alive) savedEl.classList.remove("is-new"); }, 1600);
    say(`Alert tone set to ${nm} at ${vol} percent.`); playFor(0.6);
    host.dispatchEvent(new CustomEvent("thm:set", { detail: { freq: fTarget(), note: nm, volume: vol / 100 } }));
  });
  on(soundBtn, "click", () => {
    if (sound) { sound.close(); sound = null; } else { sound = makeSound(); if (sound && sound.ctx.state === "suspended") sound.ctx.resume(); }
    soundBtn.setAttribute("aria-pressed", String(!!sound)); soundLabel.textContent = sound ? "Sound on" : "Sound off";
  });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(resize); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(host);
  const onVis = () => { if (document.hidden) { gate = 0; if (sound) sound.set(f, 0); stop(); } else kick(); };
  document.addEventListener("visibilitychange", onVis);
  snapBtn.setAttribute("aria-pressed", String(snap));
  resize(); readouts();

  host.__thm = { get freq() { return f; }, get volume() { return volOf(); }, get note() { return noteName(f); } };
  return () => {
    alive = false; stop(); clearTimeout(sayT); clearTimeout(savedT); ro.disconnect(); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    offs.forEach((u) => u()); if (sound) sound.close(); sound = null; delete host.__thm;
  };
}
