import { clamp, reduced } from "../../js/core.js";

// Sewing Machine Stitch — progress as a seam sewn round a leather tag, seen from above the machine bed.
// The needle stays put and the tag moves under it, as on a real machine. The handwheel is a flywheel driven by the
// pedal through a motor (I·ω' = τ·pedal − c·ω − f); the needle bar is a slider-crank, h(θ) = r·cos θ + √(L² − r²sin²θ),
// so it dwells at the top and plunges fast through the cloth. The feed dog only moves the cloth while the needle is out
// (a 1 − cos profile over that window of the cycle), so the tag advances in little jerks, one stitch length per turn.
// Each time the needle reaches the bottom a stitch is set where it actually pierced, so the guiding hand's lag and wobble
// (the tag's heading follows the seam's tangent through a spring, plus a tiny OU drift) show up in the seam. Let go and the
// wheel coasts until the needle positioner parks it up. Side inset: the crank, rod, needle and feed dog in elevation.

const STITCH = 7.2, MM = 0.42, R = 12, LR = 30, I = 1, TMAX = 260, C = 3.2, F = 6;
const OUTER = [[0, 34], [44, 0], [330, 0], [330, 186], [44, 186], [0, 152]].map(([x, y]) => [x - 165, y - 93]);
const SEAM = [[16, 40], [50, 15], [315, 15], [315, 171], [50, 171], [16, 146]].map(([x, y]) => [x - 165, y - 93]);

export default function mount(root) {
  const host = root.querySelector(".ma-sewing-machine-stitch");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const rig = q("[data-sm-rig]"), cv = q("[data-sm-canvas]"), g = cv.getContext("2d");
  const pedalBtn = q("[data-sm-pedal]"), soundBtn = q("[data-sm-sound]"), soundLabel = q("[data-sm-sound-label]");
  const pctEl = q("[data-sm-pct]"), seamEl = q("[data-sm-seam]"), countEl = q("[data-sm-count]"), spmEl = q("[data-sm-spm]"), readout = q("[data-sm-readout]"), live = q("[data-sm-live]");
  const RM = reduced();
  const uid = "sm" + Math.random().toString(36).slice(2, 8);
  live.id = uid + "-live"; cv.setAttribute("aria-describedby", live.id);
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const rng = (() => { let s = 90210; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

  // seam path: Chaikin-rounded polygon, resampled by arc length; start mid right edge, go clockwise
  const chaikin = (pts, n) => { for (let k = 0; k < n; k++) { const o = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } pts = o; } return pts; };
  let seamPts = chaikin(SEAM, 4);
  const startI = seamPts.reduce((bi, p, i) => (p[0] > 140 && Math.abs(p[1]) < Math.abs(seamPts[bi][1]) ? i : bi), 0);
  seamPts = [...seamPts.slice(startI), ...seamPts.slice(0, startI)]; seamPts.push(seamPts[0]);
  const cum = [0]; for (let i = 1; i < seamPts.length; i++) cum.push(cum[i - 1] + Math.hypot(seamPts[i][0] - seamPts[i - 1][0], seamPts[i][1] - seamPts[i - 1][1]));
  const LEN = cum[cum.length - 1], NST = Math.floor(LEN / STITCH);
  const at = (s) => { s = clamp(s, 0, LEN); let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), a = seamPts[i - 1], b = seamPts[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])]; };
  const outerPts = chaikin(OUTER, 3);

  const S = { th: 0, om: 0, pedal: 0, held: false, auto: 0, n: 0, s: 0, alpha: 0, alphaV: 0, ou: 0, stitches: [], lastPierce: -1, park: false, done: false, t: 0, api: null };
  S.alpha = -Math.PI / 2 - at(0)[2];

  /* ---------- tag texture (pre-rendered once per layout) ---------- */
  let W = 500, H = 420, dpr = 1, sc = 1, NX = 0, NY = 0, light = false, tex = null, stCv = null, stG = null, TS = 1.5;
  const tagPath = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
  const buildTex = () => {
    const w = 360, h = 220; tex = document.createElement("canvas"); tex.width = w * TS; tex.height = h * TS;
    const t = tex.getContext("2d"); t.scale(TS, TS); t.translate(w / 2, h / 2);
    tagPath(t, outerPts);
    const gr = t.createLinearGradient(-165, -93, 165, 93); gr.addColorStop(0, "#8a5634"); gr.addColorStop(0.5, "#6e4126"); gr.addColorStop(1, "#4f2d19");
    t.fillStyle = gr; t.fill();
    t.save(); tagPath(t, outerPts); t.clip();
    for (let k = 0; k < 900; k++) { t.fillStyle = `rgba(${rng() < 0.5 ? "0,0,0" : "255,220,180"},${0.03 + rng() * 0.05})`; t.fillRect(-170 + rng() * 340, -96 + rng() * 192, 1 + rng() * 2, 1); }
    t.restore();
    t.strokeStyle = "rgba(0,0,0,.35)"; t.lineWidth = 2; tagPath(t, outerPts); t.stroke();
    t.strokeStyle = "rgba(255,226,190,.16)"; t.lineWidth = 1; t.save(); t.translate(-0.8, -0.8); tagPath(t, outerPts); t.stroke(); t.restore();
    // chalk guide line
    t.setLineDash([3, 4]); t.strokeStyle = "rgba(255,248,235,.42)"; t.lineWidth = 1; t.beginPath(); seamPts.forEach(([x, y], i) => (i ? t.lineTo(x, y) : t.moveTo(x, y))); t.stroke(); t.setLineDash([]);
    // eyelet + embossed lettering
    t.fillStyle = "#1a120c"; t.beginPath(); t.arc(-122, 0, 9, 0, Math.PI * 2); t.fill();
    t.strokeStyle = "#c9b27a"; t.lineWidth = 3.5; t.beginPath(); t.arc(-122, 0, 11, 0, Math.PI * 2); t.stroke();
    t.textAlign = "left"; t.textBaseline = "alphabetic";
    const emboss = (txt, font, x, y) => { t.font = font; t.fillStyle = "rgba(0,0,0,.35)"; t.fillText(txt, x + 0.8, y + 0.8); t.fillStyle = "rgba(255,226,190,.32)"; t.fillText(txt, x, y); };
    emboss("ATLAS", "600 11px ui-monospace, 'Geist Mono', monospace", -82, -34);
    emboss("carry-on", "italic 600 40px Fraunces, Georgia, serif", -86, 14);
    emboss("A-0412 · 19.12.26", "500 10px ui-monospace, 'Geist Mono', monospace", -82, 44);
    stCv = document.createElement("canvas"); stCv.width = tex.width; stCv.height = tex.height; stG = stCv.getContext("2d"); stG.scale(TS, TS); stG.translate(w / 2, h / 2);
    for (let i = 1; i < S.stitches.length; i++) drawStitch(S.stitches[i - 1], S.stitches[i]);
  };
  const drawStitch = (a, b) => {   // lockstitch top: a slightly raised lime thread between holes, with a shadow
    stG.lineCap = "round";
    stG.strokeStyle = "rgba(0,0,0,.45)"; stG.lineWidth = 2.2; stG.beginPath(); stG.moveTo(a[0] + 0.7, a[1] + 0.9); stG.lineTo(b[0] + 0.7, b[1] + 0.9); stG.stroke();
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
    stG.strokeStyle = "#d0ff41"; stG.lineWidth = 1.8; stG.beginPath(); stG.moveTo(a[0] + ux * 0.9, a[1] + uy * 0.9); stG.lineTo(b[0] - ux * 0.9, b[1] - uy * 0.9); stG.stroke();
    stG.strokeStyle = "rgba(255,255,255,.45)"; stG.lineWidth = 0.6; stG.beginPath(); stG.moveTo(a[0] + ux * 1.4 - uy * 0.4, a[1] + uy * 1.4 + ux * 0.4); stG.lineTo(b[0] - ux * 1.4 - uy * 0.4, b[1] - uy * 1.4 + ux * 0.4); stG.stroke();
    stG.fillStyle = "rgba(20,10,4,.75)"; stG.beginPath(); stG.arc(b[0], b[1], 0.9, 0, Math.PI * 2); stG.fill();
  };
  const layout = () => {
    const r = rig.getBoundingClientRect(); W = Math.max(220, r.width); H = Math.max(240, r.height);
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    sc = clamp(Math.min(W / 520, H / 440), 0.55, 1.1); NX = W * 0.46; NY = H * 0.44;
    light = document.documentElement.dataset.theme === "light"; TS = Math.min(2, dpr * sc * 1.1);
    buildTex(); draw();
  };

  /* ---------- sound (opt-in) ---------- */
  let ac = null, soundOn = false, hum = null, humG = null;
  const ensureAudio = () => {
    if (ac) return ac; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ac = new AC(); hum = ac.createOscillator(); hum.type = "sawtooth"; const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 600;
    humG = ac.createGain(); humG.gain.value = 0; hum.connect(lp).connect(humG).connect(ac.destination); hum.start(); return ac;
  };
  const tick = () => {
    if (!soundOn || !ac || ac.state !== "running") return;
    const t0 = ac.currentTime, n = Math.floor(ac.sampleRate * 0.01), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = ac.createBufferSource(), gn = ac.createGain(); s.buffer = b; gn.gain.value = 0.12; s.connect(gn).connect(ac.destination); s.start(t0);
  };

  /* ---------- kinematics + dynamics ---------- */
  const needleH = (th) => R * Math.cos(th) + Math.sqrt(LR * LR - R * R * Math.sin(th) ** 2) - LR + R;   // 0 at bottom … 2R at top
  const feedFrac = (th) => { const u = ((th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), a = u < Math.PI ? u : u - 2 * Math.PI; const w = 1.25; return a < -w ? 0 : a > w ? 1 : (1 - Math.cos(((a + w) / (2 * w)) * Math.PI)) / 2; };
  const say = (m) => { live.textContent = m; };
  const physics = (dt) => {
    S.t += dt;
    if (S.auto > 0) S.auto -= dt;
    let pedalT = S.held || S.auto > 0 ? 1 : 0;
    if (S.api !== null) { const want = S.api * LEN; pedalT = want - (S.n * STITCH) > STITCH * 0.5 ? clamp((want - S.n * STITCH) / 40, 0.25, 1) : 0; }
    if (S.done) pedalT = 0;
    S.pedal += (pedalT - S.pedal) * (1 - Math.exp(-dt * 8));
    const pedaling = S.pedal > 0.03;
    if (pedaling) { S.park = false; S.om += ((TMAX * S.pedal - C * S.om - F * Math.sign(S.om)) / I) * dt; S.om = Math.max(0, S.om); }
    else if (S.om > 5.5) S.om += ((-C * S.om - F * 4) / I) * dt;   // coasting on friction
    else if (S.om > 0 || !S.park) {   // needle positioner: servo to the next needle-up angle
      const tgt = Math.ceil(S.th / (2 * Math.PI) - 1e-6) * 2 * Math.PI, e = tgt - S.th;
      S.om += (60 * e - 12 * S.om) * dt; S.om = Math.max(0, S.om);
      if (e < 0.004 && S.om < 0.2) { S.th = tgt; S.om = 0; S.park = true; }
    }
    const prev = S.th; S.th += S.om * dt;
    // bottom dead centre crossed → a stitch is set where the needle really is in tag coordinates
    const kPrev = Math.floor((prev - Math.PI) / (2 * Math.PI)), kNow = Math.floor((S.th - Math.PI) / (2 * Math.PI));
    if (kNow > kPrev && !S.done) pierce();
    // feed: the cloth moves only while the needle is out of it
    const rev = Math.floor((S.th + Math.PI) / (2 * Math.PI));   // feed windows centre on θ = 0 mod 2π
    S.s = Math.min(LEN, (rev - 1 + feedFrac(S.th)) * STITCH);
    if (S.s < 0) S.s = 0;
    // the guiding hand: heading follows the seam tangent through a spring, with a small OU drift
    const want = -Math.PI / 2 - at(S.s)[2];
    let d = want - S.alpha; d = Math.atan2(Math.sin(d), Math.cos(d));
    S.alphaV += (40 * d - 11 * S.alphaV) * dt; S.alpha += S.alphaV * dt;
    S.ou += -S.ou * 3 * dt + Math.sqrt(dt) * 0.5 * (rng() * 2 - 1) * (S.om > 1 ? 1 : 0);
    if (humG) humG.gain.setTargetAtTime(soundOn ? Math.min(0.05, S.om / 90 * 0.05) : 0, ac.currentTime, 0.05), hum.frequency.setTargetAtTime(40 + S.om * 2.2, ac.currentTime, 0.05);
  };
  const tagToNeedle = () => { const [px, py] = at(S.s); return [px, py]; };
  const pierce = () => {
    const [px, py, ang] = at(S.s); const nx = -Math.sin(ang), ny = Math.cos(ang);
    const pt = [px + nx * S.ou * 1.6, py + ny * S.ou * 1.6];
    if (S.stitches.length) drawStitch(S.stitches[S.stitches.length - 1], pt);
    S.stitches.push(pt); S.n = S.stitches.length - 1; tick();
    if (S.n >= NST) { S.done = true; S.held = false; pedalBtn.setAttribute("aria-pressed", "false"); pedalBtn.textContent = "Sew another"; say(`Seam finished: ${NST} stitches, ${Math.round(LEN / MM)} millimetres. Tag ready to ship.`); }
    else if (S.n > 0 && S.n % Math.round(NST / 4) === 0) say(`${Math.round((S.n / NST) * 100)}% of the seam.`);
  };
  const moving = () => S.om > 0 || !S.park || S.pedal > 0.01 || S.held || S.auto > 0 || Math.abs(S.alphaV) > 0.01 || (S.api !== null && !S.done && S.api * LEN - S.n * STITCH > STITCH * 0.5);

  /* ---------- drawing ---------- */
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const fgc = light ? "23,23,20" : "242,241,234";
    // bed: needle plate under the needle
    g.save(); g.translate(NX, NY); g.scale(sc, sc);
    g.fillStyle = light ? "#d6d3c9" : "#3a3934"; g.beginPath(); g.roundRect(-70, -46, 140, 92, 10); g.fill();
    g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 1; g.stroke();
    g.strokeStyle = `rgba(${fgc},.25)`; for (let k = 1; k <= 4; k++) { g.beginPath(); g.moveTo(22 + k * 8, 30); g.lineTo(22 + k * 8, 40); g.stroke(); }
    g.restore();
    // the tag, placed so the current seam point sits under the needle, turned by the hand
    const [px, py] = tagToNeedle();
    g.save(); g.translate(NX, NY); g.scale(sc, sc); g.rotate(S.alpha); g.translate(-px, -py);
    g.shadowColor = "rgba(0,0,0,.35)"; g.shadowBlur = 14 * sc; g.shadowOffsetY = 6 * sc;
    g.drawImage(tex, -180, -110, 360, 220); g.shadowColor = "transparent";
    g.drawImage(stCv, -180, -110, 360, 220);
    // live stitch: thread from the last hole to the needle while it's down
    const last = S.stitches[S.stitches.length - 1];
    if (last && !S.done) { g.strokeStyle = "#d0ff41"; g.lineWidth = 1.6; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(px, py); g.stroke(); g.globalAlpha = 1; }
    g.restore();
    // feed dogs peeking through the plate, presser foot, needle
    g.save(); g.translate(NX, NY); g.scale(sc, sc);
    const ff = feedFrac(S.th), dogUp = ff > 0 && ff < 1;
    g.fillStyle = light ? "#8d8a80" : "#6a6860";
    for (const sx of [-9, 9]) { g.globalAlpha = dogUp ? 0.9 : 0.35; g.fillRect(sx - 2.5, -14 + ff * 8, 5, 20); }
    g.globalAlpha = 1;
    g.fillStyle = "rgba(200,200,192,.92)"; g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 1;
    for (const sx of [-1, 1]) { g.beginPath(); g.roundRect(sx * 5 - (sx < 0 ? 9 : 0), -20, 9, 36, [4, 4, 8, 8]); g.fill(); g.stroke(); }
    g.fillStyle = "rgba(170,170,160,.95)"; g.fillRect(-14, -26, 28, 8);
    const h = needleH(S.th) / (2 * R);   // 1 = top, 0 = bottom
    g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.ellipse(2 + h * 5, 2 + h * 4, 2.2, 2.2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#e9e8e2"; g.beginPath(); g.arc(0, 0, 1.5 + h * 1.5, 0, Math.PI * 2); g.fill();
    g.restore();
    drawArm(fgc);
    drawInset(fgc);
    const spm = Math.round((S.om / (2 * Math.PI)) * 60);
    readout.textContent = `${S.park ? "needle up" : h < 0.35 ? "needle down" : "running"} · ${spm} spm`;
    ui(spm);
  };
  const drawArm = (fgc) => {
    // the machine's arm and head, above the bed (shadow falls on the cloth)
    g.save(); g.translate(NX, NY); g.scale(sc, sc);
    const y0 = -64, y1 = -30;
    g.fillStyle = "rgba(0,0,0,.28)"; g.beginPath(); g.roundRect(-30, y0 + 14, W / sc + 60, y1 - y0 + 6, 14); g.fill();
    const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, "#3a3934"); gr.addColorStop(0.45, "#26251f"); gr.addColorStop(1, "#1b1a16");
    g.fillStyle = gr; g.beginPath(); g.roundRect(-36, y0, W / sc + 60, y1 - y0, 14); g.fill();
    g.strokeStyle = "rgba(255,255,255,.08)"; g.beginPath(); g.moveTo(-26, y0 + 3); g.lineTo(W / sc, y0 + 3); g.stroke();
    // head over the needle
    g.fillStyle = "#26251f"; g.beginPath(); g.roundRect(-36, y0, 52, 46, 12); g.fill();
    g.fillStyle = "#d0ff41"; g.beginPath(); g.roundRect(-28, y0 + 10, 16, 4, 2); g.fill();
    // spool on its pin: stripes turn with the thread used
    const spx = 80, spy = (y0 + y1) / 2, used = S.th * 0.6;
    g.fillStyle = "#b8b4a8"; g.beginPath(); g.arc(spx, spy, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#d0ff41"; g.beginPath(); g.arc(spx, spy, 10.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(23,23,20,.35)"; g.lineWidth = 1; for (let k = 0; k < 6; k++) { const a = used + k * 1.047; g.beginPath(); g.moveTo(spx + Math.cos(a) * 4, spy + Math.sin(a) * 4); g.lineTo(spx + Math.cos(a) * 10, spy + Math.sin(a) * 10); g.stroke(); }
    g.fillStyle = "#26251f"; g.beginPath(); g.arc(spx, spy, 3, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(208,255,65,.7)"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(spx - 12, spy); g.quadraticCurveTo(30, y0 + 6, -6, y0 + 24); g.lineTo(0, 0); g.stroke();
    // handwheel at the far end turns with θ
    const hx = W / sc - NX / sc - 26; if (hx > 120) {
      g.fillStyle = "#1b1a16"; g.beginPath(); g.roundRect(hx - 10, y0 - 10, 26, y1 - y0 + 20, 8); g.fill();
      g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 1.2; for (let k = 0; k < 7; k++) { const yy = y0 - 6 + (((k * 9 + S.th * 9) % 63) + 63) % 63; if (yy < y1 + 8) { g.beginPath(); g.moveTo(hx - 8, yy); g.lineTo(hx + 14, yy); g.stroke(); } }
    }
    g.restore();
  };
  const drawInset = (fgc) => {
    const k = W < 460 ? 0.72 : 1, w = 118, h = 92, x = 10, y = H - h * k - 10;
    g.save(); g.translate(x, y); g.scale(k, k);
    g.fillStyle = light ? "rgba(253,252,249,.9)" : "rgba(28,28,25,.88)"; g.strokeStyle = `rgba(${fgc},.16)`; g.lineWidth = 1; g.beginPath(); g.roundRect(0, 0, w, h, 12); g.fill(); g.stroke();
    g.font = `500 8.5px ui-monospace, "Geist Mono", monospace`; g.fillStyle = `rgba(${fgc},.55)`; g.textAlign = "left";
    g.fillText(`θ ${String(Math.round((((S.th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) * 57.3)).padStart(3, "0")}°`, 8, 13);
    const cx = 34, cy = 34, r = 11, th = S.th;
    g.strokeStyle = `rgba(${fgc},.5)`; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    const kx = cx + r * Math.sin(th), ky = cy - r * Math.cos(th);
    const nb = cy + 2 + needleH(th) * 0 + (R - R * Math.cos(th)) * 0;
    const barY = cy + Math.sqrt(LR * LR - R * R * Math.sin(th) ** 2) * 0.62 - r * Math.cos(th) * 0;   // slider end below the crank
    const sy = ky + Math.sqrt((LR * 0.62) ** 2 - (kx - cx) ** 2);
    g.strokeStyle = `rgba(${fgc},.8)`; g.lineWidth = 1.4; g.beginPath(); g.moveTo(kx, ky); g.lineTo(cx, sy); g.stroke();
    g.fillStyle = "#d0ff41"; g.beginPath(); g.arc(kx, ky, 2.2, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(${fgc},.9)`; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, sy); g.lineTo(cx, sy + 22); g.stroke();
    g.lineWidth = 0.8; g.beginPath(); g.moveTo(cx, sy + 22); g.lineTo(cx, sy + 30); g.stroke();
    const clothY = cy + 18 + 12 + 22 - 6;
    g.strokeStyle = "rgba(160,100,60,.9)"; g.lineWidth = 2; g.beginPath(); g.moveTo(8, clothY); g.lineTo(w - 8, clothY); g.stroke();
    const ff = feedFrac(th); g.fillStyle = `rgba(${fgc},.5)`; g.fillRect(cx + 8 + ff * 10, clothY + 2 + (ff > 0 && ff < 1 ? -2 : 1), 12, 3);
    g.fillStyle = `rgba(${fgc},.55)`; g.fillText("rod", 58, 30); g.fillText("feed", 66, clothY + 12);
    void nb; void barY;
    g.restore();
  };

  /* ---------- ui ---------- */
  let lastN = -1;
  const ui = (spm) => {
    spmEl.textContent = `${spm} spm`;
    if (S.n === lastN) return; lastN = S.n;
    const pct = Math.round((S.n / NST) * 100);
    pctEl.textContent = pct; cv.setAttribute("aria-valuenow", String(pct)); cv.setAttribute("aria-valuetext", `${pct}% sewn, ${S.n} of ${NST} stitches`);
    seamEl.textContent = `${Math.round((S.n * STITCH) / MM)} / ${Math.round(LEN / MM)} mm`; countEl.textContent = `${S.n} / ${NST}`;
  };

  let raf = 0, last = 0, visible = false, dead = false, everSeen = false;
  const frame = (now) => {
    raf = 0; if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.04, (now - (last || now)) / 1000); last = now;
    const n = Math.ceil(dt / (1 / 480)); for (let i = 0; i < n; i++) physics(dt / n);
    draw(); if (moving()) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (dead || !visible || document.hidden) return; if (RM) { draw(); return; } if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; S.held = false; pedalBtn.setAttribute("aria-pressed", "false"); };
  // reduced motion: a pedal press sews a short run at once, no needle or feed animation
  const rmSew = (k) => { for (let i = 0; i < k && !S.done; i++) { S.th += 2 * Math.PI; S.s = Math.min(LEN, (S.stitches.length) * STITCH); pierce(); } S.th = Math.ceil(S.th / (2 * Math.PI)) * 2 * Math.PI; S.s = Math.min(LEN, S.n * STITCH); S.alpha = -Math.PI / 2 - at(S.s)[2]; draw(); };

  const restart = () => { S.stitches = []; S.n = 0; S.s = 0; S.th = 0; S.om = 0; S.done = false; S.park = true; S.api = null; S.alpha = -Math.PI / 2 - at(0)[2]; lastN = -1; pedalBtn.textContent = "Hold the pedal"; buildTex(); say("A fresh tag under the foot."); draw(); };
  const press = () => {
    if (S.done) { restart(); return false; }
    if (soundOn && ac?.state === "suspended") ac.resume();
    if (RM) { if (!S.stitches.length) pierceStart(); rmSew(6); return false; }
    if (!S.stitches.length) pierceStart();
    S.held = true; pedalBtn.setAttribute("aria-pressed", "true"); kick(); return true;
  };
  const pierceStart = () => { const [x, y] = at(0); S.stitches.push([x, y]); };
  const release = () => { if (!S.held) return; S.held = false; pedalBtn.setAttribute("aria-pressed", "false"); kick(); };
  on(pedalBtn, "pointerdown", (e) => { e.preventDefault(); if (press()) pedalBtn.setPointerCapture?.(e.pointerId); });
  on(pedalBtn, "pointerup", release); on(pedalBtn, "pointercancel", release);
  on(pedalBtn, "keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); press(); } });
  on(pedalBtn, "keyup", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); release(); } });
  on(pedalBtn, "click", (e) => e.preventDefault());
  on(cv, "pointerdown", (e) => { if (press()) cv.setPointerCapture?.(e.pointerId); });
  on(cv, "pointerup", release); on(cv, "pointercancel", release);
  on(cv, "keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); press(); } });
  on(cv, "keyup", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); release(); } });
  on(cv, "blur", release); on(pedalBtn, "blur", release);
  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn) { if (!ensureAudio()) { soundOn = false; soundLabel.textContent = "No audio"; return; } ac.resume?.(); }
    soundBtn.setAttribute("aria-checked", String(soundOn)); soundLabel.textContent = soundOn ? "Sound on" : "Sound off";
  });

  const ro = new ResizeObserver(layout); ro.observe(rig);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { if (!everSeen) { everSeen = true; if (!RM) { pierceStart(); S.auto = 2.6; } } kick(); } else stop(); }); io.observe(rig);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  const mo = new MutationObserver(() => { light = document.documentElement.dataset.theme === "light"; draw(); }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  S.park = true; layout();
  host.sewing = { progress: (p) => { if (!S.stitches.length) pierceStart(); S.api = clamp(p, 0, 1); if (RM) rmSew(Math.max(0, Math.floor(S.api * NST) - S.n)); else kick(); }, restart };

  return () => { dead = true; stop(); offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); mo.disconnect(); try { hum?.stop(); ac?.close(); } catch (_) {} delete host.sewing; };
}
