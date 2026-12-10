import { clamp, reduced } from "../../js/core.js";

// Oil-slick Hover — a product card whose image is a petrol film on a wet forecourt. The film thickness h(x, y) lives
// on a small grid and is carried by a 2D velocity field (semi-Lagrangian advection, so it is unconditionally
// stable): the pointer drags the surface along with it in a soft Gaussian footprint, the flow diffuses and decays, and
// the thickness bands fold into swirls and stretch into filaments. Colour is thin-film interference of oil (n ≈ 1.47)
// on water: I(λ) = ½ − ½·cos(4π·n·h/λ + π) per R, G, B from a precomputed lookup, over dark wet asphalt with a soft
// sky reflection; the thinnest film is nearly invisible, thicker film goes through the familiar magenta–gold–teal
// orders and washes out to pastel. The loop only runs while the surface is still moving.

const LUT_N = 256, HMAX = 760;

let uid = 0;
export default function mount(root) {
  const host = root.querySelector(".ma-oil-slick-hover");
  if (!host) return () => {};
  const card = host.querySelector("[data-os-card]"), slick = host.querySelector("[data-os-slick]"), cv = host.querySelector("[data-os-canvas]");
  const title = host.querySelector("[data-os-title]"), desc = host.querySelector("[data-os-desc]"), buy = host.querySelector("[data-os-buy]");
  const readout = host.querySelector("[data-os-readout]"), live = host.querySelector("[data-os-live]");
  const n = ++uid; title.id = `os-title-${n}`; desc.id = `os-desc-${n}`; card.setAttribute("aria-labelledby", title.id); card.setAttribute("aria-describedby", desc.id);
  const RM = reduced();
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const g = cv.getContext("2d");
  const fld = document.createElement("canvas"), fg = fld.getContext("2d");
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  // interference lookup: thickness → rgb + strength
  const LUT = new Float32Array(LUT_N * 3);
  for (let i = 0; i < LUT_N; i++) {
    const h = (i / (LUT_N - 1)) * HMAX;
    [650, 540, 445].forEach((lam, c) => { LUT[i * 3 + c] = 0.5 - 0.5 * Math.cos((4 * Math.PI * 1.47 * h) / lam + Math.PI); });
  }

  let W = 400, H = 340, dpr = 1, GX = small ? 64 : 88, GY = 60;
  let h = new Float32Array(1), h2 = new Float32Array(1), vx = new Float32Array(1), vy = new Float32Array(1), vx2 = new Float32Array(1), vy2 = new Float32Array(1), img = null, sky = new Float32Array(1);
  let raf = 0, last = 0, visible = true, energy = 0, ptr = null, t = 0;

  const seed = () => {
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) {
      const u = x / GX, v = y / GY, i = y * GX + x;
      // a puddle: thick in the middle, feathering to nothing at the rim, with a few concentric bands
      const dx = (u - 0.52) * 1.25, dy = (v - 0.55) * 1.0, r = Math.hypot(dx, dy);
      const bands = Math.sin(r * 9 + Math.sin(u * 5) * 1.2 + Math.cos(v * 4) * 0.9) * 0.14;
      h[i] = clamp((1 - r * 1.45) + bands, 0, 1) * 0.9;
      sky[i] = 0.5 + 0.5 * (1 - v) * (0.7 + 0.3 * Math.sin(u * 3 + 1));
    }
  };
  const resize = () => {
    const r = slick.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const ny = Math.max(30, Math.round((GX * H) / W));
    if (ny !== GY || h.length !== GX * GY) {
      GY = ny; const N = GX * GY;
      h = new Float32Array(N); h2 = new Float32Array(N); vx = new Float32Array(N); vy = new Float32Array(N); vx2 = new Float32Array(N); vy2 = new Float32Array(N); sky = new Float32Array(N);
      fld.width = GX; fld.height = GY; img = fg.createImageData(GX, GY); seed();
    }
    render();
  };

  /* ---------- flow ---------- */
  const sample = (a, x, y) => {
    x = clamp(x, 0, GX - 1.001); y = clamp(y, 0, GY - 1.001);
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * GX + x0;
    return (a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fy) + (a[i + GX] * (1 - fx) + a[i + GX + 1] * fx) * fy;
  };
  const stir = (gx, gy, dvx, dvy, rad) => {
    const r2 = rad * rad;
    for (let y = Math.max(0, (gy - rad * 2) | 0); y < Math.min(GY, gy + rad * 2); y++) for (let x = Math.max(0, (gx - rad * 2) | 0); x < Math.min(GX, gx + rad * 2); x++) {
      const d2 = (x - gx) ** 2 + (y - gy) ** 2, w = Math.exp(-d2 / r2), i = y * GX + x;
      vx[i] += (dvx - vx[i]) * w * 0.6; vy[i] += (dvy - vy[i]) * w * 0.6;
    }
  };
  const step = (dt) => {
    t += dt;
    let e = 0;
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) {
      const i = y * GX + x, px = x - vx[i] * dt, py = y - vy[i] * dt;
      h2[i] = sample(h, px, py) * 0.96 + (h[x > 0 ? i - 1 : i] + h[x < GX - 1 ? i + 1 : i] + h[y > 0 ? i - GX : i] + h[y < GY - 1 ? i + GX : i]) * 0.01;   // a touch of spreading
      // velocity: advect itself, diffuse a little, decay (viscous film on water)
      const ax = sample(vx, px, py), ay = sample(vy, px, py);
      const l = x > 0 ? i - 1 : i, r = x < GX - 1 ? i + 1 : i, u = y > 0 ? i - GX : i, d = y < GY - 1 ? i + GX : i;
      vx2[i] = (ax * 0.8 + (vx[l] + vx[r] + vx[u] + vx[d]) * 0.05) * Math.exp(-dt * 1.3);
      vy2[i] = (ay * 0.8 + (vy[l] + vy[r] + vy[u] + vy[d]) * 0.05) * Math.exp(-dt * 1.3);
      e += Math.abs(vx2[i]) + Math.abs(vy2[i]);
    }
    let s = h; h = h2; h2 = s; s = vx; vx = vx2; vx2 = s; s = vy; vy = vy2; vy2 = s;
    energy = e / (GX * GY);
  };

  /* ---------- render ---------- */
  const render = () => {
    const p = img.data;
    for (let i = 0; i < GX * GY; i++) {
      const th = h[i], k = Math.min(LUT_N - 1, ((th * HMAX) / HMAX) * (LUT_N - 1) * 0.98) | 0;
      const vis = clamp(th * 3.2, 0, 1) * (0.55 + 0.45 * sky[i]);   // very thin film barely shows
      const base = 14 + sky[i] * 26;                                  // wet asphalt + a cool sky sheen
      const wash = clamp((th - 0.6) * 1.4, 0, 0.5);                   // higher orders desaturate
      const lum = (LUT[k * 3] + LUT[k * 3 + 1] + LUT[k * 3 + 2]) / 3;
      for (let c = 0; c < 3; c++) {
        let col = LUT[k * 3 + c] * 0.62 + lum * 0.38;                 // a real sheen on asphalt is muted, not neon
        col = col * (1 - wash) + 0.55 * wash;
        p[i * 4 + c] = base + (c === 2 ? 6 : 0) + col * 150 * vis;
      }
      p[i * 4 + 3] = 255;
    }
    fg.putImageData(img, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true; g.filter = `blur(${(cv.width / GX * 0.45).toFixed(1)}px)`;
    g.drawImage(fld, -4, -4, cv.width + 8, cv.height + 8); g.filter = "none";   // soften the grid; the film has no hard pixels
    // specular streak of a street lamp on the wet surface
    const lg = g.createLinearGradient(cv.width * 0.78, 0, cv.width * 0.9, cv.height);
    lg.addColorStop(0, "rgba(255,248,230,0)"); lg.addColorStop(0.45, "rgba(255,248,230,.07)"); lg.addColorStop(1, "rgba(255,248,230,0)");
    g.fillStyle = lg; g.fillRect(0, 0, cv.width, cv.height);
    readout.textContent = energy > 0.2 ? `film · swirling · ${energy.toFixed(1)} px/s` : "film · calm";
  };

  /* ---------- loop ---------- */
  const tick = (now) => {
    raf = 0; if (!visible || document.hidden) return;
    const dt = Math.min(0.04, (now - (last || now)) / 1000); last = now;
    step(dt); render();
    if (energy > 0.05 || ptr?.down) raf = requestAnimationFrame(tick); else { energy = 0; render(); last = 0; }
  };
  const kick = () => { if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // reduced motion: no flow; the pointer instead gently thins the film where it rests (a still, readable response)
  const rmTouch = (gx, gy) => { for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const w = Math.exp(-((x - gx) ** 2 + (y - gy) ** 2) / 30); h[y * GX + x] *= 1 - 0.05 * w; } render(); };

  /* ---------- input ---------- */
  const toG = (e) => { const r = slick.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * GX, y: ((e.clientY - r.top) / r.height) * GY, t: performance.now() }; };
  const move = (e) => {
    const p = toG(e);
    if (RM) { if (e.pointerType === "mouse" || ptr?.down) rmTouch(p.x, p.y); return; }
    if (ptr && (e.pointerType === "mouse" || ptr.down)) {
      const dt = Math.max(0.008, (p.t - ptr.t) / 1000);
      const ux = clamp((p.x - ptr.x) / dt, -160, 160), uy = clamp((p.y - ptr.y) / dt, -160, 160);
      const steps = Math.max(1, Math.ceil(Math.hypot(p.x - ptr.x, p.y - ptr.y) / 2));
      for (let s = 1; s <= steps; s++) stir(ptr.x + ((p.x - ptr.x) * s) / steps, ptr.y + ((p.y - ptr.y) * s) / steps, ux, uy, GX * 0.06);
      kick();
    }
    ptr = { ...p, down: ptr?.down || false };
  };
  on(slick, "pointermove", move);
  on(slick, "pointerdown", (e) => { try { slick.setPointerCapture(e.pointerId); } catch (_) {} ptr = { ...toG(e), down: true }; if (RM) rmTouch(ptr.x, ptr.y); });
  const up = () => { if (ptr) ptr.down = false; };
  on(slick, "pointerup", up); on(slick, "pointercancel", up);
  on(slick, "pointerleave", (e) => { if (e.pointerType === "mouse") ptr = null; });
  on(card, "keydown", (e) => {
    if (e.target !== card) return;
    const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return; e.preventDefault();
    if (RM) { rmTouch(GX / 2 + d[0] * GX * 0.15, GY / 2 + d[1] * GY * 0.15); return; }
    // a swirl: push one way along a line through the middle, the other way just beside it
    for (let k = -3; k <= 3; k++) { const ox = d[1] * k * 2, oy = d[0] * k * 2; stir(GX / 2 + ox, GY / 2 + oy, d[0] * 90 * Math.sign(k + 0.5), d[1] * 90 * Math.sign(k + 0.5), GX * 0.07); }
    live.textContent = "Stirred the film."; kick();
  });
  on(buy, "click", () => {
    const v = buy.getAttribute("aria-pressed") !== "true"; buy.setAttribute("aria-pressed", String(v)); buy.textContent = v ? "Reserved" : "Reserve";
    live.textContent = v ? "Reserved: Rain on the forecourt, print 7 of 40." : "Reservation released.";
    if (!RM && v) { for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; stir(GX / 2 + Math.cos(a) * GX * 0.18, GY / 2 + Math.sin(a) * GY * 0.18, -Math.sin(a) * 70, Math.cos(a) * 70, GX * 0.07); } kick(); }
  });

  const ro = new ResizeObserver(resize); ro.observe(slick);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(slick);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  resize();
  if (!RM) { for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; stir(GX * 0.52 + Math.cos(a) * GX * 0.2, GY * 0.55 + Math.sin(a) * GY * 0.22, -Math.sin(a) * 50, Math.cos(a) * 50, GX * 0.08); } for (let i = 0; i < 40; i++) step(1 / 60); render(); kick(); }

  return () => { offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); stop(); };
}
