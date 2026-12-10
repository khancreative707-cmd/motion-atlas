import { clamp, reduced } from "../../js/core.js";

// Turntable Scrub — a podcast transport on a record deck.
// Platter: flywheel under a torque-limited motor (start MOTOR rad/s², brake BRAKE rad/s², proportional near speed).
// Record: light disc on a felt slipmat; Coulomb friction (MAT, smoothed sign) couples it to the platter both ways,
// so a held record loads the platter (it runs ~10% slow: watch the strobe dots drift) and a let-go or flicked record
// is hauled back to 33⅓ by the mat. Media time integrates the RECORD's angle (1 rev = 1.8 s) while the stylus is down.
// Tonearm: the groove spirals inward, so the stylus radius is the time. Grab the arm = lift + seek, a cue that lowers
// on a viscous lever; chapters swing the arm over on a soft spring. Arm geometry is solved by the law of cosines.

const W0 = (33.333 / 60) * Math.PI * 2;  // rad/s
const MOTOR = 6.5, BRAKE = 3.6, KM = 12, MAT = 16, LOAD = 4.4;
const STEP = 1 / 120;
const C = { x: 250, y: 250 }, R_REC = 200, R_LAB = 62, R_OUT = 192, R_IN = 80;
const P = { x: 530, y: 80 }, L = 300;
const D = Math.hypot(C.x - P.x, C.y - P.y), TH_C = Math.atan2(C.y - P.y, C.x - P.x);
const angleForR = (r) => TH_C - Math.acos(clamp((D * D + L * L - r * r) / (2 * D * L), -1, 1));
const stylus = (a) => ({ x: P.x + L * Math.cos(a), y: P.y + L * Math.sin(a) });
const rForAngle = (a) => { const s = stylus(a); return Math.hypot(s.x - C.x, s.y - C.y); };
const A_REST = (95 * Math.PI) / 180, A_OUT = angleForR(R_OUT + 3), A_IN = angleForR(R_IN);
const CHAPTERS = [[0, "Cold open"], [96, "Why pages got heavy"], [312, "A 2G afternoon"], [585, "Budgets, not vibes"], [842, "Ship the slow version"]];
const fmt = (s) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const sgn = (x, w) => clamp(x / w, -1, 1);
let STROBE = null;
if (typeof Path2D !== "undefined") { STROBE = new Path2D(); for (let i = 0; i < 72; i++) { const q = (i / 72) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q); STROBE.moveTo(-0.9 * c + 208 * s, -0.9 * s - 208 * c); STROBE.lineTo(0.9 * c + 208 * s, 0.9 * s - 208 * c); STROBE.lineTo(0.9 * c + 213 * s, 0.9 * s - 213 * c); STROBE.lineTo(-0.9 * c + 213 * s, -0.9 * s - 213 * c); STROBE.closePath(); } }

function makeSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const master = ctx.createGain(); master.gain.value = 0.12; master.connect(ctx.destination);
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.12 + (Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.9 : 0);
  const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 3200; bp.Q.value = 0.6;
  const ng = ctx.createGain(); ng.gain.value = 0; noise.connect(bp); bp.connect(ng); ng.connect(master);
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400;
  const tg = ctx.createGain(); tg.gain.value = 0; lp.connect(tg); tg.connect(master);
  const o1 = ctx.createOscillator(); o1.type = "triangle"; o1.frequency.value = 196;
  const o2 = ctx.createOscillator(); o2.type = "sawtooth"; o2.frequency.value = 293.7;
  const o2g = ctx.createGain(); o2g.gain.value = 0.18; o1.connect(lp); o2.connect(o2g); o2g.connect(lp);
  noise.start(); o1.start(); o2.start();
  return {
    ctx,
    set(rate, down, t) {
      const now = ctx.currentTime, r = Math.min(2.5, Math.abs(rate));
      const note = [196, 220, 246.9, 196, 174.6, 220][Math.floor(Math.max(0, t) / 1.8) % 6];
      o1.frequency.setTargetAtTime(Math.max(20, note * r), now, 0.015);
      o2.frequency.setTargetAtTime(Math.max(20, note * 1.5 * r), now, 0.015);
      tg.gain.setTargetAtTime(down ? 0.55 * Math.min(1, r) : 0, now, 0.02);
      ng.gain.setTargetAtTime(down ? 0.5 * Math.min(1, 0.25 + r) : 0, now, 0.03);
      noise.playbackRate.setTargetAtTime(Math.max(0.05, r), now, 0.02);
    },
    close() { try { noise.stop(); o1.stop(); o2.stop(); } catch {} ctx.close().catch(() => {}); },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-turntable-scrub");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const canvas = q("[data-tt-canvas]"), plinth = q(".tt-plinth"), recEl = q("[data-tt-record]"), armEl = q("[data-tt-arm]");
  const timeEl = q("[data-tt-time]"), lenEl = q("[data-tt-len]"), stateEl = q("[data-tt-state]"), pitchEl = q("[data-tt-pitch]"), rpmEl = q("[data-tt-rpm]");
  const playBtn = q("[data-tt-play]"), soundBtn = q("[data-tt-sound]"), soundLabel = q("[data-tt-sound-label]"), live = q("[data-tt-live]"), list = q("[data-tt-chapters]");
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const T = Math.max(60, parseFloat(host.dataset.length) || 1080);
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const rForT = (t) => R_OUT - (R_OUT - R_IN) * clamp(t / T, 0, 1);
  const tForR = (r) => clamp(((R_OUT - r) / (R_OUT - R_IN)) * T, 0, T);
  lenEl.textContent = fmt(T);
  [recEl, armEl].forEach((e) => e.setAttribute("aria-valuemax", String(Math.round(T))));

  /* ---------- chapters ---------- */
  const chItems = CHAPTERS.filter((c) => c[0] < T).map(([at, name], i) => {
    const li = document.createElement("li");
    li.innerHTML = `<button type="button"><span class="tt-n">${String(i + 1).padStart(2, "0")}</span><span class="tt-name"></span><span class="tt-lead" aria-hidden="true"></span><span class="tt-at">${fmt(at)}</span></button>`;
    li.querySelector(".tt-name").textContent = name;
    li.querySelector("button").setAttribute("aria-label", `Chapter ${i + 1}, ${name}, at ${fmt(at)}`);
    list.append(li);
    return { at, name, li, btn: li.querySelector("button") };
  });

  /* ---------- state ---------- */
  let t = 0, thP = 0, wP = 0, thR = 0.6, wR = 0, motorOn = false, strobe = 0;
  let a = A_REST, av = 0, h = 0.55, aT = A_REST, mode = "rest", cueReturn = false, shake = 0;
  let heldRec = false, heldArm = false, pend = 0, wHand = 0, lastMoveT = 0, lastPhi = 0, armOff = 0;
  let sound = null, raf = 0, last = 0, acc = 0, visible = true, alive = true, lastDraw = 0, lastEmit = -1;

  /* ---------- canvas layers ---------- */
  let S = 1, recLayer = null, sheenLayer = null, labelImg = null, imgReady = false;
  const img = new Image(); img.decoding = "async";
  img.onload = () => { imgReady = true; if (alive) { buildRecord(); draw(true); } };
  img.src = new URL("../../assets/img/silk-sm.webp", import.meta.url).href;
  labelImg = img;

  function buildRecord() {
    const px = Math.max(2, Math.round(R_REC * 2 * S));
    const c = document.createElement("canvas"); c.width = c.height = px;
    const g = c.getContext("2d"); g.scale(S, S); g.translate(R_REC, R_REC);
    g.beginPath(); g.arc(0, 0, R_REC, 0, Math.PI * 2); g.fillStyle = "#0c0c0b"; g.fill();
    // grooves: hairline rings, faint randomness, smooth lead-in / lead-out and track gaps at chapter starts
    let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const gaps = chItems.slice(1).map((c) => rForT(c.at));
    for (let r = R_OUT; r > R_IN; r -= 1.15) {
      if (gaps.some((gr) => Math.abs(gr - r) < 1.9)) continue;
      g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2);
      g.strokeStyle = `rgba(255,255,255,${0.025 + rnd() * 0.035})`; g.lineWidth = 0.55; g.stroke();
    }
    for (const gr of gaps) { g.beginPath(); g.arc(0, 0, gr, 0, Math.PI * 2); g.strokeStyle = "rgba(0,0,0,.55)"; g.lineWidth = 3.4; g.stroke(); }
    g.beginPath(); g.arc(0, 0, R_REC - 2, 0, Math.PI * 2); g.strokeStyle = "rgba(255,255,255,.08)"; g.lineWidth = 1.5; g.stroke();
    // label
    g.save(); g.beginPath(); g.arc(0, 0, R_LAB, 0, Math.PI * 2); g.clip();
    g.fillStyle = "#d9d3c0"; g.fillRect(-R_LAB, -R_LAB, R_LAB * 2, R_LAB * 2);
    if (imgReady && labelImg.naturalWidth) {
      const k = Math.max((R_LAB * 2) / labelImg.naturalWidth, (R_LAB * 2) / labelImg.naturalHeight);
      const w = labelImg.naturalWidth * k, hh = labelImg.naturalHeight * k;
      g.drawImage(labelImg, -w / 2, -hh / 2, w, hh);
      g.fillStyle = "rgba(15,15,13,.38)"; g.fillRect(-R_LAB, -R_LAB, R_LAB * 2, R_LAB * 2);
    }
    g.restore();
    g.fillStyle = "#f2f1ea"; g.textAlign = "center";
    g.font = "italic 600 19px Fraunces, Georgia, serif"; g.fillText("atlas fm", 0, -20);
    g.font = "600 7px 'Geist Mono', ui-monospace, monospace"; g.fillText("SIDE A  ·  33⅓", 0, 34);
    g.beginPath(); g.arc(0, -R_LAB + 9, 4, 0, Math.PI * 2); g.fillStyle = "#d0ff41"; g.fill();
    g.beginPath(); g.arc(0, 0, R_LAB, 0, Math.PI * 2); g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 1; g.stroke();
    recLayer = c;
    // stationary sheen: anisotropic highlight from the room light, it never rotates with the record
    const s = document.createElement("canvas"); s.width = s.height = px;
    const sg = s.getContext("2d"); sg.scale(S, S); sg.translate(R_REC, R_REC);
    if (sg.createConicGradient) {
      const cg = sg.createConicGradient(-0.5, 0, 0);
      [[0, 0], [0.06, 0.2], [0.11, 0], [0.5, 0], [0.56, 0.13], [0.61, 0], [1, 0]].forEach(([o, al]) => cg.addColorStop(o, `rgba(255,255,255,${al})`));
      sg.fillStyle = cg;
    } else { const rg = sg.createRadialGradient(-60, -80, 10, 0, 0, R_REC); rg.addColorStop(0, "rgba(255,255,255,.14)"); rg.addColorStop(1, "rgba(255,255,255,0)"); sg.fillStyle = rg; }
    sg.beginPath(); sg.arc(0, 0, R_REC - 1, 0, Math.PI * 2); sg.arc(0, 0, R_LAB + 4, 0, Math.PI * 2, true); sg.fill("evenodd");
    sheenLayer = s;
  }

  function resize() {
    const w = plinth.clientWidth; if (!w) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round((w * 500 / 600) * dpr);
    S = canvas.width / 600; buildRecord(); draw(true);
  }

  function drawArm(aa, lift) {
    const g = ctx;
    const off = 5 + lift * 12;
    // shadow
    const ss = stylus(aa);
    g.save(); g.globalAlpha = 0.32 - lift * 0.1; g.strokeStyle = "#000"; g.lineCap = "round";
    g.lineWidth = 9 + lift * 3; g.beginPath(); g.moveTo(P.x + off - Math.cos(aa) * 50, P.y + off * 1.3 - Math.sin(aa) * 50); g.lineTo(ss.x + off, ss.y + off * 1.3); g.stroke();
    g.restore();
    // counterweight
    const cx = P.x - Math.cos(aa) * 52, cy = P.y - Math.sin(aa) * 52;
    g.save(); g.translate(cx, cy); g.rotate(aa);
    const cw = g.createLinearGradient(0, -17, 0, 17); cw.addColorStop(0, "#9b988d"); cw.addColorStop(0.45, "#e4e1d6"); cw.addColorStop(1, "#4a4943");
    g.fillStyle = cw; g.beginPath(); g.roundRect ? g.roundRect(-16, -16, 30, 32, 5) : g.rect(-16, -16, 30, 32); g.fill();
    g.fillStyle = "rgba(0,0,0,.35)"; for (let i = -12; i <= 10; i += 4) g.fillRect(i, -16, 1, 32);
    g.restore();
    // tube
    g.save(); g.lineCap = "round";
    g.strokeStyle = "#cfccc1"; g.lineWidth = 6.5; g.beginPath(); g.moveTo(P.x, P.y); g.lineTo(ss.x - Math.cos(aa) * 26, ss.y - Math.sin(aa) * 26); g.stroke();
    g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(P.x - 1, P.y - 2); g.lineTo(ss.x - Math.cos(aa) * 26 - 1, ss.y - Math.sin(aa) * 26 - 2); g.stroke();
    g.restore();
    // headshell (offset angle), grows a hair when lifted
    g.save(); g.translate(ss.x, ss.y); g.rotate(aa - 0.38); const k = 1 + lift * 0.07; g.scale(k, k);
    g.fillStyle = "#2a2926"; g.beginPath(); g.roundRect ? g.roundRect(-34, -9, 40, 18, 3) : g.rect(-34, -9, 40, 18); g.fill();
    g.fillStyle = "#d0ff41"; g.fillRect(-30, -9, 9, 18);
    g.fillStyle = "#cfccc1"; g.fillRect(-6, -3, 22, 6); // finger lift
    g.fillStyle = "#111"; g.beginPath(); g.arc(0, 0, 2.4, 0, Math.PI * 2); g.fill();
    g.restore();
    // pivot gimbal
    g.save();
    const pv = g.createRadialGradient(P.x - 6, P.y - 8, 2, P.x, P.y, 22); pv.addColorStop(0, "#e9e6dc"); pv.addColorStop(1, "#55534c");
    g.fillStyle = pv; g.beginPath(); g.arc(P.x, P.y, 17, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#1c1b18"; g.beginPath(); g.arc(P.x, P.y, 6, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  function draw(force) {
    if (!recLayer) return;
    const now = performance.now();
    if (RM && !force && now - lastDraw < 240) return;
    lastDraw = now;
    const g = ctx;
    g.setTransform(S, 0, 0, S, 0, 0);
    g.clearRect(0, 0, 600, 500);
    // arm base plate + rest post
    g.fillStyle = "#24231f"; g.beginPath(); g.arc(P.x, P.y, 40, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(255,255,255,.06)"; g.lineWidth = 1; g.stroke();
    const rs = stylus(A_REST - 0.03);
    // platter + strobe rim
    g.fillStyle = "#3a3934"; g.beginPath(); g.arc(C.x, C.y, 214, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#1a1a17"; g.beginPath(); g.arc(C.x, C.y, 206, 0, Math.PI * 2); g.fill();
    const lit = motorOn && !RM;
    const ph = lit ? strobe : thP;
    g.fillStyle = lit ? "#d0ff41" : "#77756b";
    g.save(); g.translate(C.x, C.y); g.rotate(RM ? 0 : ph); if (STROBE) g.fill(STROBE); g.restore();
    // record (rotates), sheen (does not)
    const rec = RM ? 0 : thR;
    g.save(); g.translate(C.x, C.y); g.rotate(rec); g.drawImage(recLayer, -R_REC, -R_REC, R_REC * 2, R_REC * 2); g.restore();
    g.save(); g.globalCompositeOperation = "screen"; g.drawImage(sheenLayer, C.x - R_REC, C.y - R_REC, R_REC * 2, R_REC * 2); g.restore();
    // groove position marker under the stylus (playhead ring)
    if (mode === "down" || heldArm || mode === "cue" || mode === "lowering") {
      const rr = mode === "down" ? rForT(t) : rForAngle(a);
      if (rr > R_IN - 2 && rr < R_OUT + 4) { g.beginPath(); g.arc(C.x, C.y, rr, 0, Math.PI * 2); g.strokeStyle = "rgba(208,255,65,.16)"; g.lineWidth = 1; g.stroke(); }
    }
    // spindle
    const sp = g.createRadialGradient(C.x - 2, C.y - 3, 0.5, C.x, C.y, 6); sp.addColorStop(0, "#fff"); sp.addColorStop(1, "#6d6b63");
    g.fillStyle = sp; g.beginPath(); g.arc(C.x, C.y, 5.5, 0, Math.PI * 2); g.fill();
    // rest post
    g.fillStyle = "#151513"; g.beginPath(); g.arc(rs.x, rs.y, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#4a4943"; g.beginPath(); g.arc(rs.x, rs.y, 5, 0, Math.PI * 2); g.fill();
    // cue lever
    g.save(); g.translate(P.x - 4, P.y + 66); g.fillStyle = "#24231f"; g.fillRect(-10, -16, 20, 32);
    g.fillStyle = "#cfccc1"; g.fillRect(-7, 8 - h * 20, 14, 6); g.restore();
    g.fillStyle = "#6f6d64"; g.font = "600 7px 'Geist Mono', monospace"; g.textAlign = "center"; g.fillText("CUE", P.x - 4, P.y + 94);
    // arm with a touchdown shake
    drawArm(a + Math.sin(shake * 40) * shake * 0.01, h);
  }

  /* ---------- readouts ---------- */
  let shownSec = -1, shownState = "", shownPitch = "", shownCh = -1, sayT = 0;
  const say = (m) => { clearTimeout(sayT); sayT = setTimeout(() => { if (alive) live.textContent = m; }, 350); };
  function readouts() {
    const sec = Math.floor(t);
    if (sec !== shownSec) {
      shownSec = sec; timeEl.textContent = fmt(t);
      const vt = fmt(t);
      recEl.setAttribute("aria-valuenow", String(sec)); recEl.setAttribute("aria-valuetext", vt);
      armEl.setAttribute("aria-valuenow", String(sec)); armEl.setAttribute("aria-valuetext", mode === "rest" ? `${vt}, arm on rest` : vt);
    }
    const down = mode === "down";
    let st = mode === "rest" ? "arm on rest" : mode === "cue" || mode === "lowering" ? "cueing" : heldArm ? "seeking" : heldRec ? "scratching"
      : t >= T - 0.01 ? "run-out" : !motorOn && Math.abs(wR) > 0.05 ? "slowing" : !motorOn ? "paused" : wP < W0 * 0.97 ? "spinning up" : "playing";
    if (st !== shownState) {
      shownState = st; stateEl.textContent = st;
      host.classList.toggle("is-playing", st === "playing" || st === "scratching");
      if (["playing", "paused", "arm on rest", "run-out"].includes(st)) say(st === "playing" ? `Playing from ${fmt(t)}` : st === "paused" ? `Paused at ${fmt(t)}` : st === "run-out" ? "End of side A" : "Arm on rest, stopped");
    }
    const rate = down ? wR / W0 : wP / W0;
    const pct = motorOn || down ? (rate - 1) * 100 : 0;
    const ptxt = !motorOn && !down ? "±0.0%" : Math.abs(pct) < 0.05 ? "±0.0%" : (pct > 0 ? "+" : "−") + Math.min(999, Math.abs(pct)).toFixed(1) + "%";
    if (ptxt !== shownPitch) { shownPitch = ptxt; pitchEl.textContent = ptxt; host.classList.toggle("is-off", motorOn && Math.abs(pct) > 1.5); rpmEl.textContent = `${(Math.max(0, wP) / W0 * 33.333).toFixed(1)} rpm`; }
    let ci = 0; chItems.forEach((c, i) => { if (t >= c.at - 0.01) ci = i; });
    if (ci !== shownCh) { if (shownCh >= 0 && down) say(`Chapter ${ci + 1}, ${chItems[ci].name}`); shownCh = ci; chItems.forEach((c, i) => c.li.classList.toggle("is-now", i === ci)); }
    if (Math.abs(t - lastEmit) > 0.05 || st !== "playing") { lastEmit = t; host.dispatchEvent(new CustomEvent("tt:time", { detail: { time: t, rate: down ? rate : 0, state: st } })); }
    if (sound) sound.set(down ? rate : 0, down && !heldArm, t);
  }

  /* ---------- physics ---------- */
  function step(dt) {
    const tgt = motorOn ? W0 : 0;
    const e = tgt - wP;
    let accP = e > 0 ? Math.min(MOTOR, KM * e) : Math.max(-BRAKE, KM * e);
    if (RM) { wP = tgt; accP = 0; }
    const rel = wP - wR;
    if (heldRec) {
      accP -= LOAD * sgn(wP - wHand, 0.4) * (wP > 0.02 || motorOn ? 1 : 0);
      if (performance.now() - lastMoveT > 60) wHand *= Math.exp(-dt * 18);
      wR = wHand; thR += pend; if (mode === "down") t += pend / W0; pend = 0;
    } else {
      if (RM) wR = wP; else wR += MAT * sgn(rel, 0.25) * dt;   // smoothed Coulomb: width chosen so explicit Euler stays stable (MAT·dt/w < 1)
      accP -= MAT * 0.18 * sgn(rel, 0.25);
      thR += wR * dt;
      if (mode === "down") t += (wR / W0) * dt;
    }
    if (!RM) wP = Math.max(0, wP + accP * dt);
    thP += wP * dt;
    strobe += (wP - W0) * dt;
    if (t > T) { t = T; if (mode === "down" && !heldRec) { cue(A_REST, true); motorOn = false; syncPlay(); } }
    if (t < 0) t = 0;
    shake *= Math.exp(-dt * 7);

    // arm
    if (mode === "down") { a = angleForR(rForT(t)); h += (0 - h) * Math.min(1, dt * 20); av = 0; }
    else if (heldArm) {
      h += (1 - h) * Math.min(1, dt * 14);
      if (RM) { a = aT; av = 0; } else { av += (260 * (aT - a) - 2 * 0.75 * Math.sqrt(260) * av) * dt; a += av * dt; }
    } else if (mode === "cue") {
      h += (1 - h) * Math.min(1, dt * (RM ? 99 : 9));
      if (RM) { a = aT; av = 0; }
      else if (h > 0.82) { av += (55 * (aT - a) - 2 * 0.95 * Math.sqrt(55) * av) * dt; a += av * dt; }
      if (Math.abs(aT - a) < 0.0025 && Math.abs(av) < 0.02 && h > 0.8) {
        a = aT; av = 0;
        if (cueReturn) { mode = "rest"; cueReturn = false; } else mode = "lowering";
      }
    } else if (mode === "lowering") {
      h -= (2.4 * h + 0.18) * dt * (RM ? 40 : 1);   // viscous cue lever: fast at first, gentle at the end
      if (h <= 0) { h = 0; touchdown(); }
    } else if (mode === "rest") { h += (0.55 - h) * Math.min(1, dt * 10); av += (120 * (A_REST - a) - 2 * 0.8 * Math.sqrt(120) * av) * dt; a += av * dt; }
  }
  function touchdown() {
    const r = rForAngle(a);
    if (a < A_OUT - 0.004 || r > R_OUT + 6) { cue(A_REST, true); return; }
    t = tForR(r); mode = "down"; shake = RM ? 0 : 1;
    if (!motorOn) { motorOn = true; syncPlay(); }
  }
  function cue(angle, toRest = false) { aT = angle; cueReturn = toRest; mode = "cue"; kick(); }
  function seek(sec) { cue(angleForR(rForT(clamp(sec, 0, T)))); }

  /* ---------- loop ---------- */
  const busy = () => motorOn || wP > 0.002 || Math.abs(wR) > 0.002 || heldRec || heldArm || mode === "cue" || mode === "lowering" || shake > 0.002
    || (mode === "rest" && (Math.abs(a - A_REST) > 0.0005 || Math.abs(av) > 0.001 || Math.abs(h - 0.55) > 0.002));
  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    acc += dt; while (acc >= STEP) { step(STEP); acc -= STEP; }
    draw(false); readouts();
    if (busy()) kick(); else { last = 0; draw(true); }
  }
  function kick() { if (!raf && visible && !document.hidden && alive) raf = requestAnimationFrame(tick); }
  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };

  /* ---------- pointer ---------- */
  const toL = (e) => { const r = plinth.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * 600, y: ((e.clientY - r.top) / r.height) * 500 }; };
  const nearArm = (p) => {
    const s = stylus(a), vx = s.x - P.x, vy = s.y - P.y, l2 = vx * vx + vy * vy;
    const u = clamp(((p.x - P.x) * vx + (p.y - P.y) * vy) / l2, 0, 1);
    return Math.hypot(p.x - (P.x + u * vx), p.y - (P.y + u * vy)) < 22 || Math.hypot(p.x - s.x, p.y - s.y) < 30;
  };
  const armAngleAt = (p) => Math.atan2(p.y - P.y, p.x - P.x);
  let pid = null;
  on(plinth, "pointerdown", (e) => {
    if (e.button > 0 || pid !== null) return;
    const p = toL(e);
    if (nearArm(p)) {
      heldArm = true; armOff = a - armAngleAt(p); aT = a; mode = "held";
      armEl.focus({ preventScroll: true });
    } else if (Math.hypot(p.x - C.x, p.y - C.y) < R_REC) {
      heldRec = true; lastPhi = Math.atan2(p.y - C.y, p.x - C.x); wHand = wR; lastMoveT = performance.now(); recEl.classList.add("is-held");
      recEl.focus({ preventScroll: true });
    } else return;
    pid = e.pointerId; plinth.setPointerCapture(pid); e.preventDefault(); kick();
  });
  on(plinth, "pointermove", (e) => {
    const p = toL(e);
    if (pid === null) { plinth.style.cursor = nearArm(p) ? "grab" : Math.hypot(p.x - C.x, p.y - C.y) < R_REC ? "grab" : ""; return; }
    if (e.pointerId !== pid) return;
    if (heldArm) { aT = clamp(armAngleAt(p) + armOff, A_REST - 0.02, A_IN); plinth.style.cursor = "grabbing"; }
    else if (heldRec) {
      const phi = Math.atan2(p.y - C.y, p.x - C.x);
      let d = phi - lastPhi; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      const now = performance.now(), dtm = Math.max(0.008, (now - lastMoveT) / 1000);
      // a grab near the spindle is a short lever: scale small radii down so the label doesn't spin wildly
      const lever = clamp(Math.hypot(p.x - C.x, p.y - C.y) / 90, 0.35, 1);
      d *= lever; pend += d; wHand += (d / dtm - wHand) * 0.45; lastPhi = phi; lastMoveT = now; plinth.style.cursor = "grabbing";
    }
    kick();
  });
  const end = (e) => {
    if (pid === null || (e && e.pointerId !== pid)) return;
    pid = null; plinth.style.cursor = "";
    if (heldRec) { heldRec = false; wR = performance.now() - lastMoveT > 60 ? 0 : wHand; recEl.classList.remove("is-held"); }
    if (heldArm) {
      heldArm = false;
      if (aT >= A_OUT - 0.01) { a = RM ? aT : a; mode = "lowering"; } else { mode = "cue"; aT = A_REST; cueReturn = true; motorOn = false; syncPlay(); }
    }
    kick();
  };
  on(plinth, "pointerup", end); on(plinth, "pointercancel", end); on(plinth, "lostpointercapture", end);

  /* ---------- buttons + keys ---------- */
  function syncPlay() { playBtn.setAttribute("aria-pressed", String(motorOn)); playBtn.setAttribute("aria-label", motorOn ? "Stop" : "Play"); }
  function togglePlay() {
    if (motorOn) { motorOn = false; }
    else { motorOn = true; if (mode === "rest" || t >= T - 0.01) { if (t >= T - 0.01) t = 0; seek(t); } }
    syncPlay(); kick();
  }
  on(playBtn, "click", togglePlay);
  chItems.forEach((c) => on(c.btn, "click", () => { motorOn = true; syncPlay(); seek(c.at); }));
  on(armEl, "keydown", (e) => {
    const base = mode === "down" ? t : mode === "rest" ? -10 : tForR(rForAngle(aT));
    let n = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") n = base + 10; else if (e.key === "ArrowLeft" || e.key === "ArrowDown") n = base - 10;
    else if (e.key === "PageUp") n = base + 60; else if (e.key === "PageDown") n = base - 60; else if (e.key === "Home") n = 0; else if (e.key === "End") n = T - 5;
    else if (e.key === " " || e.key === "Enter") { togglePlay(); e.preventDefault(); return; }
    else if (e.key === "Escape") { cue(A_REST, true); motorOn = false; syncPlay(); e.preventDefault(); return; }
    if (n === null) return;
    e.preventDefault(); motorOn = true; syncPlay(); seek(n);
  });
  on(recEl, "keydown", (e) => {
    const dir = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
    if (e.key === " " || e.key === "Enter") { togglePlay(); e.preventDefault(); return; }
    if (!dir) return;
    e.preventDefault();
    if (RM || mode !== "down") { if (mode === "down") t = clamp(t + dir * 2, 0, T); else thR += dir * 2 * W0; draw(true); readouts(); return; }
    // a flick: extra speed whose slip-off under mat friction covers ~2 s of groove (Δv = √(2·MAT·Δθ))
    wR += dir * Math.sqrt(2 * MAT * 2 * W0); kick();
  });
  on(soundBtn, "click", () => {
    if (sound) { sound.close(); sound = null; }
    else { sound = makeSound(); if (sound && sound.ctx.state === "suspended") sound.ctx.resume(); }
    soundBtn.setAttribute("aria-pressed", String(!!sound)); soundLabel.textContent = sound ? "Sound on" : "Sound off";
  });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(resize); ro.observe(plinth);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(host);
  const onVis = () => { if (document.hidden) stop(); else kick(); };
  document.addEventListener("visibilitychange", onVis);
  resize(); readouts();

  host.__tt = { seek: (s) => { motorOn = true; syncPlay(); seek(s); }, play: () => { if (!motorOn) togglePlay(); }, stop: () => { if (motorOn) togglePlay(); }, get time() { return t; } };
  return () => {
    alive = false; stop(); clearTimeout(sayT); ro.disconnect(); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    offs.forEach((u) => u()); list.textContent = "";
    if (sound) sound.close(); sound = null; img.onload = null; delete host.__tt;
  };
}
