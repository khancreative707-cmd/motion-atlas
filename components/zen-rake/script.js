import { clamp, reduced } from "../../js/core.js";

// Zen Rake Signature — a signature pad that is a raked-sand garden. The sand is a heightfield: the resting garden is
// raked parallel lines with concentric rings around the stones. Your stroke drags a three-tine rake (always held
// square to its direction of travel): each tine digs a groove and the sand it moves is heaped into ridges either side
// (volume conserved), so tines running close build the classic ribbed track. Then the sand settles: wherever a slope is
// steeper than the angle of repose it avalanches (pairwise transfer of the excess), softening fresh edges until it
// holds. Lighting is computed from the heightfield normals. "Rake smooth" sweeps a rake across and restores the lines.

const TINES = 3, REPOSE = 0.34, STEP_SETTLE = 3;

export default function mount(root) {
  const host = root.querySelector(".ma-zen-rake");
  if (!host) return () => {};
  const tray = host.querySelector("[data-zk-tray]"), cv = host.querySelector("[data-zk-canvas]");
  const clearBtn = host.querySelector("[data-zk-clear]"), signBtn = host.querySelector("[data-zk-sign]");
  const stateEl = host.querySelector("[data-zk-state]"), readout = host.querySelector("[data-zk-readout]"), live = host.querySelector("[data-zk-live]");
  const g = cv.getContext("2d");
  const fld = document.createElement("canvas"), fg = fld.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 600, H = 240, dpr = 1, cs = 2.5, GX = 1, GY = 1, h = new Float32Array(1), grain = new Float32Array(1), img = null;
  let stones = [];
  let strokes = [], cur = null, rake = { x: -99, y: -99, a: 0, show: false, down: false };
  let settleLeft = 0, sweep = -1, signed = false, raf = 0, visible = true, auto = null, lastT = 0;

  const base = (x, y) => {
    // garden pattern: parallel lines, rings around each stone
    let best = 1e9, sd = 0;
    for (const s of stones) { const d = Math.hypot((x - s.x) / s.rx, (y - s.y) / s.ry) * s.ry; const ring = d - s.ry * 1.05; if (ring < best) { best = ring; sd = d; } }
    const period = 4.2;
    if (best < 5 * period) { const fade = clamp(best / (5 * period), 0, 1); const ringV = 0.2 * Math.sin((best / period) * Math.PI * 2); const lineV = 0.2 * Math.sin((y / period) * Math.PI * 2); return best < 0 ? 0 : ringV * (1 - fade * fade) + lineV * fade * fade; }
    return 0.2 * Math.sin((y / period) * Math.PI * 2);
  };
  const inStone = (x, y) => stones.some((s) => ((x - s.x) / (s.rx * 0.98)) ** 2 + ((y - s.y) / (s.ry * 0.98)) ** 2 < 1);

  const resize = () => {
    const r = tray.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cs = W < 500 ? 2.2 : 2.6;
    GX = Math.round(W / cs); GY = Math.round(H / cs);
    fld.width = GX; fld.height = GY; img = fg.createImageData(GX, GY);
    stones = [{ x: GX * 0.8, y: GY * 0.36, rx: Math.min(GX, GY) * 0.13, ry: Math.min(GX, GY) * 0.1 }, { x: GX * 0.9, y: GY * 0.7, rx: Math.min(GX, GY) * 0.055, ry: Math.min(GX, GY) * 0.045 }];
    h = new Float32Array(GX * GY); grain = new Float32Array(GX * GY);
    for (let i = 0; i < grain.length; i++) grain[i] = (Math.random() - 0.5) * 0.06;
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) h[y * GX + x] = base(x, y);
    // replay the signature on the new grid so a resize keeps it
    const keep = strokes; strokes = [];
    for (const s of keep) { begin(s[0][0] * GX, s[0][1] * GY); for (const p of s) move(p[0] * GX, p[1] * GY); end(true); }
    for (let i = 0; i < 30; i++) settle();
    render();
  };

  /* ---------- sand ---------- */
  const splat = (x, y, v) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    if (xi < 0 || yi < 0 || xi >= GX - 1 || yi >= GY - 1) return;
    const i = yi * GX + xi;
    h[i] += v * (1 - fx) * (1 - fy); h[i + 1] += v * fx * (1 - fy); h[i + GX] += v * (1 - fx) * fy; h[i + GX + 1] += v * fx * fy;
  };
  const carveTine = (tx, ty, nx, ny) => {
    const rr = GX < 200 ? 1.15 : 1.5, depth = -0.75;
    let removed = 0;
    for (let y = Math.floor(ty - rr); y <= Math.ceil(ty + rr); y++) for (let x = Math.floor(tx - rr); x <= Math.ceil(tx + rr); x++) {
      if (x < 1 || y < 1 || x >= GX - 1 || y >= GY - 1 || inStone(x, y)) continue;
      const d = Math.hypot(x - tx, y - ty); if (d > rr) continue;
      const i = y * GX + x, tgt = depth * (1 - (d / rr) ** 2);
      if (h[i] > tgt) { removed += (h[i] - tgt) * 0.55; h[i] -= (h[i] - tgt) * 0.55; }
    }
    // displaced sand heaps on both flanks
    splat(tx + nx * (rr + 0.9), ty + ny * (rr + 0.9), removed * 0.5);
    splat(tx - nx * (rr + 0.9), ty - ny * (rr + 0.9), removed * 0.5);
  };
  const settle = () => {
    let moved = 0;
    for (let y = 1; y < GY - 1; y++) for (let x = 1; x < GX - 1; x++) {
      const i = y * GX + x;
      for (const j of [i + 1, i + GX]) {
        const d = h[i] - h[j];
        if (d > REPOSE) { const t = (d - REPOSE) * 0.25; h[i] -= t; h[j] += t; moved += t; }
        else if (d < -REPOSE) { const t = (-d - REPOSE) * 0.25; h[i] += t; h[j] -= t; moved += t; }
      }
    }
    return moved;
  };

  /* ---------- rake ---------- */
  const spacing = () => (GX < 200 ? 2.6 : 3.6);
  const begin = (x, y) => { cur = [[x / GX, y / GY]]; rake.lx = x; rake.ly = y; rake.dir = null; };
  const move = (x, y) => {
    const dx = x - rake.lx, dy = y - rake.ly, d = Math.hypot(dx, dy);
    if (d < 0.5) return;
    const steps = Math.ceil(d / 0.6);
    const a = Math.atan2(dy, dx);
    // rake turns to stay square to its travel, with a little lag like a real wooden head
    if (rake.dir == null) rake.dir = a; else { let da = a - rake.dir; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI; rake.dir += da * 0.35; }
    const nx = -Math.sin(rake.dir), ny = Math.cos(rake.dir);
    for (let s = 1; s <= steps; s++) {
      const px = rake.lx + (dx * s) / steps, py = rake.ly + (dy * s) / steps;
      for (let t = 0; t < TINES; t++) { const o = (t - (TINES - 1) / 2) * spacing(); carveTine(px + nx * o, py + ny * o, nx, ny); }
    }
    rake.lx = x; rake.ly = y;
    cur?.push([x / GX, y / GY]);
    settleLeft = 90;
  };
  const end = (silent) => {
    if (cur && cur.length > 2) { strokes.push(cur); if (!silent) { live.textContent = `${strokes.length} stroke${strokes.length === 1 ? "" : "s"} raked.`; signBtn.disabled = false; } }
    cur = null;
  };

  /* ---------- render ---------- */
  const render = () => {
    const px = img.data;
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) {
      const i = y * GX + x, k = i * 4;
      const hx = h[Math.min(i + 1, h.length - 1)] - h[Math.max(i - 1, 0)], hy = (y < GY - 1 ? h[i + GX] : h[i]) - (y > 0 ? h[i - GX] : h[i]);
      let s = 0.86 + (hx * 0.55 + hy * 0.8) * -0.9 + h[i] * 0.1 + grain[i];
      s = clamp(s, 0.45, 1.12);
      px[k] = 238 * s; px[k + 1] = 229 * s; px[k + 2] = 210 * s; px[k + 3] = 255;
    }
    fg.putImageData(img, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = true; g.drawImage(fld, 0, 0, W, H);
    // stones: soft contact shadow, dark basalt body, a dull top light
    for (const s of stones) {
      const x = s.x * cs, y = s.y * cs, rx = s.rx * cs, ry = s.ry * cs;
      const sh = g.createRadialGradient(x + rx * 0.2, y + ry * 0.35, rx * 0.4, x + rx * 0.2, y + ry * 0.35, rx * 1.35);
      sh.addColorStop(0, "rgba(40,34,24,.42)"); sh.addColorStop(1, "rgba(40,34,24,0)"); g.fillStyle = sh; g.fillRect(x - rx * 2, y - ry * 2, rx * 4, ry * 4);
      const body = g.createRadialGradient(x - rx * 0.35, y - ry * 0.45, rx * 0.05, x, y, rx * 1.1);
      body.addColorStop(0, "#6c6a63"); body.addColorStop(0.55, "#33322e"); body.addColorStop(1, "#1d1c1a");
      g.fillStyle = body; g.beginPath(); g.ellipse(x, y, rx, ry, -0.12, 0, Math.PI * 2); g.fill();
    }
    if (sweep >= 0) { const sx = sweep * cs; g.fillStyle = "rgba(23,23,20,.8)"; g.fillRect(sx - 1.5, 2, 3, H - 4); g.fillStyle = "rgba(23,23,20,.55)"; for (let y = 6; y < H - 4; y += 4.2 * cs) g.fillRect(sx - 1, y, 5, 1.6); }
    if (rake.show && sweep < 0) {
      const x = rake.x * cs, y = rake.y * cs, a = rake.dir ?? 0, nx = -Math.sin(a), ny = Math.cos(a), half = (spacing() * cs * (TINES - 1)) / 2 + 6;
      g.lineCap = "round";
      g.strokeStyle = rake.down ? "rgba(23,23,20,.9)" : "rgba(23,23,20,.55)"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x - nx * half, y - ny * half); g.lineTo(x + nx * half, y + ny * half); g.stroke();
      g.fillStyle = "#d0ff41"; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
    }
  };

  /* ---------- loop ---------- */
  const tick = (now) => {
    raf = 0; if (!visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (lastT || now)) / 1000); lastT = now;
    if (auto) autoStep(dt);
    if (sweep >= 0) {
      const ns = sweep + dt * GX * 1.3;
      for (let x = Math.max(0, Math.floor(sweep)); x < Math.min(GX, Math.floor(ns) + 1); x++) for (let y = 0; y < GY; y++) h[y * GX + x] = base(x, y);
      sweep = ns; if (sweep >= GX) { sweep = -1; live.textContent = "Sand raked smooth."; }
    }
    if (settleLeft > 0) { let m = 0; for (let i = 0; i < STEP_SETTLE; i++) m += settle(); settleLeft--; if (m < 0.002 && !rake.down) settleLeft = 0; }
    readout.textContent = sweep >= 0 ? "sand · raking smooth" : settleLeft > 0 ? "sand · settling" : `sand · still · ${strokes.length} stroke${strokes.length === 1 ? "" : "s"}`;
    render();
    if (settleLeft > 0 || sweep >= 0 || auto || rake.down) raf = requestAnimationFrame(tick); else lastT = 0;
  };
  const kick = () => {
    if (RM) { if (sweep >= 0) { for (let i = 0; i < h.length; i++) h[i] = base(i % GX, Math.floor(i / GX)); sweep = -1; } while (auto) autoStep(0.05); for (let i = 0; i < 40; i++) settle(); settleLeft = 0; readout.textContent = `sand · still · ${strokes.length} stroke${strokes.length === 1 ? "" : "s"}`; render(); return; }
    if (!raf && visible && !document.hidden) { lastT = 0; raf = requestAnimationFrame(tick); }
  };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  /* ---------- sample signature (keyboard / demo) ---------- */
  const SAMPLE = [
    [[0.1, 0.62], [0.12, 0.42], [0.15, 0.28], [0.17, 0.5], [0.19, 0.72], [0.24, 0.45], [0.3, 0.3], [0.27, 0.55], [0.32, 0.72], [0.38, 0.6]],
    [[0.38, 0.6], [0.43, 0.48], [0.47, 0.6], [0.5, 0.5], [0.53, 0.62], [0.58, 0.48], [0.62, 0.66], [0.66, 0.56]],
  ];
  const autoStep = (dt) => {
    const s = SAMPLE[auto.s], pts = s, n = pts.length - 1;
    auto.t = Math.min(n, auto.t + dt * 4.2);
    const i = Math.min(n - 1, Math.floor(auto.t)), f = auto.t - i;
    // Catmull-Rom between control points for a calligraphic curve
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
    const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f * f * f);
    const x = cr(p0[0], p1[0], p2[0], p3[0]) * GX, y = cr(p0[1], p1[1], p2[1], p3[1]) * GY;
    if (!cur) begin(x, y); else move(x, y);
    rake.x = x; rake.y = y; rake.show = true;
    if (auto.t >= n) { end(false); auto.s++; auto.t = 0; if (auto.s >= SAMPLE.length) { auto = null; rake.show = false; } }
  };

  /* ---------- input ---------- */
  const toGrid = (e) => { const r = tray.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * GX, y: ((e.clientY - r.top) / r.height) * GY }; };
  on(tray, "pointerdown", (e) => {
    if (auto || sweep >= 0) return;
    e.preventDefault(); tray.focus({ preventScroll: true }); tray.setPointerCapture?.(e.pointerId);
    const p = toGrid(e); rake.down = true; rake.show = true; rake.x = p.x; rake.y = p.y; begin(p.x, p.y); unsign(); kick();
  });
  on(tray, "pointermove", (e) => {
    const p = toGrid(e); rake.x = p.x; rake.y = p.y; rake.show = e.pointerType === "mouse" || rake.down;
    if (rake.down) move(p.x, p.y);
    if (RM) { render(); return; }
    kick();
  });
  const up = () => { if (!rake.down) return; rake.down = false; end(false); kick(); };
  on(tray, "pointerup", up); on(tray, "pointercancel", up);
  on(tray, "pointerleave", (e) => { if (e.pointerType === "mouse" && !rake.down) { rake.show = false; kick(); render(); } });
  on(tray, "keydown", (e) => {
    const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) {
      e.preventDefault(); unsign();
      if (!cur) { rake.x = rake.x < 0 ? GX * 0.12 : rake.x; rake.y = rake.y < 0 ? GY * 0.6 : rake.y; begin(rake.x, rake.y); }
      rake.x = clamp(rake.x + d[0] * 4, 2, GX - 2); rake.y = clamp(rake.y + d[1] * 4, 2, GY - 2); rake.show = true; move(rake.x, rake.y); kick();
    } else if (e.key === "Enter") { e.preventDefault(); if (cur) end(false); else if (!auto) { unsign(); auto = { s: 0, t: 0 }; live.textContent = "Raking a sample signature."; kick(); } }
  });
  on(tray, "blur", () => { if (cur && !rake.down) end(false); rake.show = false; render(); });

  const unsign = () => { if (signed) { signed = false; host.classList.remove("is-signed"); stateEl.textContent = "unsigned"; signBtn.textContent = "Sign"; } };
  on(clearBtn, "click", () => {
    strokes = []; cur = null; auto = null; unsign(); signBtn.disabled = true;
    sweep = 0; live.textContent = "Raking the sand smooth."; kick();
  });
  on(signBtn, "click", () => {
    if (!strokes.length) return;
    signed = true; host.classList.add("is-signed"); stateEl.textContent = "signed · 10.12.26"; signBtn.textContent = "Signed";
    // the value: the strokes as an SVG path, normalised to the tray (0..1000 × 0..400)
    const d = strokes.map((s) => "M" + s.map((p) => `${Math.round(p[0] * 1000)} ${Math.round(p[1] * 400)}`).join("L")).join("");
    tray.dataset.signature = d;
    tray.dispatchEvent(new CustomEvent("zk:sign", { detail: { path: d, strokes: strokes.length }, bubbles: true }));
    live.textContent = `Signed with ${strokes.length} stroke${strokes.length === 1 ? "" : "s"}.`;
  });

  const ro = new ResizeObserver(() => { const r = tray.getBoundingClientRect(); if (Math.abs(r.width - W) > 1 || Math.abs(r.height - H) > 1) resize(); }); ro.observe(tray);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(tray);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  resize();

  return () => { offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); stop(); host.classList.remove("is-signed"); delete tray.dataset.signature; };
}
