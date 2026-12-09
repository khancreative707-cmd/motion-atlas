import { reduced, loopWhileVisible, clamp } from "../../js/core.js";

const CITIES = [[37.77, -122.42], [40.71, -74.0], [51.5, -0.12], [48.85, 2.35], [35.68, 139.69], [1.35, 103.82], [-33.86, 151.2], [19.07, 72.87], [-23.55, -46.63], [25.2, 55.27], [52.52, 13.4], [12.97, 77.59]];
const ROUTES = [[0, 1], [1, 2], [2, 9], [9, 7], [7, 5], [5, 4], [4, 0], [3, 8], [10, 11], [5, 6], [0, 6], [2, 1]];

function cssColor(str, fb) {
  try {
    const c = document.createElement("canvas"); c.width = c.height = 1; const x = c.getContext("2d"); if (!x) return fb;
    x.fillStyle = "#000"; x.fillStyle = str; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  } catch { return fb; }
}
// tiny 3D value noise for a land-ish mask
function hash3(x, y, z) { let h = x * 374761393 + y * 668265263 + z * 2147483647; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const s = (t) => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf), L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const fbm = (x, y, z) => noise3(x, y, z) * 0.6 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise3(x * 4.3, y * 4.3, z * 4.3) * 0.1;
const ll = ([lat, lon]) => { const a = (lat * Math.PI) / 180, b = (lon * Math.PI) / 180; return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)]; };

export default function mount(root) {
  const host = root.querySelector(".ma-dot-globe");
  const canvas = root.querySelector(".mdg-canvas");
  if (!host || !canvas) return () => {};
  let ctx = null;
  try { ctx = canvas.getContext("2d"); } catch { ctx = null; }
  if (!ctx) { host.classList.add("is-fallback"); return () => {}; }

  const small = host.getBoundingClientRect().width < 600;
  const N = small ? 1300 : 2400;
  const pts = []; // [x,y,z,land]
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = golden * i;
    const x = Math.cos(th) * r, z = Math.sin(th) * r;
    const n = fbm(x * 1.6 + 7, y * 1.6 + 3, z * 1.6 + 11);
    pts.push([x, y, z, n > 0.5 && Math.abs(y) < 0.93 ? 1 : 0]);
  }
  const cities = CITIES.map(ll);

  let colors;
  const readColors = () => {
    const cs = getComputedStyle(host);
    colors = { fg: cssColor(cs.getPropertyValue("--ma-fg").trim(), [240, 240, 250]), brand: cssColor(cs.getPropertyValue("--ma-brand").trim(), [208, 255, 65]), accent: cssColor(cs.getPropertyValue("--ma-fg").trim(), [242, 241, 234]) }; // ink/paper + one lime signal
  };
  readColors();
  const mo = new MutationObserver(() => { readColors(); if (still) draw(0); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  let W = 0, H = 0, dpr = 1, cx = 0, cy = 0, R = 0;
  const resize = () => {
    const r = canvas.getBoundingClientRect(); dpr = Math.min(1.5, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr)); canvas.width = W; canvas.height = H;
    if (r.width < 640) { R = Math.min(W * 0.42, H * 0.3); cx = W / 2; cy = H - R - 26 * dpr; }
    else { R = Math.min(H * 0.4, W * 0.27); cx = Math.min(W - R - 40 * dpr, W * 0.68); cy = H / 2; }
  };
  resize();
  const ro = new ResizeObserver(() => { resize(); draw(lastT); }); ro.observe(canvas);

  let yaw = -0.6, pitch = -0.32, vyaw = 0, vpitch = 0, drag = null, lastT = 0;
  const still = reduced();
  const rot = (p) => {
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = p[0] * cyw + p[2] * syw, z1 = -p[0] * syw + p[2] * cyw;
    const y2 = p[1] * cp - z1 * sp, z2 = p[1] * sp + z1 * cp;
    return [x1, y2, z2];
  };
  const proj = (q) => [cx + q[0] * R, cy - q[1] * R];

  function draw(t) {
    lastT = t;
    ctx.clearRect(0, 0, W, H);
    // atmosphere
    const halo = ctx.createRadialGradient(cx, cy, R * 0.85, cx, cy, R * 1.45);
    halo.addColorStop(0, rgba(colors.fg, 0.06)); halo.addColorStop(0.4, rgba(colors.fg, 0.02)); halo.addColorStop(1, rgba(colors.fg, 0));
    ctx.fillStyle = halo; ctx.fillRect(cx - R * 1.5, cy - R * 1.5, R * 3, R * 3);
    // rim
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
    g.addColorStop(0, rgba(colors.fg, 0.05)); g.addColorStop(1, rgba(colors.fg, 0.01));
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = rgba(colors.fg, 0.08); ctx.lineWidth = 1 * dpr; ctx.stroke();
    // dots, bucketed by brightness to keep fills cheap
    const buckets = [[], [], [], [], []];
    for (const p of pts) {
      const q = rot(p);
      if (q[2] < -0.05) { if (p[3]) buckets[0].push(q); continue; }
      const lvl = p[3] ? 2 + Math.min(2, Math.floor((q[2] + 0.05) * 3)) : 1;
      buckets[lvl].push(q);
    }
    const sizes = [1, 1.1, 1.5, 1.8, 2.1], alphas = [0.06, 0.16, 0.42, 0.68, 0.95];
    buckets.forEach((b, i) => {
      if (!b.length) return; ctx.beginPath(); const s = sizes[i] * dpr;
      for (const q of b) { const [x, y] = proj(q); ctx.rect(x - s / 2, y - s / 2, s, s); }
      ctx.fillStyle = rgba(i >= 2 ? colors.fg : colors.fg, alphas[i]); ctx.fill();
    });
    // arcs: great-circle slerp lifted off the surface, drawn progressively
    ROUTES.forEach(([a, b], k) => {
      const A = cities[a], B = cities[b];
      const dot = clamp(A[0] * B[0] + A[1] * B[1] + A[2] * B[2], -1, 1), om = Math.acos(dot), so = Math.sin(om) || 1;
      const period = 4.2, ph = ((t / period + k * 0.37) % 1 + 1) % 1;
      const head = still ? 1 : clamp(ph * 1.6, 0, 1), tail = still ? 0 : clamp(ph * 1.6 - 0.6, 0, 1);
      if (head <= tail) return;
      const steps = 28; let prev = null; ctx.lineWidth = 1.4 * dpr; ctx.lineCap = "round";
      for (let i = 0; i <= steps; i++) {
        const u = tail + (head - tail) * (i / steps);
        const s1 = Math.sin((1 - u) * om) / so, s2 = Math.sin(u * om) / so, lift = 1 + Math.sin(Math.PI * u) * om * 0.18;
        const q = rot([(A[0] * s1 + B[0] * s2) * lift, (A[1] * s1 + B[1] * s2) * lift, (A[2] * s1 + B[2] * s2) * lift]);
        const vis = q[2] > -0.15 || Math.hypot(q[0], q[1]) > 1.0;
        const pt = proj(q);
        if (prev && vis) {
          const fade = Math.sin(Math.PI * (i / steps)) * 0.9 + 0.1;
          ctx.strokeStyle = rgba(k % 3 ? colors.accent : colors.brand, (k % 3 ? 0.6 : 0.95) * (still ? 0.85 : 1) * fade);
          ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(pt[0], pt[1]); ctx.stroke();
        }
        prev = vis ? pt : null;
      }
    });
    // city markers with a soft pulse
    cities.forEach((c, i) => {
      const q = rot(c); if (q[2] < 0) return; const [x, y] = proj(q);
      const pulse = still ? 0.5 : (t * 0.6 + i * 0.13) % 1;
      ctx.beginPath(); ctx.arc(x, y, (3 + pulse * 9) * dpr, 0, Math.PI * 2); ctx.strokeStyle = rgba(colors.accent, (1 - pulse) * 0.5 * q[2]); ctx.lineWidth = 1 * dpr; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 2.4 * dpr, 0, Math.PI * 2); ctx.fillStyle = rgba(colors.brand, 0.4 + q[2] * 0.6); ctx.fill();
    });
  }

  // drag with inertia
  const down = (e) => { canvas.setPointerCapture(e.pointerId); canvas.classList.add("is-drag"); drag = { x: e.clientX, y: e.clientY, t: performance.now() }; vyaw = vpitch = 0; };
  const move = (e) => {
    if (!drag) return;
    const now = performance.now(), dt = Math.max(8, now - drag.t), dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    const k = 1 / (R / dpr) ;
    yaw += dx * k; pitch = clamp(pitch + dy * k, -1.1, 1.1);
    vyaw = (dx * k) / dt * 16; vpitch = (dy * k) / dt * 16;
    drag = { x: e.clientX, y: e.clientY, t: now };
    if (still) draw(0);
  };
  const up = () => { drag = null; canvas.classList.remove("is-drag"); };
  canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);

  let stop = () => {};
  if (still) draw(0);
  else {
    let prev = 0;
    stop = loopWhileVisible(host, (t) => {
      const dt = Math.min(0.05, prev ? t - prev : 0.016); prev = t;
      if (!drag) {
        yaw += vyaw; pitch = clamp(pitch + vpitch, -1.1, 1.1);
        vyaw *= 0.95; vpitch *= 0.9;
        yaw += dt * 0.12; // idle spin
        pitch += (-0.32 - pitch) * 0.01;
      }
      draw(t);
    });
  }
  return () => {
    stop(); ro.disconnect(); mo.disconnect();
    canvas.removeEventListener("pointerdown", down); canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up); canvas.removeEventListener("pointercancel", up);
  };
}
