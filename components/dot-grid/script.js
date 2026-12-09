import { loopWhileVisible, reduced, finePointer, clamp } from "../../js/core.js";

const BUCKETS = 12;

/** Resolve any CSS colour (incl. oklch / var()) to [r,g,b] by painting it. */
function resolveColor(el, cssVar, probe) {
  const tmp = document.createElement("span");
  tmp.style.color = `var(${cssVar})`; tmp.style.display = "none";
  el.append(tmp);
  const c = getComputedStyle(tmp).color; tmp.remove();
  probe.clearRect(0, 0, 1, 1); probe.fillStyle = "#000"; probe.fillStyle = c; probe.fillRect(0, 0, 1, 1);
  const d = probe.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}

export default function mount(root) {
  const host = root.querySelector(".ma-dot-grid");
  const canvas = host && host.querySelector(".dg-canvas");
  const ctx = canvas && canvas.getContext("2d");
  if (!ctx) return () => {};
  const countEl = host.querySelector("[data-dg-count]");
  const GAP = parseFloat(host.dataset.gap) || 22, R = parseFloat(host.dataset.radius) || 120, REPEL = parseFloat(host.dataset.repel) || 12;
  const calm = reduced(), fine = finePointer();
  const probeC = document.createElement("canvas"); probeC.width = probeC.height = 1;
  const probe = probeC.getContext("2d", { willReadFrequently: true });

  let W = 0, H = 0, dpr = 1, dots = [], palettes = null, inkOnPaper = false, cols = 0, rows = 0, alive = true;
  // optional halftone: a photo sampled once into per-dot weights (dot size), never per frame
  const img = host.dataset.image ? new Image() : null;
  const sample = () => {
    if (!img || !img.complete || !img.naturalWidth || !dots.length) return;
    const c = document.createElement("canvas"); c.width = cols; c.height = rows;
    const g = c.getContext("2d", { willReadFrequently: true });
    // cover-fit the photo over the whole field; weights fade out under the copy on the left
    const ar = img.naturalWidth / img.naturalHeight, fieldAr = W / H;
    const bw = fieldAr > ar ? W : H * ar, bh = fieldAr > ar ? W / ar : H;
    const bx = (W - bw) / 2, by = (H - bh) / 2;
    const sx = cols / W, sy = rows / H;
    g.fillStyle = "#000"; g.fillRect(0, 0, cols, rows);
    g.drawImage(img, bx * sx, by * sy, bw * sx, bh * sy);
    const px = g.getImageData(0, 0, cols, rows).data;
    const lums = new Float32Array(dots.length);
    let lo = 1, hi = 0;
    for (let k = 0; k < dots.length; k++) {
      const o = k * 4, lum = (px[o] * 0.299 + px[o + 1] * 0.587 + px[o + 2] * 0.114) / 255;
      lums[k] = lum; if (lum < lo) lo = lum; if (lum > hi) hi = lum;
    }
    const span = Math.max(0.05, hi - lo);
    for (let k = 0; k < dots.length; k++) {
      const t = clamp((lums[k] - lo) / span, 0, 1), v = t * t * (3 - 2 * t); // stretch + soft contrast
      const fx = W < 640 ? 1 : clamp((dots[k].bx / W - 0.3) / 0.25, 0, 1);
      dots[k].l = v * fx * fx * (3 - 2 * fx) * (inkOnPaper ? 0.9 : 1);
    }
    dirty = true; if (calm) draw(1);
  };
  if (img) { img.decoding = "async"; img.onload = () => { if (alive) sample(); }; img.src = host.dataset.image; }
  const buildPalettes = () => {
    const base = resolveColor(host, "--ma-fg-muted", probe), brand = resolveColor(host, "--ma-brand", probe), accent = resolveColor(host, "--ma-fg", probe);
    const cv = resolveColor(host, "--ma-canvas", probe);
    inkOnPaper = (cv[0] + cv[1] + cv[2]) / 765 > 0.5; // light theme prints dark dots where the photo is dark
    const ramp = (hot) => Array.from({ length: BUCKETS }, (_, i) => {
      const t = i / (BUCKETS - 1);
      const c = base.map((v, k) => Math.round(v + (hot[k] - v) * t));
      return `rgba(${c[0]},${c[1]},${c[2]},${(0.5 + 0.5 * t).toFixed(3)})`;
    });
    const glow = (hot) => `rgba(${hot[0]},${hot[1]},${hot[2]},0.06)`;
    palettes = { brand: ramp(brand), accent: ramp(accent), glowB: glow(brand), glowA: glow(accent) };
  };
  const build = () => {
    const r = host.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.floor(W / GAP); rows = Math.floor(H / GAP);
    const ox = (W - (cols - 1) * GAP) / 2, oy = (H - (rows - 1) * GAP) / 2;
    dots = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) dots.push({ bx: ox + x * GAP, by: oy + y * GAP, dx: 0, dy: 0, i: 0, rip: 0, l: 0 });
    if (countEl) countEl.textContent = `${dots.length.toLocaleString("en-US")} dots`;
    dirty = true;
    sample();
  };

  let px = -1e4, py = -1e4, inside = false, dirty = true, last = 0, nextIdle = 1.2, now = 0;
  const ripples = [];
  const addRipple = (x, y) => { ripples.push({ x, y, t0: now }); if (ripples.length > 5) ripples.shift(); dirty = true; };

  const draw = (dt) => {
    ctx.clearRect(0, 0, W, H);
    const k = 1 - Math.exp(-dt * 12);
    const paths = { brand: Array.from({ length: BUCKETS }, () => new Path2D()), accent: Array.from({ length: BUCKETS }, () => new Path2D()) };
    const glowB = new Path2D(), glowA = new Path2D();
    let moving = false;
    const R2 = R * R;
    for (const d of dots) {
      let tx = 0, ty = 0, near = 0, rip = 0;
      if (inside) {
        const ex = d.bx - px, ey = d.by - py, dd = ex * ex + ey * ey;
        if (dd < R2) {
          const dist = Math.sqrt(dd) || 1, s = 1 - dist / R;
          near = s * s * (3 - 2 * s);
          tx += (ex / dist) * near * REPEL; ty += (ey / dist) * near * REPEL;
        }
      }
      for (const rp of ripples) {
        const age = now - rp.t0, front = age * 340, ex = d.bx - rp.x, ey = d.by - rp.y;
        const dist = Math.hypot(ex, ey) || 1, band = (dist - front) / 26;
        if (band > -3 && band < 3) {
          const a = Math.exp(-band * band) * Math.max(0, 1 - age / 1.9);
          rip += a; tx += (ex / dist) * a * 6; ty += (ey / dist) * a * 6;
        }
      }
      d.dx += (tx - d.dx) * k; d.dy += (ty - d.dy) * k;
      const target = clamp(near + rip, 0, 1);
      d.i += (target - d.i) * k;
      d.rip += (clamp(rip, 0, 1) - d.rip) * k;
      if (Math.abs(tx - d.dx) > 0.05 || Math.abs(target - d.i) > 0.004) moving = true;
      const x = d.bx + d.dx, y = d.by + d.dy, rad = 0.8 + d.l * GAP * 0.21 + d.i * 2.3;
      const b = Math.min(BUCKETS - 1, Math.round(d.i * (BUCKETS - 1)));
      const useAccent = d.rip > d.i * 0.5;
      const p = (useAccent ? paths.accent : paths.brand)[b];
      p.moveTo(x + rad, y); p.arc(x, y, rad, 0, Math.PI * 2);
      if (d.i > 0.28) { const g = useAccent ? glowA : glowB, gr = rad * 2.6; g.moveTo(x + gr, y); g.arc(x, y, gr, 0, Math.PI * 2); }
    }
    ctx.fillStyle = palettes.glowB; ctx.fill(glowB);
    ctx.fillStyle = palettes.glowA; ctx.fill(glowA);
    for (let b = 0; b < BUCKETS; b++) {
      ctx.fillStyle = palettes.brand[b]; ctx.fill(paths.brand[b]);
      ctx.fillStyle = palettes.accent[b]; ctx.fill(paths.accent[b]);
    }
    return moving;
  };

  buildPalettes(); build();
  const ro = new ResizeObserver(() => { build(); if (calm) draw(1); });
  ro.observe(host);
  const mo = new MutationObserver(() => { buildPalettes(); sample(); dirty = true; if (calm) draw(1); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  if (calm) { draw(1); return () => { alive = false; ro.disconnect(); mo.disconnect(); }; }

  const local = (e) => { const r = host.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onMove = (e) => { if (e.pointerType === "touch") return; [px, py] = local(e); inside = true; dirty = true; };
  const onLeave = () => { inside = false; dirty = true; };
  const onDown = (e) => { const [x, y] = local(e); addRipple(x, y); };
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerleave", onLeave);
  host.addEventListener("pointerdown", onDown);

  const stop = loopWhileVisible(host, (t) => {
    const dt = Math.min(0.05, t - last || 0.016); last = t; now = t;
    while (ripples.length && now - ripples[0].t0 > 2.6) ripples.shift();
    if (!fine && now > nextIdle) { addRipple(W * (0.2 + Math.random() * 0.6), H * (0.2 + Math.random() * 0.6)); nextIdle = now + 2.2 + Math.random() * 1.2; }
    if (!dirty && !ripples.length && !inside) return; // settled: skip the frame entirely
    dirty = draw(dt) || ripples.length > 0;
  });

  return () => {
    alive = false; stop(); ro.disconnect(); mo.disconnect();
    host.removeEventListener("pointermove", onMove);
    host.removeEventListener("pointerleave", onLeave);
    host.removeEventListener("pointerdown", onDown);
  };
}
