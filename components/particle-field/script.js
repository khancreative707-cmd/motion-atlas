import { reduced, loopWhileVisible, finePointer } from "../../js/core.js";

function cssColor(str, fb) {
  try {
    const c = document.createElement("canvas"); c.width = c.height = 1; const x = c.getContext("2d"); if (!x) return fb;
    x.fillStyle = "#000"; x.fillStyle = str; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  } catch { return fb; }
}

const WORD = "Atlas";

export default function mount(root) {
  const host = root.querySelector(".ma-particle-field");
  const canvas = root.querySelector(".mpf-canvas");
  if (!host || !canvas) return () => {};
  let ctx = null;
  try { ctx = canvas.getContext("2d"); } catch { ctx = null; }
  if (!ctx) { host.classList.add("is-fallback"); return () => {}; }
  const countEl = host.querySelector(".mpf-count");
  const btns = [...host.querySelectorAll(".mpf-seg button")];
  const still = reduced();

  let W = 0, H = 0, dpr = 1, P = null, n = 0, mode = "shape";
  const BUCKETS = 6;
  let palette = [];
  const readColors = () => {
    const cs = getComputedStyle(host);
    const a = cssColor(cs.getPropertyValue("--ma-fg").trim(), [242, 241, 234]), b = cssColor(cs.getPropertyValue("--ma-brand").trim(), [208, 255, 65]);
    // ink/paper particles; the last bucket (a random ~7% of dots) catches the lime signal
    palette = Array.from({ length: BUCKETS }, (_, i) => { const t = i === BUCKETS - 1 ? 1 : 0; return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`; });
  };
  readColors();

  // sample the target shape from an offscreen text render
  const build = () => {
    const r = canvas.getBoundingClientRect(); dpr = Math.min(1.5, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr)); canvas.width = W; canvas.height = H;
    const off = document.createElement("canvas"); off.width = W; off.height = H;
    const o = off.getContext("2d"); if (!o) return;
    const fam = getComputedStyle(host).getPropertyValue("--ma-font-serif").trim() || "Georgia, serif";
    let size = Math.min(H * 0.5, W * 0.3);
    o.font = `italic 500 ${size}px ${fam}`;
    const tw = o.measureText(WORD).width; if (tw > W * 0.84) { size *= (W * 0.84) / tw; o.font = `italic 500 ${size}px ${fam}`; }
    o.textAlign = "center"; o.textBaseline = "middle"; o.fillStyle = "#fff"; o.fillText(WORD, W / 2, H * 0.47);
    const data = o.getImageData(0, 0, W, H).data;
    const target = (r.width < 600 ? 1000 : 2600);
    // estimate the grid step that yields roughly `target` particles
    let filled = 0; for (let i = 3; i < data.length; i += 4 * 16) if (data[i] > 128) filled++;
    const step = Math.max(2, Math.round(Math.sqrt((filled * 16) / target)));
    const homes = [];
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) if (data[(y * W + x) * 4 + 3] > 128) homes.push(x + (Math.random() - 0.5) * step * 0.6, y + (Math.random() - 0.5) * step * 0.6);
    n = homes.length / 2;
    const old = P;
    P = { hx: new Float32Array(n), hy: new Float32Array(n), x: new Float32Array(n), y: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n), c: new Uint8Array(n) };
    for (let i = 0; i < n; i++) {
      P.hx[i] = homes[i * 2]; P.hy[i] = homes[i * 2 + 1];
      P.x[i] = old && i < old.x.length ? old.x[i] : Math.random() * W; P.y[i] = old && i < old.y.length ? old.y[i] : Math.random() * H;
      P.c[i] = Math.random() < 0.07 ? BUCKETS - 1 : Math.min(BUCKETS - 2, Math.floor((P.hx[i] / W) * (BUCKETS - 1)));
    }
    if (still) for (let i = 0; i < n; i++) { P.x[i] = P.hx[i]; P.y[i] = P.hy[i]; }
    countEl.textContent = `${n.toLocaleString()} particles`;
  };
  build();
  // the display serif may still be loading: rebuild once it lands so the particles take its shape
  let dead = false;
  try { document.fonts?.load(`italic 500 40px ${getComputedStyle(host).getPropertyValue("--ma-font-serif").trim() || "serif"}`).then(() => { if (!dead) { build(); if (still) draw(); } }, () => {}); } catch { /* noop */ }
  let rt = 0;
  const ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { build(); if (still) draw(); }, 120); });
  ro.observe(canvas);

  const mouse = { x: -1e4, y: -1e4, active: false };
  const move = (e) => { const r = canvas.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * dpr; mouse.y = (e.clientY - r.top) * dpr; mouse.active = true; };
  const leave = () => { mouse.active = false; mouse.x = mouse.y = -1e4; };
  const burst = (e) => {
    const r = canvas.getBoundingClientRect(), bx = (e.clientX - r.left) * dpr, by = (e.clientY - r.top) * dpr;
    for (let i = 0; i < n; i++) { const dx = P.x[i] - bx, dy = P.y[i] - by, d = Math.hypot(dx, dy) + 1; if (d < 220 * dpr) { const f = (1 - d / (220 * dpr)) * 18 * dpr; P.vx[i] += (dx / d) * f; P.vy[i] += (dy / d) * f; } }
  };
  canvas.addEventListener("pointermove", move, { passive: true });
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("pointerdown", burst);

  const setMode = (m) => { mode = m; btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m))); if (still) { for (let i = 0; i < n; i++) { P.x[i] = m === "shape" ? P.hx[i] : Math.random() * W; P.y[i] = m === "shape" ? P.hy[i] : Math.random() * H; } draw(); } };
  const clicks = btns.map((b) => { const f = () => setMode(b.dataset.mode); b.addEventListener("click", f); return () => b.removeEventListener("click", f); });

  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    const s = 2 * dpr;
    for (let b = 0; b < BUCKETS; b++) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) if (P.c[i] === b) ctx.rect(P.x[i] - s / 2, P.y[i] - s / 2, s, s);
      ctx.fillStyle = palette[b]; ctx.fill();
    }
  };

  const fine = finePointer();
  const step = (t) => {
    // on touch (or idle) a ghost pointer sweeps through the word
    let mx = mouse.x, my = mouse.y, on = mouse.active;
    if (!on && !fine) { mx = W * (0.5 + Math.sin(t * 0.7) * 0.42); my = H * (0.46 + Math.sin(t * 1.3) * 0.12); on = true; }
    const R = 90 * dpr, R2 = R * R;
    for (let i = 0; i < n; i++) {
      let x = P.x[i], y = P.y[i], vx = P.vx[i], vy = P.vy[i];
      if (mode === "shape") {
        vx += (P.hx[i] - x) * 0.012; vy += (P.hy[i] - y) * 0.012;
        vx += Math.sin(t * 1.3 + P.hy[i] * 0.02) * 0.04; vy += Math.cos(t * 1.1 + P.hx[i] * 0.02) * 0.04; // shimmer
      } else {
        const a = Math.sin(x * 0.004 + t * 0.3) * 2.2 + Math.cos(y * 0.005 - t * 0.2) * 2.2; // flow field angle
        vx += Math.cos(a) * 0.09 * dpr; vy += Math.sin(a) * 0.09 * dpr;
      }
      if (on) {
        const dx = x - mx, dy = y - my, d2 = dx * dx + dy * dy;
        if (d2 < R2) { const d = Math.sqrt(d2) + 0.01, f = (1 - d / R) * 2.4 * dpr; vx += (dx / d) * f; vy += (dy / d) * f; }
      }
      vx *= mode === "shape" ? 0.86 : 0.94; vy *= mode === "shape" ? 0.86 : 0.94;
      x += vx; y += vy;
      if (mode === "flow") { if (x < 0) x += W; else if (x > W) x -= W; if (y < 0) y += H; else if (y > H) y -= H; }
      P.x[i] = x; P.y[i] = y; P.vx[i] = vx; P.vy[i] = vy;
    }
    draw();
  };

  let stop = () => {};
  if (still) draw();
  else stop = loopWhileVisible(host, step);

  const mo = new MutationObserver(() => { readColors(); if (still) draw(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });

  return () => {
    dead = true;
    stop(); ro.disconnect(); mo.disconnect(); clearTimeout(rt); clicks.forEach((f) => f());
    canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerleave", leave); canvas.removeEventListener("pointerdown", burst);
  };
}
