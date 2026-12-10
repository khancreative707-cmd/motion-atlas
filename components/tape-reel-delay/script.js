import { clamp, reduced } from "../../js/core.js";

// Tape Reel Delay — undo history as a tape echo.
// Tape position s is measured in takes. The record head prints take s; playback heads sit 1, 2, 3 takes downstream,
// and the echoes behind the headline are literally the takes under those heads (opacity FEEDBACK^k).
// Capstan: servo v' = clamp(KP·(T − s) − KD·v, ±AMAX), |v| ≤ VMAX. Reels: tape packs are conserved (r = √(R0² + K·L)),
// each reel spins toward the speed the tape asks of it through its own inertia (τ grows with r²) plus a slack
// correction; the tape length the reel fails to take/give piles up as slack in its span, and a sprung tension arm
// (θ'' = −ARM_K(θ − θ₀ − G·slack) − 2ζ√ARM_K·θ') soaks it up, so starts and stops make the arms dip and bob.

const FEEDBACK = 0.5, VMAX = 7, AMAX = 60, KP = 140, KD = 21.3, ARM_K = 320, ARM_Z = 0.32, KS = 9;
const STEP = 1 / 240, MAXH = 40;
const W = 640, H = 330, SEG = 78, REC_X = 440, SPAN_Y = 292, X0 = 110, X1 = 530;
const A = { x: 150, y: 118 }, B = { x: 490, y: 118 }, FLANGE = 104, R0 = 30, KPACK = 105, TOTAL = 50, OFF = 6;
const PL = { x: 44, y: 246 }, PR = { x: 596, y: 246 }, ARM = 46, TH0L = -1.05, TH0R = Math.PI + 1.05, GAIN = 0.022;
const G1 = { x: X0, y: SPAN_Y + 9, r: 9 }, G2 = { x: X1, y: SPAN_Y + 9, r: 9 };
const START = [
  { text: "a quiet launch", italic: false, upper: false, marker: false, label: "typed" },
  { text: "A quiet launch", italic: false, upper: false, marker: false, label: "typed" },
  { text: "A quiet launch", italic: true, upper: false, marker: false, label: "italic" },
  { text: "A very quiet launch", italic: true, upper: false, marker: false, label: "typed" },
  { text: "A very quiet launch", italic: true, upper: false, marker: true, label: "marker" },
];

// outer/inner tangent between two circles with signed radii (sign = which side the tape wraps)
function tangent(c1, r1, c2, r2) {
  const dx = c2.x - c1.x, dy = c2.y - c1.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  const a = clamp((r1 - r2) / L, -1, 1), h = Math.sqrt(1 - a * a);
  const nx = a * ux - h * uy, ny = a * uy + h * ux;
  return [{ x: c1.x + r1 * nx, y: c1.y + r1 * ny }, { x: c2.x + r2 * nx, y: c2.y + r2 * ny }];
}

function makeSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const out = ctx.createGain(); out.gain.value = 0.25; out.connect(ctx.destination);
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true;
  const hp = ctx.createBiquadFilter(); hp.type = "bandpass"; hp.frequency.value = 2500; hp.Q.value = 0.5;
  const hg = ctx.createGain(); hg.gain.value = 0; n.connect(hp); hp.connect(hg); hg.connect(out); n.start();
  const delay = ctx.createDelay(1); delay.delayTime.value = 0.26; const fb = ctx.createGain(); fb.gain.value = FEEDBACK;
  const tone = ctx.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = 2400;
  delay.connect(tone); tone.connect(fb); fb.connect(delay); tone.connect(out);
  return {
    ctx,
    speed(v) { hg.gain.setTargetAtTime(Math.min(1, Math.abs(v) / VMAX) * 0.35, ctx.currentTime, 0.03); hp.frequency.setTargetAtTime(1200 + Math.abs(v) * 500, ctx.currentTime, 0.03); },
    blip(up = true) {
      const t = ctx.currentTime + 0.01, o = ctx.createOscillator(), e = ctx.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(up ? 880 : 520, t); o.frequency.exponentialRampToValueAtTime(up ? 1320 : 390, t + 0.08);
      e.gain.setValueAtTime(0.5, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.connect(e); e.connect(out); e.connect(delay); o.start(t); o.stop(t + 0.14);
    },
    close() { try { n.stop(); } catch {} ctx.close().catch(() => {}); },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-tape-reel-delay");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const canvas = q("[data-tr-canvas]"), deck = q(".tr-deck"), hit = q("[data-tr-deck]"), input = q("[data-tr-input]");
  const layers = [0, 1, 2, 3].map((k) => q(`.tr-layer[data-k="${k}"]`));
  const undoBtn = q("[data-tr-undo]"), redoBtn = q("[data-tr-redo]"), soundBtn = q("[data-tr-sound]"), soundLabel = q("[data-tr-sound-label]");
  const takeEl = q("[data-tr-take]"), live = q("[data-tr-live]");
  const g = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let hist = START.map((s) => ({ ...s }));
  let s = hist.length - 1, v = 0, T = s, held = false, hand = s, printFlash = 0;
  let thL = 0, thR = 0, wL = 0, wR = 0, slackL = 0, slackR = 0, aL = TH0L, aR = TH0R, avL = 0, avR = 0;
  let sound = null, raf = 0, last = 0, acc = 0, visible = true, alive = true;
  const cur = () => clamp(Math.round(held ? s : T), 0, hist.length - 1);
  const rL = () => Math.sqrt(R0 * R0 + KPACK * (s + OFF));
  const rR = () => Math.sqrt(R0 * R0 + KPACK * Math.max(0, TOTAL - s));

  /* ---------- static sprites ---------- */
  let S = 1, flange = null;
  function buildFlange() {
    const px = Math.max(2, Math.round(FLANGE * 2 * S));
    const c = document.createElement("canvas"); c.width = c.height = px;
    const f = c.getContext("2d"); f.scale(S, S); f.translate(FLANGE, FLANGE);
    const al = f.createRadialGradient(-30, -40, 10, 0, 0, FLANGE); al.addColorStop(0, "#d8d5ca"); al.addColorStop(0.6, "#a9a69b"); al.addColorStop(1, "#77756c");
    f.fillStyle = al; f.beginPath(); f.arc(0, 0, FLANGE, 0, Math.PI * 2); f.fill();
    // machined rings
    for (let r = 26; r < FLANGE; r += 3) { f.beginPath(); f.arc(0, 0, r, 0, Math.PI * 2); f.strokeStyle = `rgba(255,255,255,${r % 2 ? 0.05 : 0.02})`; f.lineWidth = 1; f.stroke(); }
    f.beginPath(); f.arc(0, 0, FLANGE - 1, 0, Math.PI * 2); f.strokeStyle = "rgba(0,0,0,.4)"; f.lineWidth = 2; f.stroke();
    // three windows
    f.globalCompositeOperation = "destination-out";
    for (let k = 0; k < 3; k++) {
      const a0 = (k * Math.PI * 2) / 3 + 0.32, a1 = a0 + 1.45;
      f.beginPath(); f.arc(0, 0, FLANGE - 12, a0, a1); f.arc(0, 0, 34, a1, a0, true); f.closePath(); f.fill();
    }
    f.globalCompositeOperation = "source-over";
    for (let k = 0; k < 3; k++) {
      const a0 = (k * Math.PI * 2) / 3 + 0.32, a1 = a0 + 1.45;
      f.beginPath(); f.arc(0, 0, FLANGE - 12, a0, a1); f.arc(0, 0, 34, a1, a0, true); f.closePath(); f.strokeStyle = "rgba(0,0,0,.35)"; f.lineWidth = 1.5; f.stroke();
    }
    // hub
    f.fillStyle = "#2a2926"; f.beginPath(); f.arc(0, 0, 20, 0, Math.PI * 2); f.fill();
    f.fillStyle = "#cfccc1"; for (let k = 0; k < 3; k++) { const a = (k * Math.PI * 2) / 3; f.beginPath(); f.arc(Math.cos(a) * 12, Math.sin(a) * 12, 3.2, 0, Math.PI * 2); f.fill(); }
    f.fillStyle = "#d0ff41"; f.beginPath(); f.arc(0, -FLANGE + 7, 2.6, 0, Math.PI * 2); f.fill();
    flange = c;
  }
  function resize() {
    const w = deck.clientWidth; if (!w) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round((w * H / W) * dpr);
    S = canvas.width / W; buildFlange(); draw();
  }

  /* ---------- draw ---------- */
  function roller(p, r, light = "#cfccc1") {
    const gr = g.createRadialGradient(p.x - r * 0.3, p.y - r * 0.4, 0.5, p.x, p.y, r);
    gr.addColorStop(0, "#fff"); gr.addColorStop(0.5, light); gr.addColorStop(1, "#55534c");
    g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#1c1b18"; g.beginPath(); g.arc(p.x, p.y, r * 0.32, 0, Math.PI * 2); g.fill();
  }
  function head(x, label, lit, kind) {
    g.save(); g.translate(x, SPAN_Y);
    const hg = g.createLinearGradient(-11, 0, 11, 0); hg.addColorStop(0, "#5a5850"); hg.addColorStop(0.5, "#d9d6cb"); hg.addColorStop(1, "#5a5850");
    g.fillStyle = "#24231f"; g.fillRect(-15, 2, 30, 26);
    g.fillStyle = hg; g.beginPath(); g.moveTo(-11, 22); g.lineTo(-11, 6); g.quadraticCurveTo(0, -1, 11, 6); g.lineTo(11, 22); g.closePath(); g.fill();
    g.fillStyle = "#111"; g.fillRect(-0.6, 0, 1.2, 6);
    if (lit > 0.01) { g.globalAlpha = Math.min(1, lit); g.fillStyle = kind === "rec" ? "#d0ff41" : "#f2f1ea"; g.beginPath(); g.arc(0, 34, 2.4, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
    g.fillStyle = "#6f6d64"; g.font = "600 7px 'Geist Mono', monospace"; g.textAlign = "center"; g.fillText(label, 0, 46);
    g.restore();
  }
  function draw() {
    if (!flange) return;
    g.setTransform(S, 0, 0, S, 0, 0); g.clearRect(0, 0, W, H);
    const ra = rL(), rb = rR();
    const rlp = { x: PL.x + ARM * Math.cos(aL), y: PL.y + ARM * Math.sin(aL) }, rrp = { x: PR.x + ARM * Math.cos(aR), y: PR.y + ARM * Math.sin(aR) };
    // packs
    for (const [c, r] of [[A, ra], [B, rb]]) {
      const pg = g.createRadialGradient(c.x, c.y, R0, c.x, c.y, r); pg.addColorStop(0, "#3a2a1f"); pg.addColorStop(1, "#21170f");
      g.fillStyle = pg; g.beginPath(); g.arc(c.x, c.y, r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(255,220,180,.08)"; g.lineWidth = 0.6; for (let rr = R0 + 4; rr < r; rr += 5) { g.beginPath(); g.arc(c.x, c.y, rr, 0, Math.PI * 2); g.stroke(); }
    }
    // tape path
    g.strokeStyle = "#5a4330"; g.lineWidth = 3; g.lineCap = "round";
    const seg = (p) => { g.beginPath(); g.moveTo(p[0].x, p[0].y); g.lineTo(p[1].x, p[1].y); g.stroke(); };
    seg(tangent(A, -ra, rlp, -10)); seg(tangent(rlp, -10, G1, -G1.r));
    seg(tangent(G2, -G2.r, rrp, -10)); seg(tangent(rrp, -10, B, -rb));
    // span with printed takes
    g.save(); g.beginPath(); g.rect(X0, SPAN_Y - 9, X1 - X0, 18); g.clip();
    g.fillStyle = "#5a4330"; g.fillRect(X0, SPAN_Y - 1.5, X1 - X0, 3);
    const c0 = cur();
    for (let i = 0; i < hist.length; i++) {
      const cx = REC_X - (s - i) * SEG; if (cx < X0 - SEG || cx > X1 + SEG) continue;
      const future = i > c0;
      g.fillStyle = future ? "rgba(90,70,52,.45)" : i === c0 ? "#5c4634" : "#4a3828";
      g.fillRect(cx - SEG / 2 + 1.5, SPAN_Y - 6, SEG - 3, 12);
      if (i === c0) { g.strokeStyle = "rgba(208,255,65,.9)"; g.lineWidth = 1; g.strokeRect(cx - SEG / 2 + 1.5, SPAN_Y - 6, SEG - 3, 12); }
      g.fillStyle = future ? "rgba(242,241,234,.35)" : "rgba(242,241,234,.82)"; g.font = "600 7px 'Geist Mono', monospace"; g.textAlign = "center";
      g.fillText(`${String(i + 1).padStart(2, "0")} ${hist[i].label}`.toUpperCase(), cx, SPAN_Y + 2.6);
    }
    g.restore();
    // heads: erase, record, three playback
    const frac = (k) => { const p = REC_X - k * SEG; const under = s - k; return Math.max(0, 1 - Math.abs(under - Math.round(under)) * 2.2) * (Math.round(under) >= 0 ? 1 : 0) * (p > 0 ? 1 : 0); };
    head(REC_X + 46, "ERASE", 0, "erase");
    head(REC_X, "REC", Math.max(printFlash, 0.35), "rec");
    for (let k = 1; k <= 3; k++) head(REC_X - k * SEG, `PB${k}`, frac(k) * Math.pow(FEEDBACK, k - 1), "pb");
    // capstan + pinch, guides
    roller({ x: 512, y: SPAN_Y - 6 }, 5, "#e8e5da"); roller({ x: 512, y: SPAN_Y + 13 }, 9, "#3a3934");
    roller(G1, G1.r); roller(G2, G2.r);
    // arms
    for (const [P, rp] of [[PL, rlp], [PR, rrp]]) {
      g.strokeStyle = "#8a877b"; g.lineWidth = 5; g.beginPath(); g.moveTo(P.x, P.y); g.lineTo(rp.x, rp.y); g.stroke();
      g.fillStyle = "#24231f"; g.beginPath(); g.arc(P.x, P.y, 9, 0, Math.PI * 2); g.fill();
      roller(rp, 10);
    }
    // reels (flanges rotate with the tape they carry)
    for (const [c, th] of [[A, thL], [B, thR]]) {
      g.save(); g.translate(c.x, c.y); g.rotate(RM ? 0 : th); g.drawImage(flange, -FLANGE, -FLANGE, FLANGE * 2, FLANGE * 2); g.restore();
      g.fillStyle = "rgba(255,255,255,.05)"; g.beginPath(); g.arc(c.x - 26, c.y - 34, 46, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = "#6f6d64"; g.font = "600 7.5px 'Geist Mono', monospace"; g.textAlign = "left";
    g.fillText("TAKE-UP · HISTORY", 18, 322); g.textAlign = "right"; g.fillText("SUPPLY · REDO", 622, 322);
  }

  /* ---------- monitor ---------- */
  const shown = ["", "", "", ""];
  function monitor() {
    const base = Math.round(s), c0 = cur();
    layers.forEach((el, k) => {
      const i = k === 0 ? c0 : base - k;
      const st = hist[i];
      const key = st ? `${i}|${st.text}|${st.italic}|${st.upper}|${st.marker}` : "none";
      if (key !== shown[k]) {
        shown[k] = key;
        el.innerHTML = ""; if (k > 0) el.dataset.take = st ? `pb${k} · ${String(i + 1).padStart(2, "0")}` : ""; if (st) { const sp = document.createElement("span"); sp.textContent = st.text; el.append(sp); }
        el.classList.toggle("is-italic", !!st?.italic); el.classList.toggle("is-upper", !!st?.upper); el.classList.toggle("is-marker", !!st?.marker);
      }
      if (k > 0) {
        el.style.setProperty("--o", st ? Math.min(1, Math.pow(FEEDBACK, k - 1) * 0.85).toFixed(3) : "0");
        el.style.setProperty("--sx", RM ? "0px" : `${((base - s) * 26).toFixed(2)}px`);
      }
    });
  }
  let shownTake = "";
  function readouts() {
    const c0 = cur();
    const t = `take ${String(c0 + 1).padStart(2, "0")} / ${String(hist.length).padStart(2, "0")}`;
    if (t !== shownTake) {
      shownTake = t; takeEl.textContent = t;
      hit.setAttribute("aria-valuemax", String(hist.length)); hit.setAttribute("aria-valuenow", String(c0 + 1));
      hit.setAttribute("aria-valuetext", `Take ${c0 + 1} of ${hist.length}: ${hist[c0].text}`);
      undoBtn.disabled = c0 <= 0; redoBtn.disabled = c0 >= hist.length - 1;
    }
  }

  /* ---------- physics ---------- */
  function step(dt) {
    if (held) { const k = 500; v += (k * (hand - s) - 2 * Math.sqrt(k) * v) * dt; }
    else if (RM) { s = T; v = 0; }
    else { v += clamp(KP * (T - s) - KD * v, -AMAX, AMAX) * dt; }
    v = clamp(v, -VMAX * 1.6, VMAX * 1.6);
    if (!held && !RM) v = clamp(v, -VMAX, VMAX);
    s += v * dt; s = clamp(s, -0.45, hist.length - 0.55);
    const ra = rL(), rb = rR(), vpx = v * SEG;
    if (!RM) {
      const tL = 0.04 + 0.12 * (ra / 90) ** 2, tR = 0.04 + 0.12 * (rb / 90) ** 2;
      wL += ((vpx + KS * slackL) / ra - wL) * Math.min(1, dt / tL);
      wR += ((vpx - KS * slackR) / rb - wR) * Math.min(1, dt / tR);
      slackL += (vpx - wL * ra) * dt; slackR += (wR * rb - vpx) * dt;
      thL -= wL * dt; thR -= wR * dt;
      avL += (-ARM_K * (aL - (TH0L - GAIN * slackL)) - 2 * ARM_Z * Math.sqrt(ARM_K) * avL) * dt; aL += avL * dt;
      avR += (-ARM_K * (aR - (TH0R + GAIN * slackR)) - 2 * ARM_Z * Math.sqrt(ARM_K) * avR) * dt; aR += avR * dt;
    }
    printFlash *= Math.exp(-dt * 4);
  }
  const busy = () => held || Math.abs(T - s) > 0.0008 || Math.abs(v) > 0.002 || Math.abs(slackL) > 0.05 || Math.abs(slackR) > 0.05 || Math.abs(avL) > 0.002 || Math.abs(avR) > 0.002
    || Math.abs(aL - (TH0L - GAIN * slackL)) > 0.001 || Math.abs(aR - (TH0R + GAIN * slackR)) > 0.001 || printFlash > 0.01;
  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    acc += dt; while (acc >= STEP) { step(STEP); acc -= STEP; }
    draw(); monitor(); readouts();
    if (sound) sound.speed(v);
    if (busy()) kick(); else { last = 0; if (!held) { s = T; v = 0; } draw(); monitor(); if (sound) sound.speed(0); }
  }
  function kick() { if (!raf && visible && !document.hidden && alive) raf = requestAnimationFrame(tick); }
  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };

  /* ---------- history ops ---------- */
  let sayT = 0;
  const say = (m) => { clearTimeout(sayT); sayT = setTimeout(() => { if (alive) live.textContent = m; }, 200); };
  const emit = () => host.dispatchEvent(new CustomEvent("tape:change", { detail: { index: cur(), state: { ...hist[cur()] }, history: hist.map((h) => ({ ...h })) } }));
  function syncInput() { if (document.activeElement !== input || held) input.value = hist[cur()].text; }
  function record(st) {
    const c0 = cur();
    const prev = hist[c0];
    if (prev && prev.text === st.text && prev.italic === st.italic && prev.upper === st.upper && prev.marker === st.marker) return;
    hist = hist.slice(0, c0 + 1); hist.push(st);
    if (hist.length > MAXH) { hist.shift(); s -= 1; }
    T = hist.length - 1; printFlash = 1;
    if (sound) sound.blip(true);
    say(`Recorded take ${T + 1}: ${st.label}.`); readouts(); monitor(); syncInput(); emit(); kick();
  }
  function go(i, verb) {
    const n = clamp(i, 0, hist.length - 1); if (n === cur()) return;
    T = n; if (sound) sound.blip(false);
    say(`${verb} to take ${n + 1}: ${hist[n].text}.`); readouts(); monitor(); input.value = hist[n].text; emit(); kick();
  }
  const undo = () => go(cur() - 1, "Undo"), redo = () => go(cur() + 1, "Redo");
  on(undoBtn, "click", undo); on(redoBtn, "click", redo);
  host.querySelectorAll("[data-tr-act]").forEach((b) => on(b, "click", () => {
    const st = { ...hist[cur()] }, act = b.dataset.trAct;
    if (act === "shorter") { const w = st.text.trim().split(/\s+/); if (w.length < 2) return; st.text = w.slice(0, -1).join(" "); st.label = "shorter"; }
    else { st[act] = !st[act]; st.label = (st[act] ? "" : "un") + ({ italic: "italic", upper: "shout", marker: "marker" })[act]; }
    record(st);
  }));
  let typeT = 0;
  const commitText = () => { clearTimeout(typeT); const t = input.value.trim().slice(0, 34); if (!t) { input.value = hist[cur()].text; return; } if (t !== hist[cur()].text) record({ ...hist[cur()], text: t, label: "typed" }); };
  on(input, "input", () => { clearTimeout(typeT); typeT = setTimeout(commitText, 900); });
  on(input, "keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commitText(); } });
  on(input, "blur", commitText);
  on(host, "keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); clearTimeout(typeT); if (e.shiftKey) redo(); else { if (input.value.trim() !== hist[cur()].text) { input.value = hist[cur()].text; return; } undo(); } }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
  });
  on(hit, "keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); undo(); }
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); redo(); }
    else if (e.key === "Home") { e.preventDefault(); go(0, "Rewind"); } else if (e.key === "End") { e.preventDefault(); go(hist.length - 1, "Wind on"); }
  });

  /* ---------- scrub: drag the tape (or anywhere on the deck) ---------- */
  let pid = null, x0 = 0, s0 = 0, lastX = 0;
  on(hit, "pointerdown", (e) => {
    if (e.button > 0 || pid !== null) return;
    pid = e.pointerId; hit.setPointerCapture(pid); e.preventDefault(); hit.focus({ preventScroll: true });
    held = true; x0 = lastX = e.clientX; s0 = s; hand = s; hit.classList.add("is-held"); kick();
  });
  on(hit, "pointermove", (e) => {
    if (e.pointerId !== pid) return;
    const pxPerTake = (deck.clientWidth / W) * SEG;
    hand = clamp(s0 - (e.clientX - x0) / pxPerTake, -0.4, hist.length - 0.6);   // the tape follows the hand: drag right pulls older takes back under the record head
    lastX = e.clientX;
    if (RM) { s = hand; draw(); monitor(); readouts(); }
    kick();
  });
  const end = (e) => {
    if (e.pointerId !== pid) return; pid = null; held = false; hit.classList.remove("is-held");
    const n = clamp(Math.round(s + v * 0.12), 0, hist.length - 1);
    const was = T; T = n; if (RM) s = T;
    if (n !== was) { say(`Scrubbed to take ${n + 1}: ${hist[n].text}.`); input.value = hist[n].text; emit(); }
    readouts(); monitor(); kick();
  };
  on(hit, "pointerup", end); on(hit, "pointercancel", end);

  on(soundBtn, "click", () => {
    if (sound) { sound.close(); sound = null; } else { sound = makeSound(); if (sound && sound.ctx.state === "suspended") sound.ctx.resume(); }
    soundBtn.setAttribute("aria-pressed", String(!!sound)); soundLabel.textContent = sound ? "Sound on" : "Sound off";
  });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(resize); ro.observe(deck);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(host);
  const onVis = () => { if (document.hidden) stop(); else kick(); };
  document.addEventListener("visibilitychange", onVis);
  input.value = hist[cur()].text; resize(); monitor(); readouts();

  host.__tape = { record: (st) => record({ italic: false, upper: false, marker: false, label: "api", ...st }), undo, redo, get index() { return cur(); }, get history() { return hist.map((h) => ({ ...h })); } };
  return () => {
    alive = false; stop(); clearTimeout(sayT); clearTimeout(typeT); ro.disconnect(); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    offs.forEach((u) => u()); if (sound) sound.close(); sound = null; delete host.__tape;
  };
}
