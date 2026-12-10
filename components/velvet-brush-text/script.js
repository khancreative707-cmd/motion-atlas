import { clamp, reduced } from "../../js/core.js";

// Velvet Brush Text — a gift code pressed into a velvet panel. Velvet looks lighter or darker depending on which
// way its pile leans, so every 4 px cell holds a fibre tilt p (2D, |p| ≤ 1) and a set direction r. A brushing hand
// drags the fibres it passes toward its own direction (falloff with distance, harder when faster); fibres are damped
// rotational springs back toward their set (p'' = −k(p − r) − c·p'), so they spring back a little and shimmer as they
// settle, and anything bent past the yield point takes a new set (plastic), which is why a stroke stays written.
// The message cells were crushed when it was pressed, so their pile is fixed lying down — the same way the panel
// starts. Brush the panel up against the nap and everything around the letters turns over; the letters can't.
// Shading per cell: base + diffuse on the tilt (light from above) + sheen on laid pile + a fibre-noise texture.

let CELL = 4; const STEP = 1 / 60, CODE = "ATLAS·40";
const TONES = { lime: [[86, 112, 10], [208, 255, 65]], ink: [[22, 22, 19], [120, 118, 104]] };

export default function mount(root) {
  const host = root.querySelector(".ma-velvet-brush-text");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const sw = q("[data-vb-swatch]"), canvas = q("[data-vb-canvas]"), readout = q("[data-vb-readout]"), live = q("[data-vb-live]");
  const revealBtn = q("[data-vb-reveal]"), smoothBtn = q("[data-vb-smooth]"), codeEl = q("[data-vb-code]"), copyBtn = q("[data-vb-copy]");
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const TONE = TONES[host.dataset.tone] || TONES.lime;
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0, alive = true;
  let W = 0, H = 0, dpr = 1, gw = 0, gh = 0, n = 0;
  let px, py, vx, vy, rx, ry, mask, ma, grain, img, small, sctx, fibre = null;
  let revealed = false, brushedPct = 0, autoB = null;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 80); };

  const DOWN = 0.85;   // lying-down pile, leaning toward the bottom (+y)

  /* ---------- field ---------- */
  const alloc = () => {
    n = gw * gh;
    px = new Float32Array(n); py = new Float32Array(n); vx = new Float32Array(n); vy = new Float32Array(n);
    rx = new Float32Array(n); ry = new Float32Array(n); mask = new Uint8Array(n); ma = new Float32Array(n); grain = new Float32Array(n);
    for (let i = 0; i < n; i++) { py[i] = ry[i] = DOWN; px[i] = rx[i] = (Math.random() - 0.5) * 0.08; grain[i] = Math.random(); }
    small = document.createElement("canvas"); small.width = gw; small.height = gh; sctx = small.getContext("2d");
    img = sctx.createImageData(gw, gh);
  };
  const buildMask = () => {
    const c = document.createElement("canvas"); c.width = gw; c.height = gh; const x = c.getContext("2d");
    const fs = Math.min(gh * 0.5, gw / (CODE.length * 0.68));
    x.font = `italic 600 ${fs}px Fraunces, Georgia, serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#000";
    x.fillText(CODE, gw / 2, gh * 0.52);
    const d = x.getImageData(0, 0, gw, gh).data;
    for (let i = 0; i < n; i++) { ma[i] = d[i * 4 + 3] / 255; mask[i] = d[i * 4 + 3] > 150 ? 1 : 0; if (mask[i]) { px[i] = rx[i] = 0; py[i] = ry[i] = DOWN; vx[i] = vy[i] = 0; } }
  };

  /* ---------- brushing ---------- */
  const brush = (x, y, dx, dy, speed, rad) => {
    const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    const s = clamp(speed / 900, 0.25, 1);
    const R = rad / CELL, cx = x / CELL, cy = y / CELL;
    const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(gw - 1, Math.ceil(cx + R)), y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(gh - 1, Math.ceil(cy + R));
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const d2 = ((i - cx) ** 2 + (j - cy) ** 2) / (R * R); if (d2 > 1) continue;
      const k = j * gw + i; if (mask[k]) continue;
      const f = (1 - d2) * (1 - d2) * s * (0.85 + 0.3 * grain[k]);
      // the hand drags the fibre tips along with it
      px[k] += (ux - px[k]) * f * 0.9; py[k] += (uy - py[k]) * f * 0.9;
      vx[k] += ux * f * 9; vy[k] += uy * f * 9;
      if (RM) { rx[k] = px[k]; ry[k] = py[k]; }
    }
    host.classList.add("is-touched");
    quiet = 0;
  };
  const stepField = (h) => {
    const k = 260, c = 2 * 0.42 * Math.sqrt(k);
    let moving = 0;
    for (let i = 0; i < n; i++) {
      if (mask[i]) continue;
      let ax = -k * (px[i] - rx[i]) - c * vx[i], ay = -k * (py[i] - ry[i]) - c * vy[i];
      vx[i] += ax * h; vy[i] += ay * h; px[i] += vx[i] * h; py[i] += vy[i] * h;
      const m = Math.hypot(px[i], py[i]); if (m > 1) { px[i] /= m; py[i] /= m; }
      // plastic set: bent past the yield point, the pile stays where it was pushed (most of the way)
      const ex = px[i] - rx[i], ey = py[i] - ry[i], e = Math.hypot(ex, ey);
      if (e > 0.22) { const t = (e - 0.22) / e * 0.85; rx[i] += ex * t; ry[i] += ey * t; }
      moving += Math.abs(vx[i]) + Math.abs(vy[i]);
    }
    return moving / n;
  };

  /* ---------- render ---------- */
  const mkFibre = () => {
    const c = document.createElement("canvas"); c.width = c.height = 96; const x = c.getContext("2d");
    const id = x.createImageData(96, 96);
    for (let i = 0; i < 96 * 96; i++) { const v = 128 + (Math.random() - 0.5) * 90; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
    x.putImageData(id, 0, 0);
    return ctx.createPattern(c, "repeat");
  };
  const draw = () => {
    const d = img.data, [lo, hi] = TONE;
    let up = 0, around = 0;
    for (let i = 0; i < n; i++) {
      const tx = px[i], ty = py[i], tilt = Math.min(1, Math.hypot(tx, ty));
      // pile leaning away from the light (down) shows tips: dark and rich; leaning toward it shows the lit sides
      let L = 0.42 - 0.3 * ty - 0.08 * tx + 0.14 * tilt * tilt + (grain[i] - 0.5) * 0.07;
      if (ma[i] > 0) { const Lt = 0.42 - 0.3 * DOWN + 0.14 * DOWN * DOWN + (grain[i] - 0.5) * 0.07 - 0.03; L = L * (1 - ma[i]) + Lt * ma[i]; }   // antialiased letter edge
      L = clamp(L, 0, 1);
      const o = i * 4;
      d[o] = lo[0] + (hi[0] - lo[0]) * L; d[o + 1] = lo[1] + (hi[1] - lo[1]) * L; d[o + 2] = lo[2] + (hi[2] - lo[2]) * L; d[o + 3] = 255;
      if (!mask[i]) { const j = (i / gw) | 0; if (j > gh * 0.2 && j < gh * 0.85) { around++; if (ry[i] < -0.1) up++; } }
    }
    sctx.putImageData(img, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = 0.22; ctx.fillStyle = fibre; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    // soft pile vignette at the panel edges
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.28)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    brushedPct = around ? up / around : 0;
  };

  const syncUI = () => {
    const pct = Math.round(brushedPct * 100);
    readout.textContent = revealed ? `revealed · ${CODE}` : pct < 2 ? "nap down · 0% brushed" : `against the nap · ${pct}%`;
    if (!revealed && brushedPct > 0.55) {
      revealed = true; host.classList.add("is-revealed");
      codeEl.textContent = CODE.replace("·", "-"); copyBtn.disabled = false;
      say(`Revealed. Your gift code is ${CODE.replace("·", " ")}.`);
    }
  };

  /* ---------- loop ---------- */
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (autoB) runAuto(dt);
    let m = 0;
    if (RM) { for (let i = 0; i < n; i++) { if (!mask[i]) { px[i] = rx[i]; py[i] = ry[i]; vx[i] = vy[i] = 0; } } }
    else { acc += dt; let s = 0; while (acc >= STEP && s < 3) { m = stepField(STEP); acc -= STEP; s++; } if (s === 3) acc = 0; }
    draw(); syncUI();
    quiet = m > 0.004 || autoB || drag ? 0 : quiet + 1;
    if (quiet < 6 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  // invisible clothes-brush: boustrophedon strokes across the panel, up or down
  const runAuto = (dt) => {
    const a = autoB, strokes = Math.max(4, Math.round(W / 70));
    a.t += dt / (RM ? 0.05 : 0.2);
    const k = Math.floor(a.t);
    if (k >= strokes) { autoB = null; return; }
    const f = a.t - k, x = ((k + 0.5) / strokes) * W + Math.sin(f * 6) * 6, yA = a.dir < 0 ? H + 10 : -10, yB = a.dir < 0 ? -10 : H + 10;
    const prev = a.prev, y = yA + (yB - yA) * f;
    if (prev && prev.k === k) brush(x, y, x - prev.x, y - prev.y, 900, W / strokes * 0.9);
    a.prev = { k, x, y };
    if (RM) { for (let s = 0; s < 12; s++) { const ff = s / 11, yy = yA + (yB - yA) * ff; brush(x, yy, 0, a.dir, 900, W / strokes * 0.9); } a.t = k + 1; a.prev = null; }
  };
  on(revealBtn, "click", () => { autoB = { t: 0, dir: -1, prev: null }; kick(); });
  on(smoothBtn, "click", () => {
    autoB = { t: 0, dir: 1, prev: null }; revealed = false; host.classList.remove("is-revealed", "is-touched");
    codeEl.textContent = "••••-••"; copyBtn.disabled = true; say("Smoothed down. The code is hidden again."); kick();
  });
  on(copyBtn, "click", () => { const t = CODE.replace("·", "-"); try { navigator.clipboard?.writeText(t).catch(() => {}); } catch {} copyBtn.textContent = "Copied"; say(`Copied ${t}.`); setTimeout(() => { if (alive) copyBtn.textContent = "Copy"; }, 1400); });

  /* ---------- input ---------- */
  const local = (e) => { const r = sw.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  let drag = null;
  on(sw, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    const p = local(e); drag = { id: e.pointerId, x: p.x, y: p.y, t: performance.now() };
    try { sw.setPointerCapture(e.pointerId); } catch {}
    kick();
  });
  on(sw, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ce of ev.length ? ev : [e]) {
      const p = local(ce), now = performance.now(), dts = Math.max(0.004, (now - drag.t) / 1000);
      const dx = p.x - drag.x, dy = p.y - drag.y, dist = Math.hypot(dx, dy);
      if (dist < 1.5) continue;
      // stamp along the segment so fast strokes don't skip
      const steps = Math.ceil(dist / 6), rad = e.pointerType === "touch" ? 30 : 24;
      for (let s = 1; s <= steps; s++) brush(drag.x + (dx * s) / steps, drag.y + (dy * s) / steps, dx, dy, dist / dts, rad);
      drag.x = p.x; drag.y = p.y; drag.t = now;
    }
    kick();
  });
  const up = (e) => { if (!drag || (e && e.pointerId !== drag.id)) return; try { sw.releasePointerCapture(drag.id); } catch {} drag = null; kick(); };
  on(sw, "pointerup", up); on(sw, "pointercancel", up); on(sw, "lostpointercapture", up);

  /* ---------- layout + lifecycle ---------- */
  const layout = () => {
    if (!sw.getBoundingClientRect().width) return;
    const nw = sw.clientWidth, nh = sw.clientHeight;
    if (nw === W && nh === H) return;
    W = nw; H = nh; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.ceil(W * dpr); canvas.height = Math.ceil(H * dpr);
    CELL = W < 520 ? 3 : 4; gw = Math.ceil(W / CELL); gh = Math.ceil(H / CELL);
    alloc(); buildMask(); if (!fibre) fibre = mkFibre();
    revealed = false; host.classList.remove("is-revealed"); codeEl.textContent = "••••-••"; copyBtn.disabled = true;
    draw(); syncUI();
  };
  const ro = new ResizeObserver(layout); ro.observe(sw);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  if (document.fonts && document.fonts.load) document.fonts.load('italic 600 40px "Fraunces"').then(() => { if (alive && n) { buildMask(); draw(); } }).catch(() => {});
  layout();

  return () => {
    alive = false;
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0; clearTimeout(liveT);
    if (drag) { try { sw.releasePointerCapture(drag.id); } catch {} }
  };
}
