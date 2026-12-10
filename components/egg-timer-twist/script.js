import { clamp, reduced } from "../../js/core.js";

// Egg Timer Twist — a wind-up kitchen timer you set by twisting the top half.
// The minute band is printed round a cylinder and drawn in true projection (x = R·sin(φ − θ), foreshortened by cos),
// so numbers roll round the waist as you turn it. Winding loads a mainspring: the cap follows the hand through a spring
// that gets heavier with every minute wound. Letting go, a lever escapement meters the spring out: a balance wheel
// (θb'' = −ω²θb − cθb') gets a kick at each zero crossing, and each crossing is one tick, which flicks the cap on an
// under-damped spring and jolts the egg. At zero a hammer trills on the bell and the egg rocks on its round bottom
// (rolling without slipping about the base's centre of curvature, φ'' = −ω_r² sin φ − c φ').

const DW = 320, DH = 400, CX = 160, CY = 196, A = 154, B = 104, SEAM = 182, BAND = 160, RB = 92;
const BAL_W = 2 * Math.PI * 2.5, MAXDEG = 360;

export default function mount(root) {
  const host = root.querySelector(".ma-egg-timer-twist");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const rig = q("[data-et-rig]"), cv = q("[data-et-canvas]"), g = cv.getContext("2d"), dial = q("[data-et-dial]");
  const timeEl = q("[data-et-time]"), readout = q("[data-et-readout]"), live = q("[data-et-live]");
  const ffBtn = q("[data-et-ff]"), soundBtn = q("[data-et-sound]"), soundLabel = q("[data-et-sound-label]");
  const chips = [...host.querySelectorAll("[data-et-preset]")];
  const RM = reduced();
  const uid = "et" + Math.random().toString(36).slice(2, 8);
  live.id = uid + "-live"; dial.setAttribute("aria-describedby", live.id);
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  // egg outline: narrower at the top (x = B·sin t·(1 − 0.14·cos t), y = −A·cos t)
  const outline = []; for (let k = 0; k <= 72; k++) { const t = (k / 72) * Math.PI; outline.push([B * Math.sin(t) * (1 - 0.14 * Math.cos(t)), -A * Math.cos(t)]); }
  const halfW = (y) => { const yy = y - CY; for (let k = 1; k < outline.length; k++) if (outline[k][1] >= yy) { const [x0, y0] = outline[k - 1], [x1, y1] = outline[k]; return x0 + (x1 - x0) * ((yy - y0) / (y1 - y0 || 1)); } return 0; };
  const RBAND = halfW(BAND) - 2;

  let W = 400, H = 400, dpr = 1, sc = 1, ox = 0, oy = 0, light = false;
  const S = { th: 0, thv: 0, rem: 0, running: false, held: null, hand: 0, x0: 0, th0: 0, servo: null, flick: 0, flickV: 0, bal: 0.4, balV: 0, rock: 0, rockV: 0, shake: 0, shakeV: 0, ring: 0, strike: 0, hammer: 0, speed: 1, ticks: 0, rings: [], preset: null };

  /* ---------- sound (opt-in) ---------- */
  let ac = null, soundOn = false;
  const click = () => {
    if (!soundOn || !ac || ac.state !== "running") return;
    const t0 = ac.currentTime, n = Math.floor(ac.sampleRate * 0.012), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
    const s = ac.createBufferSource(), hp = ac.createBiquadFilter(), gn = ac.createGain(); s.buffer = b; hp.type = "highpass"; hp.frequency.value = 2600; gn.gain.value = S.speed > 1 ? 0.08 : 0.25;
    s.connect(hp).connect(gn).connect(ac.destination); s.start(t0);
  };
  const ding = () => {
    if (!soundOn || !ac || ac.state !== "running") return;
    const t0 = ac.currentTime;
    [[2093, 0.06], [2793, 0.035], [4186, 0.02], [5274, 0.012]].forEach(([f, a]) => {
      const o = ac.createOscillator(), gn = ac.createGain(); o.frequency.value = f * (0.995 + Math.random() * 0.01);
      gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(a, t0 + 0.002); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
      o.connect(gn).connect(ac.destination); o.start(t0); o.stop(t0 + 0.36);
    });
  };

  /* ---------- layout ---------- */
  const layout = () => {
    const r = rig.getBoundingClientRect(); W = Math.max(200, r.width); H = Math.max(240, r.height);
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    sc = Math.min(W / DW, H / DH); ox = (W - DW * sc) / 2; oy = (H - DH * sc) / 2;
    const top = CY - A, capW = halfW(SEAM - 30) * 2;
    Object.assign(dial.style, { left: `${ox + (CX - capW / 2) * sc}px`, top: `${oy + top * sc}px`, width: `${capW * sc}px`, height: `${(SEAM - top) * sc}px` });
    light = document.documentElement.dataset.theme === "light";
    draw();
  };

  /* ---------- time ---------- */
  const fmt = (sec) => { sec = Math.max(0, Math.ceil(sec)); return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`; };
  const say = (m) => { live.textContent = m; };
  let lastSec = -1;
  const ui = () => {
    const sec = S.running ? Math.ceil(S.rem) : Math.round(S.th * 10);
    if (sec !== lastSec) {
      lastSec = sec; timeEl.textContent = S.ring > 0 ? "ready" : fmt(sec);
      const min = Math.round(sec / 60 * 10) / 10;
      dial.setAttribute("aria-valuenow", String(Math.round(sec / 60))); dial.setAttribute("aria-valuetext", sec ? `${fmt(sec)} ${S.running ? "remaining" : "set"}` : "Not set");
      if (S.running && sec > 0 && sec % 60 === 0 && sec <= 180) say(`${sec / 60} minute${sec === 60 ? "" : "s"} left.`);
      readout.textContent = S.ring > 0 ? "ringing" : sec ? `${S.running ? "running" : "set"} · ${min} min` : "unwound";
    }
    timeEl.classList.toggle("is-ring", S.ring > 0);
  };

  /* ---------- physics ---------- */
  const tick = () => {
    S.ticks++; S.flickV -= 14 + Math.random() * 4; S.shakeV += (S.ticks % 2 ? 1 : -1) * 6; click();
  };
  const ringBell = () => {
    S.running = false; S.rem = 0; S.th = 0; S.thv = 0; S.ring = 2.8; S.strike = 0; S.speed = 1; ffBtn.setAttribute("aria-pressed", "false");
    lastSec = -1; chips.forEach((c) => c.classList.remove("is-on"));
    say(`Time's up${S.preset ? `: ${S.preset} eggs are ready` : ""}. Tap the timer to hush it.`);
  };
  const hush = () => { if (S.ring > 0) { S.ring = 0; lastSec = -1; say("Hushed."); ui(); } };
  const physics = (dt) => {
    if (S.held !== null) {
      const tgt = clamp(S.hand, -8, MAXDEG + 8);
      const k = 520 / (1 + S.th / 140);   // the more you wind, the heavier the spring feels
      S.thv += (k * (tgt - S.th) - 34 * S.thv - 0.6 * S.th) * dt; S.th += S.thv * dt;
      if (S.th < 0) { S.th = 0; S.thv = Math.abs(S.thv) * 0.3; } if (S.th > MAXDEG) { S.th = MAXDEG; S.thv = -Math.abs(S.thv) * 0.3; }
    } else if (S.servo !== null) {
      S.thv += (240 * (S.servo - S.th) - 30 * S.thv) * dt; S.th += S.thv * dt;
      if (Math.abs(S.servo - S.th) < 0.05 && Math.abs(S.thv) < 0.5) { S.th = S.servo; S.thv = 0; S.servo = null; if (S.th > 0.5) start(); }
    } else if (S.running) {
      S.rem -= dt * S.speed; S.th = Math.max(0, S.rem / 10);
      if (S.rem <= 0) ringBell();
    }
    // escapement: balance wheel runs while the spring is wound and not held
    const escaping = S.running && S.held === null;
    if (escaping || Math.abs(S.balV) > 0.05 || Math.abs(S.bal) > 0.02) {
      const sp = escaping ? Math.min(S.speed, 4) : 1;
      for (let i = 0; i < sp; i++) {
        const prev = S.bal;
        S.balV += (-BAL_W * BAL_W * S.bal - 1.4 * S.balV) * dt; S.bal += S.balV * dt;
        if (escaping && Math.sign(prev) !== Math.sign(S.bal)) { const want = BAL_W * 2.4; S.balV = Math.sign(S.balV) * Math.max(Math.abs(S.balV), want * 0.9 + 0.1 * Math.abs(S.balV)); tick(); }
      }
    }
    S.flickV += (-1600 * S.flick - 22 * S.flickV) * dt; S.flick += S.flickV * dt;
    S.shakeV += (-2200 * S.shake - 30 * S.shakeV) * dt; S.shake += S.shakeV * dt;
    // bell: hammer trills at ~15 Hz while ringing, each strike kicks the egg's rocking
    if (S.ring > 0) {
      S.ring -= dt; S.strike -= dt;
      if (S.strike <= 0) { S.strike = 1 / 15; S.hammer = 1; S.rockV += (S.rockV >= 0 ? 1 : -1) * 0.28 * Math.min(1, S.ring); S.shakeV += (Math.random() - 0.5) * 40; ding(); if (S.rings.length < 6) S.rings.push({ r: 0, a: 0.8 }); }
      if (S.ring <= 0) { S.ring = 0; lastSec = -1; }
    }
    S.hammer = Math.max(0, S.hammer - dt * 18);
    const wr = 2 * Math.PI * 1.3;
    S.rockV += (-wr * wr * Math.sin(S.rock) - 2.2 * S.rockV) * dt; S.rock += S.rockV * dt; S.rock = clamp(S.rock, -0.35, 0.35);
    for (let i = S.rings.length - 1; i >= 0; i--) { const r = S.rings[i]; r.r += 60 * dt; r.a -= 1.6 * dt; if (r.a <= 0) S.rings.splice(i, 1); }
  };
  const moving = () => S.held !== null || S.servo !== null || S.running || S.ring > 0 || S.rings.length || Math.abs(S.rockV) > 0.01 || Math.abs(S.rock) > 0.002 ||
    Math.abs(S.balV) > 0.05 || Math.abs(S.flickV) > 0.05 || Math.abs(S.shakeV) > 0.05 || Math.abs(S.thv) > 0.05;

  /* ---------- drawing ---------- */
  const eggPath = (from, to) => {   // y-range slice of the egg outline as a closed path
    g.beginPath(); let first = true;
    for (const [x, y] of outline) { const yy = CY + y; if (yy < from || yy > to) continue; first ? g.moveTo(CX + x, yy) : g.lineTo(CX + x, yy); first = false; }
    g.lineTo(CX + halfW(to), to); g.lineTo(CX - halfW(to), to);
    for (let k = outline.length - 1; k >= 0; k--) { const [x, y] = outline[k]; const yy = CY + y; if (yy < from || yy > to) continue; g.lineTo(CX - x, yy); }
    g.closePath();
  };
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
    const bottom = CY + A, pivotY = bottom - RB;
    // contact shadow (stays on the table, shifts as the egg rolls)
    g.fillStyle = light ? "rgba(40,30,10,.16)" : "rgba(0,0,0,.42)"; g.beginPath(); g.ellipse(CX + RB * S.rock * 1.1, bottom + 2, 70 - Math.abs(S.rock) * 30, 8, 0, 0, Math.PI * 2); g.fill();
    g.save();
    g.translate(CX + RB * S.rock + S.shake * 0.25, pivotY); g.rotate(S.rock); g.translate(-CX, -pivotY);
    // ring arcs
    for (const r of S.rings) { g.strokeStyle = light ? `rgba(23,23,20,${r.a * 0.5})` : `rgba(242,241,234,${r.a * 0.5})`; g.lineWidth = 1.4;
      for (const s of [-1, 1]) { g.beginPath(); g.arc(CX + s * (B + 8), CY - 70, 12 + r.r * 0.5, s < 0 ? Math.PI * 0.9 : -Math.PI * 0.1, s < 0 ? Math.PI * 1.25 : Math.PI * 0.25, s > 0 ? false : false); g.stroke(); } }
    // bottom half: ceramic body
    let gr = g.createRadialGradient(CX - 40, CY + 10, 10, CX, CY + 40, B * 1.3);
    gr.addColorStop(0, "#fbf6ea"); gr.addColorStop(0.55, "#efe4cc"); gr.addColorStop(1, "#c9b48e");
    eggPath(SEAM, CY + A + 1); g.fillStyle = gr; g.fill();
    // porthole with the balance wheel
    const px = CX, py = CY + 76, pr = 26;
    g.fillStyle = "#1d1c18"; g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 3; g.beginPath(); g.arc(px, py, pr + 1.5, 0, Math.PI * 2); g.stroke();
    g.save(); g.translate(px, py);
    g.strokeStyle = "rgba(208,255,65,.55)"; g.lineWidth = 0.8; g.beginPath();   // hairspring breathes with the balance
    for (let k = 0; k <= 60; k++) { const a = k * 0.42 + S.bal * (k / 60), r = 2 + k * 0.16; k ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke();
    g.rotate(S.bal);
    g.strokeStyle = "#d9c79c"; g.lineWidth = 2.6; g.beginPath(); g.arc(0, 0, 17, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1.4; for (let k = 0; k < 3; k++) { const a = k * 2.094; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 17, Math.sin(a) * 17); g.stroke(); }
    g.fillStyle = "#d9c79c"; for (let k = 0; k < 6; k++) { const a = k * 1.047 + 0.5; g.beginPath(); g.arc(Math.cos(a) * 17, Math.sin(a) * 17, 1.4, 0, Math.PI * 2); g.fill(); }
    g.restore();
    g.fillStyle = "rgba(255,255,255,.12)"; g.beginPath(); g.ellipse(px - 9, py - 11, 10, 5, -0.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(60,45,20,.5)"; g.lineWidth = 1; g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.stroke();
    // top half: the cap that turns
    const shown = S.th + S.flick * 0.02;
    gr = g.createRadialGradient(CX - 42, CY - 90, 8, CX, CY - 40, B * 1.4);
    gr.addColorStop(0, "#fffaf0"); gr.addColorStop(0.5, "#f3e9d3"); gr.addColorStop(1, "#c7b289");
    eggPath(CY - A - 1, SEAM); g.fillStyle = gr; g.fill();
    g.save(); eggPath(CY - A - 1, SEAM); g.clip();
    for (let k = 0; k < 36; k++) {   // grip flutes roll with the cap
      const a = ((k * 10 - shown) * Math.PI) / 180, c = Math.cos(a); if (c < 0.05) continue;
      g.strokeStyle = `rgba(120,95,50,${0.16 * c})`; g.lineWidth = 1.6 * c;
      g.beginPath(); for (let y = CY - A + 22; y <= BAND - 22; y += 6) { const xx = CX + halfW(y) * 0.97 * Math.sin(a); y === CY - A + 22 ? g.moveTo(xx, y) : g.lineTo(xx, y); } g.stroke();
    }
    // the minute band: printed on a cylinder, foreshortened
    g.font = `600 13px ui-monospace, "Geist Mono", monospace`; g.textAlign = "center"; g.textBaseline = "middle";
    for (let m = 0; m < 60; m++) {
      const a = ((m * 6 - shown) * Math.PI) / 180, c = Math.cos(a); if (c < 0.06) continue;
      const x = CX + RBAND * Math.sin(a), y = BAND + 4 * c;
      g.fillStyle = `rgba(23,23,20,${0.85 * c})`; g.strokeStyle = `rgba(23,23,20,${0.6 * c})`; g.lineWidth = m % 5 ? 0.8 : 1.3;
      g.beginPath(); g.moveTo(x, y + 10); g.lineTo(x, y + (m % 5 ? 15 : 18)); g.stroke();
      if (m % 5 === 0) { g.save(); g.translate(x, y - 2); g.scale(Math.max(0.1, c), 1); g.fillText(String(m), 0, 0); g.restore(); }
    }
    g.restore();
    // seam + index arrow
    g.strokeStyle = "rgba(80,60,30,.45)"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(CX - halfW(SEAM), SEAM); g.lineTo(CX + halfW(SEAM), SEAM); g.stroke();
    g.strokeStyle = "rgba(255,255,255,.4)"; g.lineWidth = 1; g.beginPath(); g.moveTo(CX - halfW(SEAM + 2), SEAM + 2); g.lineTo(CX + halfW(SEAM + 2), SEAM + 2); g.stroke();
    g.fillStyle = "#d0ff41"; g.strokeStyle = "#171714"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(CX, SEAM + 3); g.lineTo(CX - 7, SEAM + 15); g.lineTo(CX + 7, SEAM + 15); g.closePath(); g.fill(); g.stroke();
    // bell button on top, the hammer lifts it as it strikes
    g.fillStyle = "#e3d5b4"; g.beginPath(); g.ellipse(CX, CY - A + 3 - S.hammer * 3, 16, 5, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(80,60,30,.35)"; g.stroke();
    g.restore();
  };

  /* ---------- loop ---------- */
  let raf = 0, last = 0, visible = false, dead = false, pausedAt = 0, endTimer = 0, rmTimer = 0, everSeen = false;
  const frame = (now) => {
    raf = 0; if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const n = Math.ceil(dt / (1 / 240)); for (let i = 0; i < n; i++) physics(dt / n);
    draw(); ui();
    if (moving()) raf = requestAnimationFrame(frame);
  };
  const kick = () => {
    if (dead || !visible || document.hidden) return;
    if (pausedAt && S.running) { S.rem -= (performance.now() - pausedAt) / 1000; if (S.rem <= 0) ringBell(); } pausedAt = 0; clearTimeout(endTimer);
    if (RM) { rmLoop(); return; }
    if (!raf) { last = 0; raf = requestAnimationFrame(frame); }
  };
  const stop = () => {
    cancelAnimationFrame(raf); raf = 0; clearTimeout(rmTimer); rmTimer = 0;
    if (S.running && !pausedAt) { pausedAt = performance.now(); clearTimeout(endTimer); endTimer = setTimeout(() => { if (S.running) say(`Time's up${S.preset ? `: ${S.preset} eggs are ready` : ""}.`); }, Math.max(0, S.rem * 1000)); }
  };
  // reduced motion: no balance wheel or rocking; the cap jumps to the set time and the clock updates once a second
  const rmLoop = () => {
    clearTimeout(rmTimer); rmTimer = 0; if (dead || !visible || document.hidden) return;
    const now = performance.now(), dt = last ? (now - last) / 1000 : 0; last = now;
    if (S.running) { S.rem -= dt * S.speed; S.th = Math.max(0, S.rem / 10); if (S.rem <= 0) { ringBell(); S.rings = [{ r: 30, a: 0.9 }]; } }
    if (S.ring > 0) { S.ring -= dt; if (S.ring <= 0) { S.ring = 0; S.rings = []; lastSec = -1; } }
    S.bal = 0.4; S.rock = 0; S.shake = 0; S.flick = 0;
    draw(); ui();
    if (S.running || S.ring > 0) rmTimer = setTimeout(rmLoop, S.speed > 1 ? 100 : 500);
  };

  /* ---------- actions ---------- */
  const start = () => { if (S.th < 0.5) { S.th = 0; S.running = false; return; } S.rem = S.th * 10; S.running = true; lastSec = -1; say(`Timer running: ${fmt(S.rem)}.`); };
  const setTo = (min, name) => {
    hush(); S.preset = name || null; S.running = false; const deg = clamp(min * 6, 0, MAXDEG);
    chips.forEach((c) => c.classList.toggle("is-on", name && c.dataset.etPreset === String(min)));
    if (RM) { S.th = deg; S.servo = null; if (deg > 0) start(); else say("Timer cleared."); last = 0; rmLoop(); return; }
    S.servo = deg; if (deg === 0) say("Unwinding: timer cleared."); kick();
  };
  chips.forEach((c) => on(c, "click", () => { ensureAudio(); setTo(parseFloat(c.dataset.etPreset), c.firstChild.textContent.trim().toLowerCase()); }));
  const ensureAudio = () => { if (soundOn && ac && ac.state === "suspended") ac.resume(); };
  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn && !ac) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ac = new AC(); else { soundOn = false; soundLabel.textContent = "No audio"; return; } }
    if (soundOn) ac.resume?.();
    soundBtn.setAttribute("aria-checked", String(soundOn)); soundLabel.textContent = soundOn ? "Sound on" : "Sound off";
  });
  const ff = (onoff) => {
    if (onoff && !S.running) { if (S.ring === 0) say("Wind the timer first."); return; }
    S.speed = onoff ? 60 : 1; ffBtn.setAttribute("aria-pressed", String(onoff));
    if (onoff) say("Fast-forwarding, one minute a second."); kick();
  };
  on(ffBtn, "pointerdown", (e) => { e.preventDefault(); ffBtn.setPointerCapture?.(e.pointerId); ensureAudio(); ff(true); });
  on(ffBtn, "pointerup", () => ff(false)); on(ffBtn, "pointercancel", () => ff(false));
  on(ffBtn, "keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); ff(true); } });
  on(ffBtn, "keyup", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); ff(false); } });
  on(ffBtn, "click", (e) => e.preventDefault());

  on(dial, "pointerdown", (e) => {
    ensureAudio();
    if (S.ring > 0) { hush(); return; }
    S.held = e.pointerId; S.x0 = e.clientX; S.th0 = S.th; S.hand = S.th; S.servo = null; S.running = false; S.preset = null; dial.classList.add("is-held");
    chips.forEach((c) => c.classList.remove("is-on")); dial.setPointerCapture?.(e.pointerId); kick();
  });
  on(dial, "pointermove", (e) => {
    if (S.held !== e.pointerId) return;
    S.hand = S.th0 + ((S.x0 - e.clientX) / (RBAND * sc)) * (180 / Math.PI) * 0.9;
    if (RM) { S.th = clamp(S.hand, 0, MAXDEG); draw(); lastSec = -1; ui(); }
  });
  const up = (e) => {
    if (S.held !== e.pointerId) return; S.held = null; dial.classList.remove("is-held");
    if (Math.abs(S.th - S.th0) < 0.3 && Math.abs(e.clientX - S.x0) < 4) { /* tap */ }
    S.th = clamp(S.th, 0, MAXDEG); start(); if (!S.running) say("Timer cleared."); kick();
  };
  on(dial, "pointerup", up); on(dial, "pointercancel", up);
  on(dial, "keydown", (e) => {
    const cur = (S.servo ?? S.th) / 6; let to = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") to = Math.floor(cur + 1.0001); else if (e.key === "ArrowLeft" || e.key === "ArrowDown") to = Math.ceil(cur - 1.0001);
    else if (e.key === "PageUp") to = cur + 5; else if (e.key === "PageDown") to = cur - 5; else if (e.key === "Home") to = 0; else if (e.key === "End") to = 60;
    else if (e.key === "Enter" || e.key === " " || e.key === "Escape") { e.preventDefault(); if (S.ring > 0) hush(); return; }
    else return;
    e.preventDefault(); ensureAudio(); setTo(clamp(to, 0, 60)); say(`${Math.round(clamp(to, 0, 60))} minutes.`);
  });

  const ro = new ResizeObserver(layout); ro.observe(rig);
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible) { if (!everSeen) { everSeen = true; setTo(6.5, "jammy"); } kick(); } else stop();
  });
  io.observe(rig);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  const mo = new MutationObserver(layout); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  layout(); ui();
  host.eggTimer = { set: (min) => setTo(min), remaining: () => (S.running ? S.rem : S.th * 10) };

  return () => {
    dead = true; stop(); clearTimeout(endTimer); offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); mo.disconnect();
    try { ac?.close(); } catch (_) {}
    delete host.eggTimer;
  };
}
