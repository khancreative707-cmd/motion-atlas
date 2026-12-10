import { clamp, reduced } from "../../js/core.js";

// Ice-crack Confirm — a destructive action frozen under a sheet of ice. Holding loads the sheet at your finger: stress
// rises, and like a real impact on a brittle plate the radial cracks run out first (each a meandering random walk with
// short branching spurs, arresting at different lengths), then, as stress keeps climbing, circumferential cracks link
// the radials into rings. Every time a crack front jumps the sheet ticks. Let go early and the stress relaxes — the
// cracks close back up (it refreezes). Reach full stress and it shatters: the network becomes real polygons, each shard
// flies outward with its own spin under gravity, and the action underneath is done (with an undo that refreezes it).

const RATE = 0.4, RELAX = 0.42;

export default function mount(root) {
  const host = root.querySelector(".ma-ice-crack-confirm");
  if (!host) return () => {};
  const pane = host.querySelector("[data-ic-pane]"), cv = host.querySelector("[data-ic-canvas]"), undo = host.querySelector("[data-ic-undo]");
  const readout = host.querySelector("[data-ic-readout]"), live = host.querySelector("[data-ic-live]");
  const g = cv.getContext("2d");
  const ice = document.createElement("canvas"), ig = ice.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 600, H = 190, dpr = 1, stress = 0, holding = false, broken = false, net = null, shards = [], dust = [], shake = 0, sx = 0, sy = 0;
  let frost = 1, raf = 0, last = 0, visible = true, lastFront = 0, said = 0;

  const paintIce = () => {
    ice.width = Math.round(W * dpr); ice.height = Math.round(H * dpr);
    const x = ig; x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, "#e9f2f4"); gr.addColorStop(0.5, "#d3e3e8"); gr.addColorStop(1, "#bfd4db");
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    // frost streaks and trapped bubbles
    for (let i = 0; i < 260; i++) { const px = r() * W, py = r() * H, l = 6 + r() * 30, a = r() * 6.28; x.strokeStyle = `rgba(255,255,255,${0.08 + r() * 0.18})`; x.lineWidth = 0.6 + r(); x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
    for (let i = 0; i < 46; i++) { const px = r() * W, py = r() * H, rr = 0.8 + r() * r() * 3.5; x.strokeStyle = "rgba(255,255,255,.55)"; x.lineWidth = 0.7; x.beginPath(); x.arc(px, py, rr, 0, 6.28); x.stroke(); x.fillStyle = "rgba(60,90,100,.12)"; x.fill(); }
    const sh = x.createLinearGradient(0, 0, W, 0); sh.addColorStop(0.15, "rgba(255,255,255,0)"); sh.addColorStop(0.3, "rgba(255,255,255,.35)"); sh.addColorStop(0.45, "rgba(255,255,255,0)");
    x.fillStyle = sh; x.fillRect(0, 0, W, H);
  };
  const resize = () => {
    const r = pane.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    paintIce(); if (net && !broken) net = build(net.ix / net.W * W, net.iy / net.H * H); draw();
  };

  /* ---------- fracture network ---------- */
  const build = (ix, iy) => {
    const Rmax = Math.max(Math.hypot(ix, iy), Math.hypot(W - ix, iy), Math.hypot(ix, H - iy), Math.hypot(W - ix, H - iy)) + 20;
    const n = 9 + Math.floor(Math.random() * 4), STEP = 6;
    const radials = [];
    for (let i = 0; i < n; i++) {
      let a = ((i + 0.5 + (Math.random() - 0.5) * 0.6) / n) * Math.PI * 2;
      const ang = [a]; for (let r = STEP; r <= Rmax; r += STEP) { a += (Math.random() - 0.5) * (Math.random() < 0.08 ? 0.5 : 0.07); ang.push(a); }
      const spurs = [];
      for (let k = 0; k < 3 + Math.floor(Math.random() * 3); k++) {
        const at = 0.15 + Math.random() * 0.75, side = Math.random() < 0.5 ? -1 : 1, len = 12 + Math.random() * 34;
        spurs.push({ at, side, len, wob: Math.random() * 6 });
      }
      radials.push({ ang, reach: 0.55 + Math.random() * 0.45, spurs, delay: Math.random() * 0.12 });
    }
    const angAt = (rd, r) => { const f = r / STEP, i = Math.min(rd.ang.length - 2, Math.floor(f)); return rd.ang[i] + (rd.ang[i + 1] - rd.ang[i]) * (f - i); };
    const sc = Math.min(W, H * 2.2);
    const rings = [0.12, 0.24, 0.4, 0.62].map((f, k) => ({ R: sc * f * (0.85 + Math.random() * 0.3), at: 0.46 + k * 0.11 + Math.random() * 0.05, segs: radials.map(() => Math.random() < 0.82) }));
    return { ix, iy, W, H, Rmax, radials, rings, angAt, STEP };
  };
  const ptAt = (ang, r) => [net.ix + Math.cos(ang) * r, net.iy + Math.sin(ang) * r];

  const level = () => clamp(stress / 0.72, 0, 1) ** 0.8;
  const drawCracks = (alpha) => {
    const L = level(), n = net.radials.length;
    g.lineCap = "round"; g.lineJoin = "round";
    const stroke = (pts, w) => {
      if (pts.length < 2) return;
      g.beginPath(); g.moveTo(pts[0][0] + 0.8, pts[0][1] + 1); for (const p of pts) g.lineTo(p[0] + 0.8, p[1] + 1);
      g.strokeStyle = `rgba(40,70,82,${0.4 * alpha})`; g.lineWidth = w + 0.6; g.stroke();
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts) g.lineTo(p[0], p[1]);
      g.strokeStyle = `rgba(255,255,255,${0.95 * alpha})`; g.lineWidth = w; g.stroke();
    };
    let front = 0;
    for (const rd of net.radials) {
      const len = net.Rmax * clamp((L - rd.delay) / (1 - rd.delay), 0, 1) * (stress > 0.9 ? 1 : rd.reach);
      front += len;
      const pts = []; for (let r = 0; r <= len; r += net.STEP) pts.push(ptAt(net.angAt(rd, r), r));
      stroke(pts, 1.6);
      for (const sp of rd.spurs) {
        const r0 = sp.at * net.Rmax; if (r0 > len) continue;
        const a0 = net.angAt(rd, r0), base = ptAt(a0, r0), dir = a0 + sp.side * (0.5 + sp.wob * 0.05), l = Math.min(sp.len, (len - r0) * 0.8);
        stroke([base, [base[0] + Math.cos(dir) * l * 0.5, base[1] + Math.sin(dir) * l * 0.5], [base[0] + Math.cos(dir + sp.side * 0.25) * l, base[1] + Math.sin(dir + sp.side * 0.25) * l]], 0.9);
      }
    }
    net.rings.forEach((rg) => {
      const f = clamp((stress - rg.at) / 0.16, 0, 1); if (f <= 0) return;
      for (let i = 0; i < n; i++) {
        if (!rg.segs[i]) continue;
        const a = net.angAt(net.radials[i], rg.R), b0 = net.angAt(net.radials[(i + 1) % n], rg.R); let b = b0; while (b < a) b += Math.PI * 2;
        const pts = []; const steps = 8, end = a + (b - a) * f;
        for (let s = 0; s <= steps; s++) { const t = a + ((end - a) * s) / steps; pts.push(ptAt(t, rg.R * (1 + Math.sin(t * 7 + i) * 0.04))); }
        stroke(pts, 1.2); front += rg.R * f;
      }
    });
    // impact crush: a small white star of pulverised ice
    g.fillStyle = `rgba(255,255,255,${0.75 * alpha * clamp(stress * 3, 0, 1)})`; g.beginPath(); g.arc(net.ix, net.iy, 3 + stress * 5, 0, 6.28); g.fill();
    return front;
  };

  /* ---------- shatter ---------- */
  const shatter = () => {
    broken = true; holding = false; host.classList.add("is-broken"); pane.setAttribute("aria-label", "Project Atlas v2 deleted.");
    undo.tabIndex = 0;
    live.textContent = "Ice broken. Atlas v2 deleted. Undo is available."; readout.textContent = "stress 100% · shattered";
    pane.dispatchEvent(new CustomEvent("ic:confirm", { bubbles: true }));
    if (RM) { shards = []; draw(); return; }
    const n = net.radials.length, bands = [0, ...net.rings.map((r) => r.R)];
    while (bands[bands.length - 1] < net.Rmax) bands.push(bands[bands.length - 1] + 70 + Math.random() * 40);   // the far field breaks into smaller plates too
    for (let i = 0; i < n; i++) for (let k = 0; k < bands.length - 1; k++) {
      const r0 = bands[k], r1 = bands[k + 1], A = net.radials[i], B = net.radials[(i + 1) % n];
      const poly = [];
      for (let r = r0; r <= r1; r += 10) poly.push(ptAt(net.angAt(A, r), r));
      let a1 = net.angAt(A, r1), b1 = net.angAt(B, r1); while (b1 < a1) b1 += Math.PI * 2;
      for (let s = 1; s < 6; s++) poly.push(ptAt(a1 + ((b1 - a1) * s) / 6, r1));
      for (let r = r1; r >= r0; r -= 10) poly.push(ptAt(net.angAt(B, r), r));
      if (r0 > 0) { let a0 = net.angAt(A, r0), b0 = net.angAt(B, r0); while (b0 < a0) b0 += Math.PI * 2; for (let s = 5; s > 0; s--) poly.push(ptAt(a0 + ((b0 - a0) * s) / 6, r0)); }
      let cx = 0, cy = 0; poly.forEach((p) => { cx += p[0]; cy += p[1]; }); cx /= poly.length; cy /= poly.length;
      if (cx < -60 || cy < -60 || cx > W + 60 || cy > H + 60) continue;
      const dx = cx - net.ix, dy = cy - net.iy, d = Math.hypot(dx, dy) || 1, sp = 140 + Math.random() * 220 + 260 / (1 + d / 60);
      shards.push({ poly, cx, cy, x: 0, y: 0, vx: (dx / d) * sp, vy: (dy / d) * sp - 160 - Math.random() * 120, a: 0, va: (Math.random() - 0.5) * 9, life: 1, delay: (d / net.Rmax) * 0.12 });
    }
    for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, s = 100 + Math.random() * 400; dust.push({ x: net.ix, y: net.iy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 100, life: 0.6 + Math.random() * 0.5 }); }
    kick();
  };

  /* ---------- draw ---------- */
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    if (broken) {
      for (const s of shards) {
        if (s.life <= 0) continue;
        g.save(); g.globalAlpha = clamp(s.life * 1.4, 0, 1);
        g.translate(s.cx + s.x, s.cy + s.y); g.rotate(s.a); g.translate(-s.cx, -s.cy);
        g.beginPath(); s.poly.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
        g.save(); g.clip(); g.drawImage(ice, 0, 0, W, H); g.restore();
        g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 1.2; g.stroke();
        g.restore();
      }
      g.fillStyle = "rgba(255,255,255,.8)"; for (const p of dust) if (p.life > 0) { g.globalAlpha = clamp(p.life, 0, 1); g.fillRect(p.x, p.y, 2, 2); }
      g.globalAlpha = 1;
      if (frost < 1) { g.globalAlpha = frost; g.drawImage(ice, 0, 0, W, H); g.globalAlpha = 1; }
      return;
    }
    g.save(); g.translate(sx, sy);
    g.drawImage(ice, 0, 0, W, H);
    // stress whitening around the impact
    if (net && stress > 0) {
      const wg = g.createRadialGradient(net.ix, net.iy, 0, net.ix, net.iy, 40 + stress * 120); wg.addColorStop(0, `rgba(255,255,255,${0.35 * stress})`); wg.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = wg; g.fillRect(0, 0, W, H);
      const f = drawCracks(1);
      if (f > lastFront + 40 && holding) { shake = Math.min(1, shake + 0.5); lastFront = f; }
      if (f < lastFront) lastFront = f;
    }
    g.restore();
    g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1; g.strokeRect(0.5, 0.5, W - 1, H - 1);
  };

  /* ---------- loop ---------- */
  const tick = (now) => {
    raf = 0; if (!visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (!broken) {
      if (holding) stress = Math.min(1, stress + RATE * dt * (1 + stress * 0.6)); else stress = Math.max(0, stress - RELAX * dt);
      shake *= Math.exp(-dt * 18); sx = RM ? 0 : (Math.random() - 0.5) * 3 * shake; sy = RM ? 0 : (Math.random() - 0.5) * 3 * shake;
      const q = Math.floor(stress * 4); if (holding && q > said && q < 4) { said = q; live.textContent = `Cracking, ${q * 25} percent.`; }
      if (!holding && stress === 0 && said) { said = 0; live.textContent = "Released. The ice refroze."; }
      readout.textContent = `stress ${Math.round(stress * 100)}% · ${stress === 0 ? "intact" : holding ? (stress > 0.5 ? "ringing" : "cracking") : "refreezing"}`;
      if (stress >= 1) { draw(); shatter(); }
    } else {
      for (const s of shards) { if (s.delay > 0) { s.delay -= dt; continue; } s.vy += 1500 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.a += s.va * dt; s.life -= dt * 0.9; }
      for (const p of dust) { p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
      shards = shards.filter((s) => s.life > 0); dust = dust.filter((p) => p.life > 0);
      if (frost < 1 && refreezing) { frost = Math.min(1, frost + dt * 1.6); if (frost >= 1) finishRefreeze(); }
    }
    draw();
    const busy = holding || stress > 0 || shake > 0.01 || shards.length || dust.length || refreezing;
    if (busy) raf = requestAnimationFrame(tick); else last = 0;
  };
  const kick = () => { if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  /* ---------- input ---------- */
  let refreezing = false;
  const begin = (x, y) => {
    if (broken) return;
    if (!net || stress === 0) net = build(x, y);
    holding = true; kick();
  };
  const end = () => { if (holding) { holding = false; kick(); } };
  on(pane, "pointerdown", (e) => {
    if (broken || e.target === undo) return;
    e.preventDefault(); try { pane.setPointerCapture(e.pointerId); } catch (_) {}
    const r = pane.getBoundingClientRect(); begin(e.clientX - r.left, e.clientY - r.top);
  });
  on(pane, "pointerup", end); on(pane, "pointercancel", end); on(pane, "lostpointercapture", end);
  on(pane, "keydown", (e) => {
    if (e.target !== pane) return;
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) begin(W / 2, H / 2); }
  });
  on(pane, "keyup", (e) => { if (e.key === " " || e.key === "Enter") end(); });
  on(pane, "blur", end);

  const finishRefreeze = () => { refreezing = false; broken = false; frost = 1; host.classList.remove("is-broken"); stress = 0; net = null; said = 0; draw(); };
  on(undo, "click", (e) => {
    e.stopPropagation(); if (!broken) return;
    undo.tabIndex = -1; pane.setAttribute("aria-label", "Delete project Atlas v2. Hold to break the ice and confirm.");
    live.textContent = "Undone. Atlas v2 restored, and the ice refroze."; readout.textContent = "stress 0% · refreezing";
    pane.dispatchEvent(new CustomEvent("ic:undo", { bubbles: true }));
    pane.focus({ preventScroll: true });
    if (RM) { finishRefreeze(); return; }
    shards = []; dust = []; frost = 0; refreezing = true; host.classList.remove("is-broken"); kick();
  });

  const ro = new ResizeObserver(resize); ro.observe(pane);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(pane);
  on(document, "visibilitychange", () => { if (document.hidden) { stop(); end(); } else kick(); });
  resize();

  return () => { offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); stop(); host.classList.remove("is-broken"); };
}
