import { clamp, reduced } from "../../js/core.js";

// Ticket Tear — a checkout ticket whose stub you rip off along a real perforation to check in.
// The perforation is a row of punched holes joined by paper bridges, each with its own random strength.
// Pulling the stub lifts the torn flap about the tear tip (an elastic, under-damped angle that lags the hand);
// it creases at the tip and lies over the still-attached paper with a crease shadow under it.
// The tear runs as far as the pull can feed it (κ px of tear per px of pull); each bridge's toughness costs a few
// extra px, so it snaps a hole at a time: a slow pull ticks, a yank rips.
// Once the last bridge goes, the stub is a free falling sheet: quadratic drag, glide lift from its tilt and
// a restoring aerodynamic torque, so it flutters side to side on its way out of the frame.

const HS = 9;            // hole pitch (px)
const HR = 1.7;          // hole radius
const NR = 10;           // notch radius at the perforation's ends
const STEP = 1 / 240;
const SNAP_GAP = 0.006;
const KAPPA = 1.5;       // tear length per px of pull  // min seconds between bridge snaps (keeps a fast yank audible as a rip, not one click)

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------- opt-in Web Audio (no AudioContext until the switch is turned on) ---------- */
function createSynth() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  let ctx;
  try { ctx = new AC(); } catch { return null; }
  const master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
  const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const noise = (t, dur, type, freq, q, peak) => {
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.02);
  };
  const sounds = {
    snap(t, s = 1) { noise(t, 0.028 + Math.random() * 0.02, "bandpass", 2600 + Math.random() * 2400, 1.1, 0.35 * s); noise(t, 0.02, "lowpass", 700, 0.7, 0.12 * s); },
    free(t) { noise(t, 0.16, "bandpass", 1800, 0.6, 0.25); },
    print(t) { for (let i = 0; i < 6; i++) noise(t + i * 0.05, 0.03, "highpass", 3800, 0.7, 0.08); },
  };
  return {
    play(name, arg) { if (ctx.state !== "running") return; const f = sounds[name]; if (f) f(ctx.currentTime + 0.003, arg); },
    resume() { return ctx.resume ? ctx.resume() : Promise.resolve(); },
    close() { try { return ctx.close(); } catch { return Promise.resolve(); } },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-ticket-tear");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const ticket = q("[data-tt-ticket]"), main = q(".tt-main"), canvas = q(".tt-stub"), hit = q(".tt-hit");
  const readout = q("[data-tt-readout]"), live = q("[data-tt-live]"), autoBtn = q("[data-tt-auto]"), timeEl = q("[data-tt-time]");
  const soundBtn = q("[data-tt-sound]"), soundLabel = q("[data-tt-sound-label]");
  const ctx2 = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let no = parseInt(ticket.dataset.no, 10) || 193;
  let W = 0, H = 0, P = 0, SW = 0, dpr = 1, cx0 = 0, cy0 = 0, CW = 0, CH = 0;
  let holes = [], bridges = [], strength = [], fibres = null;
  let off = null, offX0 = 0;                          // pre-rendered flat stub (device px), its ticket-space left edge
  let tipIdx = 0, tip = NR;                           // bridges snapped so far, tear tip y
  let th = 0, om = 0, thd = 0, lastSnap = 0, clock = 0, autoPull = 0, autoTip0 = 0;
  let drag = null, hover = false, auto = false, state = "attached"; // attached | flying | gone
  let fl = null;                                       // free-flight state
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, fontsReady = false, liveT = 0;
  let synth = null, soundOn = false;
  const sfx = (n, a) => { if (soundOn && synth) synth.play(n, a); };
  const say = (t) => { if (!live) return; live.textContent = ""; clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 40); };

  /* ---------- geometry ---------- */
  const stubVar = () => {
    const w = host.querySelector(".tt-bay").getBoundingClientRect().width || 600;
    return Math.round(clamp(w * 0.27, 96, 168));
  };
  const buildPerforation = () => {
    const rnd = mulberry(no * 7919);
    holes = [];
    for (let y = NR + 7; y < H - NR - 5; y += HS) holes.push(y);
    // bridges: notch→hole0, hole_i→hole_i+1, … , last hole→notch; tip sits at the bottom of each snapped bridge
    bridges = [];
    const stops = [NR, ...holes, H - NR];
    for (let i = 1; i < stops.length; i++) bridges.push(stops[i]);
    strength = bridges.map(() => 3 + rnd() * 9);   // extra pull (px) each bridge needs
    // the torn line between holes: fibre jitter shared by both edges (they fit back together exactly)
    const n = Math.ceil(H / 1.5) + 2;
    fibres = new Float32Array(n);
    for (let i = 0; i < n; i++) fibres[i] = (rnd() - 0.5) * 1.6 + (rnd() < 0.08 ? (rnd() - 0.5) * 2.2 : 0);
  };
  // x offset of the torn edge at y for the main (-1) or stub (+1) side; holes are cut in half by the line
  const edgeAt = (y, side) => {
    for (const hy of holes) { const dy = y - hy; if (Math.abs(dy) < HR) return side * Math.sqrt(HR * HR - dy * dy); }
    const i = clamp(Math.round(y / 1.5), 0, fibres.length - 1);
    return fibres[i] * 0.7;
  };
  const edgeSamples = () => {
    const ys = [];
    for (let y = NR; y <= H - NR; y += 1.5) ys.push(y);
    for (const hy of holes) for (let k = -4; k <= 4; k++) ys.push(hy + (k / 4) * HR * 0.98);
    ys.push(H - NR);
    return ys.sort((a, b) => a - b);
  };
  const arc = (cx, cy, r, a0, a1, n, out, fx) => { for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push(fx(cx + r * Math.cos(a), cy + r * Math.sin(a))); } };

  const clipMain = () => {
    const R = 14, pts = [], f = (x, y) => `${x.toFixed(2)}px ${y.toFixed(2)}px`;
    arc(R, R, R, Math.PI, Math.PI * 1.5, 6, pts, f);
    arc(P, 0, NR, Math.PI, Math.PI / 2, 8, pts, f);           // top notch, bites down into the paper
    for (const y of edgeSamples()) pts.push(f(P + edgeAt(y, -1), y));
    arc(P, H, NR, -Math.PI / 2, -Math.PI, 8, pts, f);         // bottom notch
    arc(R, H - R, R, Math.PI / 2, Math.PI, 6, pts, f);
    main.style.clipPath = `polygon(${pts.join(",")})`;
  };

  const stubPath = (c) => {
    const R = 14;
    c.beginPath();
    c.moveTo(P + edgeAt(NR, 1), NR);
    c.arc(P, 0, NR, Math.PI / 2, 0, true);
    c.lineTo(W - R, 0); c.arcTo(W, 0, W, R, R);
    c.lineTo(W, H - R); c.arcTo(W, H, W - R, H, R);
    c.lineTo(P + NR, H);
    c.arc(P, H, NR, 0, -Math.PI / 2, true);
    const ys = edgeSamples();
    for (let i = ys.length - 1; i >= 0; i--) c.lineTo(P + edgeAt(ys[i], 1), ys[i]);
    c.closePath();
  };

  const renderOff = () => {
    const cs = getComputedStyle(host);
    const paper = cs.getPropertyValue("--tt-paper").trim() || "#f4f1e8", paper2 = cs.getPropertyValue("--tt-paper-2").trim() || "#ebe7da";
    const ink = "#171714", lime = cs.getPropertyValue("--ma-signal").trim() || "#d0ff41", shadow = cs.getPropertyValue("--tt-shadow").trim() || "rgba(0,0,0,.4)";
    offX0 = P - 3;
    const ow = SW + 3 + 18, oh = H + 22;
    off = off || document.createElement("canvas");
    off.width = Math.ceil(ow * dpr); off.height = Math.ceil(oh * dpr);
    const c = off.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, -offX0 * dpr, 0);
    c.clearRect(offX0, 0, ow, oh);
    // soft contact shadow, baked once so the bending strips carry it with them
    c.save(); c.shadowColor = shadow; c.shadowBlur = 16; c.shadowOffsetY = 8; stubPath(c); c.fillStyle = paper; c.fill(); c.restore();
    c.save(); stubPath(c); c.clip();
    const g = c.createLinearGradient(P, 0, W, H); g.addColorStop(0, paper); g.addColorStop(1, paper2);
    c.fillStyle = g; c.fillRect(P - 4, 0, SW + 6, H);
    c.fillStyle = "rgba(23,23,20,.025)"; for (let x = P; x < W; x += 3) c.fillRect(x, 0, 1, H);
    const cx = P + SW / 2, mono = '"Geist Mono", "JetBrains Mono", ui-monospace, monospace', serif = '"Fraunces", Georgia, serif';
    // lime admit band
    c.fillStyle = lime; c.fillRect(P, NR + 12, SW, 22);
    c.fillStyle = ink; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `600 ${SW < 120 ? 9 : 10}px ${mono}`;
    if ("letterSpacing" in c) c.letterSpacing = "1.6px";
    c.fillText("ADMIT ONE", cx, NR + 23.5);
    // seat
    c.globalAlpha = 0.55; c.font = `500 9px ${mono}`; c.fillText("ROW · SEAT", cx, H * 0.4 - 4);
    c.globalAlpha = 1;
    if ("letterSpacing" in c) c.letterSpacing = "-1px";
    c.font = `600 ${Math.round(clamp(SW * 0.3, 28, 46))}px ${serif}`;
    c.fillText("F12", cx, H * 0.4 + clamp(SW * 0.17, 16, 26));
    if ("letterSpacing" in c) c.letterSpacing = "0px";
    // barcode
    const rnd = mulberry(no * 31 + 7), bw = SW - 30, by = H - 52, bh = 22;
    let x = P + 15;
    c.fillStyle = ink;
    while (x < P + 15 + bw) { const w = rnd() < 0.3 ? 2 : rnd() < 0.15 ? 3 : 1; if (rnd() < 0.62) c.fillRect(x, by, w, bh); x += w + (rnd() < 0.5 ? 1 : 2); }
    if ("letterSpacing" in c) c.letterSpacing = "1.4px";
    c.globalAlpha = 0.6; c.font = `500 9px ${mono}`; c.fillText(`NO. 240-${String(no).padStart(4, "0")}`, cx, H - 19);
    c.globalAlpha = 1;
    if ("letterSpacing" in c) c.letterSpacing = "0px";
    c.restore();
  };

  const layout = () => {
    const r = ticket.getBoundingClientRect();
    if (!r.width || !r.height) return;
    SW = stubVar(); host.style.setProperty("--tt-sw", SW + "px");
    const r2 = ticket.getBoundingClientRect();
    W = r2.width; H = r2.height; P = W - SW;
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cx0 = P - 4; cy0 = -4;
    CW = SW + 8 + Math.ceil(H * 0.62); CH = H + 8 + Math.ceil(SW * 0.62);
    canvas.width = Math.ceil(CW * dpr); canvas.height = Math.ceil(CH * dpr);
    canvas.style.width = CW + "px"; canvas.style.height = CH + "px";
    canvas.style.left = cx0 + "px"; canvas.style.top = cy0 + "px";
    hit.style.width = SW + "px";
    buildPerforation();
    tip = tipIdx === 0 ? NR : bridges[Math.min(tipIdx, bridges.length) - 1];
    clipMain(); renderOff(); draw();
  };

  /* ---------- drawing: flat below the tip, the torn flap rotated above it ---------- */
  const draw = () => {
    if (!off || !W) return;
    const c = ctx2;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (state === "gone") return;
    const sx = (y) => y * dpr, ow = off.width;
    const bent = state === "attached" ? Math.max(0, th) : 0;   // a flap can lift, never sink into the paper under it
    const by = state === "attached" ? tip : 0;
    // flat part (attached below the tip, plus its baked shadow)
    c.setTransform(dpr, 0, 0, dpr, -cx0 * dpr, -cy0 * dpr);
    const fy = Math.max(0, Math.floor(by));
    if (fy < off.height / dpr) c.drawImage(off, 0, sx(fy), ow, off.height - sx(fy), offX0, fy, ow / dpr, off.height / dpr - fy);
    if (state !== "attached" || fy <= 0) return;
    // the torn flap: rigid about the tear tip, lying over the still-attached paper along a crease from the tip
    const px = P, py = tip, ca = Math.cos(bent), sa = Math.sin(bent);
    const e = (px - cx0 + (-ca * px + sa * py)) * dpr, f = (py - cy0 + (-sa * px - ca * py)) * dpr;
    c.setTransform(ca * dpr, sa * dpr, -sa * dpr, ca * dpr, e, f);
    if (bent > 0.004) {
      // crease shadow cast by the lifted flap onto the paper under it
      const k = Math.min(1, bent * 9);
      const g = c.createLinearGradient(0, py, 0, py + 10);
      g.addColorStop(0, `rgba(23,23,20,${(0.26 * k).toFixed(3)})`); g.addColorStop(1, "rgba(23,23,20,0)");
      c.fillStyle = g; c.fillRect(px + 1, py, SW - 2, 10);
    }
    const fw = SW + 3, fh = Math.min(fy + 1, H);   // paper only (its right-hand shadow stays with the flat part); 1px overlap hides the seam
    c.drawImage(off, 0, 0, sx(fw), sx(fh), offX0, 0, fw, fh);
    if (bent > 0.004) {
      // light catches the lifted flap: a faint sheen fading up from the crease
      const g2 = c.createLinearGradient(0, py, 0, py - 40);
      g2.addColorStop(0, `rgba(255,255,255,${Math.min(0.18, bent * 0.5).toFixed(3)})`); g2.addColorStop(1, "rgba(255,255,255,0)");
      c.globalCompositeOperation = "source-atop"; c.fillStyle = g2; c.fillRect(px, py - 40, SW, 40); c.globalCompositeOperation = "source-over";
    }
  };

  /* ---------- tearing physics ---------- */
  const pivot = () => ({ x: P, y: tip });
  const ang = (v) => Math.atan2(v.y, v.x);
  const local = (e) => { const r = ticket.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  const snap = () => {
    tipIdx++;
    tip = bridges[tipIdx - 1];
    om -= 2.2 + Math.random() * 1.5;               // the bend relaxes with a kick each time a bridge lets go
    lastSnap = clock;
    sfx("snap", 0.6 + Math.random() * 0.6);
    syncAria();
    if (tipIdx >= bridges.length) release();
  };

  const syncAria = () => {
    const pct = Math.round((tipIdx / bridges.length) * 100);
    hit.setAttribute("aria-valuenow", String(pct));
    hit.setAttribute("aria-valuetext", pct === 0 ? "Stub attached" : pct >= 100 ? "Stub torn off, checked in" : `${pct}% torn`);
    if (readout) readout.textContent = state === "attached" ? (pct === 0 ? "stub attached" : `${pct}% torn`) : `checked in · ${timeEl.textContent}`;
  };

  const release = () => {
    // rigid pose at the moment the last bridge goes: rotate by th about the bottom of the perforation
    const pv = { x: P, y: H - NR };
    const cRest = { x: P + SW / 2, y: H / 2 };
    const rx = cRest.x - pv.x, ry = cRest.y - pv.y, ca = Math.cos(th), sa = Math.sin(th);
    const c0 = { x: pv.x + ca * rx - sa * ry, y: pv.y + sa * rx + ca * ry };
    let vx = 0, vy = 0;
    if (drag) { vx = drag.vx; vy = drag.vy; }
    else { vx = 140; vy = -160; }
    vx = clamp(vx * 0.6, -420, 420); vy = clamp(vy * 0.5, -360, 160);
    fl = { x: c0.x - cRest.x, y: c0.y - cRest.y, vx, vy, phi: th, wphi: om * 0.5 + vx * 0.004, psi: 0.5 * Math.sign(vx || 1), wpsi: 2, t: 0 };
    state = "flying"; auto = false;
    canvas.style.transformOrigin = `${cRest.x - cx0}px ${cRest.y - cy0}px`;
    endDrag();
    draw();
    host.classList.add("is-torn");
    const now = new Date();
    timeEl.textContent = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    syncAria();
    autoBtn.textContent = "Print another";
    sfx("free");
    say(`Stub torn off. Checked in at ${timeEl.textContent}.`);
    host.dispatchEvent(new CustomEvent("tt:checkin", { bubbles: true, detail: { no } }));
    if (RM) { canvas.classList.add("is-gone"); fl = null; draw(); }
  };

  const stepFlight = (h) => {
    // falling sheet: quadratic drag (more when face-on), lift from the tilt pushes it sideways, the air's
    // restoring torque swings the tilt back → a damped flutter; slow in-plane spin couples to the sway
    const g = 1500, sp = Math.hypot(fl.vx, fl.vy);
    const face = 0.6 + 0.4 * Math.cos(fl.psi);
    fl.vy += (g - 0.024 * face * fl.vy * Math.abs(fl.vy)) * h;
    fl.vx += (3.4 * Math.sin(fl.psi) * Math.max(0, fl.vy) * 0.9 - 1.6 * fl.vx - 0.0025 * fl.vx * Math.abs(fl.vx)) * h;
    fl.wpsi += (-(18 + sp * 0.03) * fl.psi - 0.9 * fl.wpsi - 0.012 * fl.vx) * h;
    fl.psi = clamp(fl.psi + fl.wpsi * h, -1.3, 1.3);
    fl.wphi += (-0.6 * fl.wphi + 0.006 * fl.vx * Math.cos(fl.psi)) * h;
    fl.phi += fl.wphi * h;
    fl.x += fl.vx * h; fl.y += fl.vy * h; fl.t += h;
  };

  const step = (h) => {
    clock += h;
    if (state === "flying") { stepFlight(h); return; }
    if (state !== "attached") return;
    let target, reach = -1;
    if (drag) {
      const pv = pivot();
      const hp = { x: drag.hx, y: Math.min(drag.hy, tip - 22) };
      const pp = { x: drag.px - drag.ox, y: drag.py - drag.oy };
      const a = ang({ x: pp.x - pv.x, y: pp.y - pv.y }) - ang({ x: hp.x - pv.x, y: hp.y - pv.y });
      target = clamp(Math.atan2(Math.sin(a), Math.cos(a)), 0, 0.55);
      // the tear runs as far as the pull (down-and-out from the grab point) can feed it, minus each bridge's toughness
      const pull = Math.max(0, 0.5 * (drag.px - drag.gx) + 0.87 * (drag.py - drag.gy));
      reach = drag.tip0 + KAPPA * pull;
    } else if (auto) {
      autoPull += 300 * h;
      target = 0.2 * Math.min(1, autoPull / 40);
      reach = autoTip0 + KAPPA * autoPull;
    } else {
      target = (tipIdx / bridges.length) * 0.09 + (hover && tipIdx === 0 ? 0.018 : 0); // creased paper stays a little open
    }
    thd = target;
    const k = drag ? 1100 : auto ? 600 : 420, z = drag ? 0.42 : 0.22;
    om += (k * (thd - th) - 2 * z * Math.sqrt(k) * om) * h;
    th += om * h;
    if (th < 0) { th = 0; om = Math.max(0, -om * 0.3); }   // lands back on the paper with a small bounce
    const gap = auto ? 0.012 : SNAP_GAP;
    if (reach >= 0 && tipIdx < bridges.length && reach - strength[tipIdx] > bridges[tipIdx] && clock - lastSnap > gap) snap();
  };

  /* ---------- loop: runs only while something moves, visible and in a visible tab ---------- */
  const settled = () => {
    if (state === "flying") return false;
    if (drag || auto) return false;
    return Math.abs(thd - th) < 0.0005 && Math.abs(om) < 0.002;
  };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (RM) {
      // reduced: the paper follows the hand with no spring, no flutter
      for (let i = 0; i < 4 && state === "attached"; i++) { step(STEP); th = thd; om = 0; }
    } else {
      acc += dt;
      while (acc >= STEP) { step(STEP); acc -= STEP; }
    }
    if (state === "flying" && fl) {
      const f = fl;
      canvas.style.transform = `translate3d(${f.x.toFixed(1)}px, ${f.y.toFixed(1)}px, 0) rotate(${f.phi.toFixed(4)}rad) perspective(700px) rotateY(${(f.psi * 0.85).toFixed(4)}rad) rotateX(${(f.psi * 0.35).toFixed(4)}rad)`;
      const hr = host.getBoundingClientRect(), tr = ticket.getBoundingClientRect();
      if (tr.top + f.y - 40 > hr.bottom || f.t > 6) { state = "gone"; fl = null; canvas.style.transform = ""; draw(); }
    } else draw();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet < 12 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(frame);
  };

  /* ---------- input ---------- */
  const endDrag = () => {
    if (!drag) return;
    try { hit.releasePointerCapture(drag.id); } catch {}
    drag = null; hit.classList.remove("is-drag");
  };
  on(hit, "pointerdown", (e) => {
    if (e.button > 0 || state !== "attached") return;
    e.preventDefault();
    hit.focus({ preventScroll: true, focusVisible: false });
    auto = false;
    const p = local(e), pv = pivot();
    // un-bend the grab point to find where it sits on the flat stub
    const ca = Math.cos(-th), sa = Math.sin(-th), rx = p.x - pv.x, ry = p.y - pv.y;
    const hx = pv.x + ca * rx - sa * ry, hy = pv.y + sa * rx + ca * ry;
    const hyc = Math.min(hy, tip - 22);
    // offset so the effective handle (kept above the tip) starts under the finger
    const ca2 = Math.cos(th), sa2 = Math.sin(th), r2x = hx - pv.x, r2y = hyc - pv.y;
    const bx = pv.x + ca2 * r2x - sa2 * r2y, byy = pv.y + sa2 * r2x + ca2 * r2y;
    drag = { id: e.pointerId, gx: p.x, gy: p.y, tip0: tip, hx, hy: hyc, ox: p.x - bx, oy: p.y - byy, px: p.x, py: p.y, vx: 0, vy: 0, t: performance.now() };
    try { hit.setPointerCapture(e.pointerId); } catch {}
    hit.classList.add("is-drag");
    kick();
  });
  on(hit, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) {
      if (e.pointerType === "mouse" && !hover && state === "attached") { hover = true; kick(); }
      return;
    }
    const p = local(e), now = performance.now(), dts = Math.max(0.004, (now - drag.t) / 1000);
    drag.vx = drag.vx * 0.6 + ((p.x - drag.px) / dts) * 0.4; drag.vy = drag.vy * 0.6 + ((p.y - drag.py) / dts) * 0.4;
    drag.px = p.x; drag.py = p.y; drag.t = now;
    kick();
  });
  on(hit, "pointerleave", () => { if (hover) { hover = false; kick(); } });
  const up = (e) => { if (!drag || (e && e.pointerId !== drag.id)) return; endDrag(); kick(); };
  on(hit, "pointerup", up); on(hit, "pointercancel", up); on(hit, "lostpointercapture", up);

  const startAuto = () => { if (state !== "attached" || auto) return; auto = true; autoPull = 0; autoTip0 = tip; kick(); };
  const tearOne = () => { if (state !== "attached") return; om += 6; snap(); kick(); };
  on(hit, "keydown", (e) => {
    if (state !== "attached") return;
    const k = e.key;
    if (k === "ArrowDown" || k === "ArrowRight") { e.preventDefault(); tearOne(); }
    else if (k === "PageDown") { e.preventDefault(); for (let i = 0; i < 4 && state === "attached"; i++) snap(); om += 8; kick(); }
    else if (k === "End" || k === "Enter" || k === " ") { e.preventDefault(); startAuto(); }
  });

  const reprint = () => {
    no++; tipIdx = 0; th = om = 0; auto = false; state = "attached"; fl = null;
    canvas.style.transform = ""; canvas.classList.remove("is-gone");
    host.classList.remove("is-torn");
    ticket.dataset.no = String(no);
    const ey = q(".tt-eyebrow"); if (ey) ey.textContent = `Checkout · order ${String(no).padStart(4, "0")} · paid`;
    layout(); syncAria();
    canvas.classList.remove("is-new"); void canvas.offsetWidth; canvas.classList.add("is-new");
    autoBtn.textContent = "Tear it for me";
    sfx("print");
    say("New ticket printed. Stub attached.");
  };
  on(canvas, "animationend", () => canvas.classList.remove("is-new"));
  on(autoBtn, "click", () => {
    if (state === "attached") startAuto();
    else reprint();
  });

  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn) {
      if (!synth) synth = createSynth();
      if (!synth) { soundOn = false; soundLabel.textContent = "No audio"; return; }
      synth.resume().catch(() => {});
    }
    soundBtn.setAttribute("aria-checked", String(soundOn));
    soundLabel.textContent = soundOn ? "Sound on" : "Sound off";
  });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(() => { if (state !== "flying") layout(); });
  ro.observe(host.querySelector(".tt-bay"));
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  let alive = true;
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('600 40px "Fraunces"'), document.fonts.load('600 10px "Geist Mono"')])
      .then(() => { if (alive) { fontsReady = true; renderOff(); draw(); } }).catch(() => {});
  }

  layout();
  syncAria();

  return () => {
    alive = false;
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    endDrag();
    if (synth) { synth.close(); synth = null; }
  };
}
