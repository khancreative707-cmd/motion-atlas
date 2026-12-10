import { clamp, reduced } from "../../js/core.js";

// Spice Grinder Filter — a chart's time granularity set on a pepper mill. The bars are piles of ground pepper:
// the same pepper (same total area) ground coarse gives a few big grains in a few wide bins, ground fine many small
// grains in many narrow ones. The mill's top is a flywheel: your twist (or the motor) turns it, bearing friction coasts
// it down, and the burr releases grains in proportion to the angle turned. Each grain leaves the mouth on a ballistic
// arc solved to land on its own slot (hex-packed, bottom rows first so every bar rises together), lands with a damped
// bounce and a little spin. Changing the grind turns the brass ring on a spring and tips the old pile out through the
// floor before the new grind falls. Hover a pile for its exact value.

const GR = [
  { name: "Quarter", unit: "quarterly", n: 4, N: 150, label: (i) => `Q${i + 1}` },
  { name: "Month", unit: "monthly", n: 12, N: 330, label: (i) => ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][i] },
  { name: "Week", unit: "weekly", n: 52, N: 620, label: (i) => `W${i + 1}` },
];
const GRAV = 1400, TURNS = 2.6;

export default function mount(root) {
  const host = root.querySelector(".ma-spice-grinder-filter");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const rig = q("[data-sg-rig]"), cv = q("[data-sg-canvas]"), g = cv.getContext("2d"), knob = q("[data-sg-knob]"), chart = q("[data-sg-chart]"), tip = q("[data-sg-tip]");
  const segBtns = [...host.querySelectorAll("[data-sg-g]")], grindBtn = q("[data-sg-grind]"), readout = q("[data-sg-readout]"), live = q("[data-sg-live]");
  const RM = reduced();
  const uid = "sg" + Math.random().toString(36).slice(2, 8);
  live.id = uid + "-live"; knob.setAttribute("aria-describedby", live.id);
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const rng = (() => { let s = 777; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

  // a year of weekly signups: growth + a summer dip + a launch spike + noise
  const weeks = Array.from({ length: 52 }, (_, w) => Math.round(180 + w * 3.2 - 60 * Math.exp(-((w - 30) ** 2) / 40) + 140 * Math.exp(-((w - 44) ** 2) / 3) + (rng() - 0.5) * 50));
  const binsFor = (gi) => { const n = GR[gi].n, b = new Array(n).fill(0); weeks.forEach((v, w) => { b[Math.min(n - 1, Math.floor((w * n) / 52))] += v; }); return b; };

  const S = { gi: 1, ring: 1, ringV: 0, phi: 0, om: 0, held: null, hx: 0, hphi: 0, auto: false, acc: 0, grains: [], queue: [], slots: [], bins: [], hover: -1, focus: 0, t: 0, jolt: 0, joltV: 0, lastClick: 0 };

  let W = 600, H = 380, dpr = 1, light = false, cx0 = 40, cx1 = 580, cy0 = 160, cy1 = 356, MX = 300, MT = 8, MB = 140;
  const sprites = new Map();
  const sprite = (r) => {   // a pre-rendered pepper grain per size: cracked, dark, one highlight
    const k = r.toFixed(1); if (sprites.has(k)) return sprites.get(k);
    const s = Math.ceil(r * 2 + 4), c = document.createElement("canvas"); c.width = c.height = Math.ceil(s * dpr); const x = c.getContext("2d"); x.scale(dpr, dpr);
    const list = [];
    for (let v = 0; v < 4; v++) {
      const cc = document.createElement("canvas"); cc.width = cc.height = c.width; const y = cc.getContext("2d"); y.scale(dpr, dpr);
      y.translate(s / 2, s / 2); y.beginPath();
      for (let a = 0; a < 7; a++) { const ang = (a / 7) * Math.PI * 2, rr = r * (0.72 + 0.28 * Math.abs(Math.sin(a * 2.3 + v * 1.7))); a ? y.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr) : y.moveTo(rr, 0); }
      y.closePath(); const gr = y.createRadialGradient(-r * 0.35, -r * 0.35, 0, 0, 0, r); gr.addColorStop(0, v % 2 ? "#6b5a48" : "#5a4a3a"); gr.addColorStop(1, "#1d1813"); y.fillStyle = gr; y.fill();
      if (r > 2.5) { y.fillStyle = "rgba(255,240,215,.35)"; y.beginPath(); y.arc(-r * 0.3, -r * 0.35, r * 0.2, 0, Math.PI * 2); y.fill(); y.strokeStyle = "rgba(0,0,0,.35)"; y.lineWidth = 0.6; y.beginPath(); y.moveTo(-r * 0.4, r * 0.1); y.lineTo(r * 0.3, -r * 0.2); y.stroke(); }
      list.push(cc);
    }
    const out = { list, s }; sprites.set(k, out); return out;
  };

  /* ---------- layout + slots ---------- */
  const buildSlots = () => {
    const G = GR[S.gi], b = binsFor(S.gi), max = Math.max(...b) * 1.08, n = G.n, bw = (cx1 - cx0) / n, gap = Math.max(1.5, bw * 0.16);
    const ch = cy1 - cy0;
    S.bins = b.map((v, i) => ({ v, x: cx0 + i * bw + gap / 2, w: bw - gap, h: (v / max) * ch }));
    const area = S.bins.reduce((a, bin) => a + bin.w * bin.h, 0), r = Math.min((bw - gap) / 2, Math.sqrt(area / (G.N * 3.46))), rowH = 2 * r * 0.87;   // grain size from how many grains this grind makes
    const slots = [];
    S.bins.forEach((bin, i) => {
      const cols = Math.max(1, Math.floor(bin.w / (2 * r))), rows = Math.max(1, Math.round(bin.h / rowH)), pad = (bin.w - cols * 2 * r) / 2;
      bin.top = cy1 - rows * rowH; bin.rows = rows;
      for (let row = 0; row < rows; row++) {
        const off = cols > 1 && row % 2 ? r * 0.5 : 0, nc = cols > 1 && row % 2 ? cols - 1 : cols;
        for (let c = 0; c < Math.max(1, nc); c++) slots.push({ x: bin.x + pad + r + c * 2 * r + off + (rng() - 0.5) * r * 0.25, y: cy1 - r - row * rowH, row, bin: i, k: rng() });
      }
    });
    slots.sort((a, b2) => a.row - b2.row || a.k - b2.k);   // every bar rises together
    S.slots = slots; S.r = r;
  };
  const layout = () => {
    const rr = rig.getBoundingClientRect(); W = Math.max(260, rr.width); H = Math.max(240, rr.height);
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); sprites.clear();
    cx0 = 34; cx1 = W - 8; cy1 = H - 22; cy0 = H * 0.44; MX = W / 2; MT = 6; MB = cy0 - 26;
    Object.assign(knob.style, { left: `${MX - 34}px`, top: `${MT}px`, width: "68px", height: `${(MB - MT) * 0.32}px` });
    light = document.documentElement.dataset.theme === "light";
    const had = S.grains.filter((g2) => g2.state !== "out").length;
    buildSlots();
    // re-place what has already landed (resize): grains snap to the new slots
    S.grains = S.slots.slice(0, Math.min(had, S.slots.length)).map((s) => ({ x: s.x, y: s.y, tx: s.x, ty: s.y, state: "rest", v: Math.floor(s.k * 4), a: s.k * 6, bin: s.bin, r: S.r }));
    S.queue = S.slots.slice(S.grains.length);
    draw();
  };

  /* ---------- simulation ---------- */
  const say = (m) => { live.textContent = m; };
  const emit = () => {
    const s = S.queue.shift(); if (!s) return;
    const sx = MX + (rng() - 0.5) * 8, sy = MB + 4, T = 0.28 + rng() * 0.22 + Math.abs(s.x - sx) / 2600;
    S.grains.push({ x: sx, y: sy, sx, sy, tx: s.x, ty: s.y, T, t: 0, state: "fly", v: Math.floor(s.k * 4), a: rng() * 6, av: (rng() - 0.5) * 18, bin: s.bin, r: S.r, bo: 0, bv: 0 });
  };
  const physics = (dt) => {
    S.t += dt;
    // knob flywheel: hand follows, motor when auto, friction otherwise
    if (S.held !== null) { const w = (S.hphi - S.phi) / Math.max(dt, 1e-3); S.om += (w - S.om) * Math.min(1, dt * 30); }
    else if (S.auto && S.queue.length) S.om += (7.5 - S.om) * Math.min(1, dt * 4);
    else { const f = 6 * dt; S.om = Math.abs(S.om) <= f ? 0 : S.om - Math.sign(S.om) * f; }
    const dphi = S.om * dt; S.phi += dphi;
    if (S.queue.length) { S.acc += (Math.abs(dphi) * (S.slots.length)) / (TURNS * Math.PI * 2); while (S.acc >= 1 && S.queue.length) { S.acc -= 1; emit(); } }
    else { S.acc = 0; if (S.auto) { S.auto = false; done(); } }
    if (Math.floor(S.phi / 0.52) !== S.lastClick) { S.lastClick = Math.floor(S.phi / 0.52); S.joltV += 18 * Math.sign(S.om || 1); }
    S.joltV += (-900 * S.jolt - 24 * S.joltV) * dt; S.jolt += S.joltV * dt;
    S.ringV += (-160 * (S.ring - S.gi) - 16 * S.ringV) * dt; S.ring += S.ringV * dt;
    for (let i = S.grains.length - 1; i >= 0; i--) {
      const p = S.grains[i];
      if (p.state === "fly") {
        p.t += dt; const u = Math.min(1, p.t / p.T);
        // ballistic arc through (sx,sy) → (tx,ty) in time T: y = sy + vy0·t + ½g t², vy0 solved
        const vy0 = (p.ty - p.sy - 0.5 * GRAV * p.T * p.T) / p.T;
        p.x = p.sx + (p.tx - p.sx) * u; p.y = p.sy + vy0 * p.t + 0.5 * GRAV * p.t * p.t; p.a += p.av * dt;
        if (u >= 1) { p.state = "land"; p.x = p.tx; p.y = p.ty; p.bv = -(vy0 + GRAV * p.T) * 0.02; p.bo = 0; p.av *= 0.3; }
      } else if (p.state === "land") {
        p.bv += (-700 * p.bo - 20 * p.bv) * dt; p.bo += p.bv * dt; p.a += p.av * dt; p.av *= Math.exp(-dt * 8);
        if (Math.abs(p.bo) < 0.05 && Math.abs(p.bv) < 0.5) { p.state = "rest"; p.bo = 0; }
      } else if (p.state === "out") {
        p.vy += GRAV * dt; p.y += p.vy * dt; p.x += p.vx * dt; p.a += p.av * dt;
        if (p.y > H + 20) S.grains.splice(i, 1);
      }
    }
  };
  const moving = () => S.held !== null || S.auto || Math.abs(S.om) > 0 || S.grains.some((p) => p.state !== "rest") || Math.abs(S.ringV) > 0.01 || Math.abs(S.ring - S.gi) > 0.002 || Math.abs(S.joltV) > 0.1;

  /* ---------- drawing ---------- */
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const fgc = light ? "23,23,20" : "242,241,234";
    // axis + gridlines + labels
    g.font = `500 10px ui-monospace, "Geist Mono", monospace`; g.textBaseline = "middle"; g.textAlign = "right";
    const max = Math.max(...S.bins.map((b) => b.v)) * 1.08;
    for (let k = 0; k <= 3; k++) { const y = cy1 - ((cy1 - cy0) * k) / 3; g.strokeStyle = `rgba(${fgc},${k ? 0.08 : 0.3})`; g.lineWidth = 1; g.beginPath(); g.moveTo(cx0, y); g.lineTo(cx1, y); g.stroke(); if (k) { g.fillStyle = `rgba(${fgc},.45)`; g.fillText(String(Math.round((max * k) / 3)), cx0 - 6, y); } }
    g.textAlign = "center"; g.textBaseline = "top";
    const n = S.bins.length, every = n > 20 ? (W < 500 ? 13 : 4) : n > 6 && W < 500 ? 2 : 1;
    S.bins.forEach((b, i) => { if (i % every === 0) { g.fillStyle = `rgba(${fgc},${i === S.hover || i === S.focusShow ? 0.95 : 0.45})`; g.fillText(GR[S.gi].label(i), b.x + b.w / 2, cy1 + 7); } });
    if (S.hover >= 0) { const b = S.bins[S.hover]; g.fillStyle = `rgba(${fgc},.06)`; g.fillRect(b.x - 1, cy0, b.w + 2, cy1 - cy0); g.fillStyle = "#d0ff41"; g.fillRect(b.x, cy1 + 1, b.w, 2); }
    // grains
    const sp = sprite(S.r);
    for (const p of S.grains) { const s = p.r === S.r ? sp : sprite(p.r); g.save(); g.translate(p.x, p.y + (p.bo || 0)); g.rotate(p.a); g.drawImage(s.list[p.v], -s.s / 2, -s.s / 2, s.s, s.s); g.restore(); }
    drawMill();
    readout.textContent = `${S.grains.filter((p) => p.state !== "out").length} / ${S.slots.length} grains · ${GR[S.gi].unit}`;
  };
  const drawMill = () => {
    const x = MX + S.jolt * 0.15, top = MT, bot = MB, h = bot - top, kh = h * 0.3, bw = 30, ring = bot - h * 0.12;
    g.save(); g.translate(x, 0); g.rotate(S.jolt * 0.0015); g.translate(-x, 0);
    g.fillStyle = light ? "rgba(40,30,10,.12)" : "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(x + 8, bot + 6, 30, 5, 0, 0, Math.PI * 2); g.fill();
    // body: walnut, waisted
    const body = () => { g.beginPath(); g.moveTo(x - bw * 0.85, top + kh); g.bezierCurveTo(x - bw * 0.55, top + kh + h * 0.2, x - bw * 0.55, ring - h * 0.25, x - bw, ring); g.lineTo(x + bw, ring); g.bezierCurveTo(x + bw * 0.55, ring - h * 0.25, x + bw * 0.55, top + kh + h * 0.2, x + bw * 0.85, top + kh); g.closePath(); };
    let gr = g.createLinearGradient(x - bw, 0, x + bw, 0); gr.addColorStop(0, "#2a1a10"); gr.addColorStop(0.3, "#7a4c2c"); gr.addColorStop(0.42, "#9a6a44"); gr.addColorStop(1, "#24160d");
    body(); g.fillStyle = gr; g.fill();
    g.save(); body(); g.clip(); g.strokeStyle = "rgba(0,0,0,.18)"; g.lineWidth = 1; for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(x + k * 8, top + kh); g.quadraticCurveTo(x + k * 5, (top + kh + ring) / 2, x + k * 8.5, ring); g.stroke(); } g.restore();
    // brass ring with the grind marks, turns to the chosen grind
    gr = g.createLinearGradient(x - bw, 0, x + bw, 0); gr.addColorStop(0, "#6b5626"); gr.addColorStop(0.35, "#e6cf8a"); gr.addColorStop(1, "#5a4720");
    g.fillStyle = gr; g.fillRect(x - bw, ring, bw * 2, h * 0.09);
    for (let k = 0; k < 3; k++) { const a = (k - S.ring) * 0.9, c = Math.cos(a); if (c < 0.1) continue; g.fillStyle = k === S.gi ? "#171714" : "rgba(23,23,20,.45)"; g.beginPath(); g.arc(x + Math.sin(a) * bw * 0.92, ring + h * 0.045, (1 + k) * 0.9 * c, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = "#d0ff41"; g.beginPath(); g.moveTo(x, ring - 1); g.lineTo(x - 4, ring - 7); g.lineTo(x + 4, ring - 7); g.closePath(); g.fill();
    // mouth
    g.fillStyle = "#1a120b"; g.beginPath(); g.ellipse(x, bot - 1, bw * 0.55, 3.5, 0, 0, Math.PI * 2); g.fill();
    // knob: fluted cap that turns
    const kb = top + kh, kw = bw * 1.05;
    gr = g.createLinearGradient(x - kw, 0, x + kw, 0); gr.addColorStop(0, "#24160d"); gr.addColorStop(0.32, "#8a5a36"); gr.addColorStop(1, "#1e120a");
    g.beginPath(); g.moveTo(x - kw, kb); g.lineTo(x - kw * 0.9, top + 10); g.quadraticCurveTo(x, top - 6, x + kw * 0.9, top + 10); g.lineTo(x + kw, kb); g.closePath(); g.fillStyle = gr; g.fill();
    for (let k = 0; k < 16; k++) { const a = k * 0.3927 + S.phi, c = Math.cos(a); if (c < 0.05) continue; g.strokeStyle = `rgba(0,0,0,${0.35 * c})`; g.lineWidth = 1.6 * c; g.beginPath(); g.moveTo(x + Math.sin(a) * kw * 0.92, top + 12); g.lineTo(x + Math.sin(a) * kw * 0.97, kb - 3); g.stroke(); }
    g.fillStyle = "#d9c08a"; g.beginPath(); g.arc(x, top + 4, 4, 0, Math.PI * 2); g.fill();
    g.restore();
  };

  /* ---------- actions ---------- */
  const done = () => say(`Ground ${GR[S.gi].unit}: ${S.bins.length} piles. Peak ${GR[S.gi].label(S.bins.reduce((a, b, i, arr) => (b.v > arr[a].v ? i : a), 0))} with ${Math.max(...S.bins.map((b) => b.v)).toLocaleString("en-US")} signups.`);
  const setGrind = (gi, grind = true) => {
    gi = clamp(gi, 0, 2); if (gi === S.gi && S.queue.length === 0 && S.grains.length) { if (grind) say(`Already ${GR[gi].unit}.`); return; }
    S.gi = gi; segBtns.forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.sgG === gi)));
    knob.setAttribute("aria-valuenow", String(gi)); knob.setAttribute("aria-valuetext", GR[gi].unit[0].toUpperCase() + GR[gi].unit.slice(1)); S.hover = -1; tip.classList.remove("is-on");
    for (const p of S.grains) { p.state = "out"; p.vx = (rng() - 0.5) * 60; p.vy = -rng() * 80; p.av = (rng() - 0.5) * 10; }
    buildSlots(); S.queue = S.slots.slice();
    if (RM) { S.grains = S.slots.map((s) => ({ x: s.x, y: s.y, state: "rest", v: Math.floor(s.k * 4), a: s.k * 6, bin: s.bin, r: S.r })); S.queue = []; S.ring = gi; draw(); done(); return; }
    say(`Grinding ${GR[gi].unit}…`); S.auto = grind; kick();
  };
  segBtns.forEach((b) => on(b, "click", () => setGrind(+b.dataset.sgG)));
  on(host.querySelector("[data-sg-seg]"), "keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); const gi = clamp(S.gi + (e.key === "ArrowRight" ? 1 : -1), 0, 2); setGrind(gi); segBtns[gi].focus(); } });
  on(grindBtn, "click", () => { if (S.queue.length) { if (RM) setGrind(S.gi); else { S.auto = true; kick(); } } else { S.grains.forEach((p) => { p.state = "out"; p.vx = (rng() - 0.5) * 60; p.vy = -rng() * 80; p.av = 4; }); S.queue = S.slots.slice(); if (RM) { setGrind(S.gi); return; } S.auto = true; say("Fresh grind."); kick(); } });
  on(knob, "pointerdown", (e) => { S.held = e.pointerId; S.hx = e.clientX; S.hphi = S.phi; S.auto = false; knob.classList.add("is-held"); knob.setPointerCapture?.(e.pointerId); kick(); });
  on(knob, "pointermove", (e) => { if (S.held !== e.pointerId) return; S.hphi += (e.clientX - S.hx) / 28; S.hx = e.clientX; if (RM && S.queue.length) setGrind(S.gi); });
  const up = (e) => { if (S.held !== e.pointerId) return; S.held = null; knob.classList.remove("is-held"); kick(); };
  on(knob, "pointerup", up); on(knob, "pointercancel", up);
  on(knob, "keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); setGrind(S.gi + 1); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); setGrind(S.gi - 1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); grindBtn.click(); }
  });
  const showTip = (i) => {
    S.hover = i; if (i < 0) { tip.classList.remove("is-on"); draw(); return; }
    const b = S.bins[i]; tip.textContent = `${GR[S.gi].label(i)} · ${b.v.toLocaleString("en-US")}`;
    tip.style.left = `${clamp(b.x + b.w / 2, 60, W - 60)}px`; tip.style.top = `${Math.min(b.top, cy1 - 8)}px`; tip.classList.add("is-on"); draw();
  };
  const binAt = (e) => { const r = rig.getBoundingClientRect(), x = e.clientX - r.left; return S.bins.findIndex((b) => x >= b.x - 1 && x <= b.x + b.w + 1); };
  on(chart, "pointermove", (e) => showTip(binAt(e)));
  on(chart, "pointerdown", (e) => showTip(binAt(e)));
  on(chart, "pointerleave", (e) => { if (e.pointerType === "mouse") showTip(-1); });
  on(chart, "keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return; e.preventDefault();
    S.focus = e.key === "Home" ? 0 : e.key === "End" ? S.bins.length - 1 : clamp(S.focus + (e.key === "ArrowRight" ? 1 : -1), 0, S.bins.length - 1);
    showTip(S.focus); say(`${GR[S.gi].label(S.focus)}: ${S.bins[S.focus].v.toLocaleString("en-US")} signups.`);
  });
  on(chart, "blur", () => showTip(-1));

  let raf = 0, last = 0, visible = false, dead = false, everSeen = false;
  const frame = (now) => {
    raf = 0; if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.04, (now - (last || now)) / 1000); last = now;
    physics(dt / 2); physics(dt / 2); draw();
    if (moving()) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (dead || !visible || document.hidden) return; if (RM) { draw(); return; } if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  const ro = new ResizeObserver(layout); ro.observe(rig);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { if (!everSeen) { everSeen = true; if (RM) setGrind(1); else { S.queue = S.slots.slice(); S.auto = true; } } kick(); } else stop(); }); io.observe(rig);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  const mo = new MutationObserver(() => { light = document.documentElement.dataset.theme === "light"; draw(); }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  layout();
  host.spiceGrinder = { set: setGrind, bins: () => S.bins.map((b) => b.v) };

  return () => { dead = true; stop(); offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); mo.disconnect(); sprites.clear(); delete host.spiceGrinder; };
}
