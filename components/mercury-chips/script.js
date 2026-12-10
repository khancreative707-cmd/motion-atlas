import { clamp, reduced } from "../../js/core.js";

// Mercury Chips — filter chips are beads of mercury. Each bead is a capsule-shaped metaball (compact kernel
// (1 − d²/R²)², R = 1.8r, iso-level at d = r) so beads only fuse once their skins nearly touch: active filters pack
// edge-to-edge in the top tray and coalesce into one long drop, inactive ones sit apart. Toggling a chip springs it
// across: a neck forms and pinches off as it leaves, and on arrival the impact excites the bead's surface-tension
// mode (an underdamped squash spring) so the pool wobbles. Shading is a chrome environment lookup from the field
// normal: sky above, a dark horizon band, floor below and a hard specular.

const T = (1 - 1 / 3.24) ** 2;   // iso-level: field of a lone bead at its own radius

export default function mount(root) {
  const host = root.querySelector(".ma-mercury-chips");
  if (!host) return () => {};
  const pool = host.querySelector("[data-mc-pool]"), cv = host.querySelector("[data-mc-canvas]"), zoneB = host.querySelector("[data-mc-zone-b]");
  const countEl = host.querySelector("[data-mc-count]"), readout = host.querySelector("[data-mc-readout]"), live = host.querySelector("[data-mc-live]"), clearBtn = host.querySelector("[data-mc-clear]");
  const btns = [...host.querySelectorAll(".mc-chip")];
  const g = cv.getContext("2d");
  const fieldCv = document.createElement("canvas"), fg = fieldCv.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  const R = 18;
  const beads = btns.map((b, i) => ({ b, i, on: b.getAttribute("aria-pressed") === "true", x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, hl: 20, s: 0, sv: 0, order: i, wasMoving: false }));
  let W = 600, H = 300, dpr = 1, cell = 3, GX = 1, GY = 1, F = new Float32Array(1), img = null, raf = 0, last = 0, visible = true, seq = 100, first = true;
  const COUNTS = { Motion: 140, Type: 96, Photography: 410, "3D": 122, Print: 88, Brand: 173, Sound: 41, Web: 260 };

  const layout = () => {
    const r = pool.getBoundingClientRect(); W = r.width;
    const pad = 16, gapA = -10, gapB = 12, rowH = 2 * R + 14;
    beads.forEach((d) => { d.hl = Math.max(0, d.b.offsetWidth / 2 - R); });
    // active tray: packed, so they fuse
    let x = pad, y = 52, rowsA = 1;
    const act = beads.filter((d) => d.on).sort((a, b) => a.order - b.order);
    for (const d of act) { const w = 2 * (d.hl + R); if (x + w > W - pad && x > pad) { x = pad; y += rowH - 6; rowsA++; } d.tx = x + w / 2; d.ty = y; x += w + gapA; }
    const zoneY = 52 + (rowsA - 1) * (rowH - 6) + R + 34;
    zoneB.style.top = zoneY + "px";
    x = pad; y = zoneY + 40; let lastY = y;
    for (const d of beads.filter((q) => !q.on)) { const w = 2 * (d.hl + R); if (x + w > W - pad && x > pad) { x = pad; y += rowH; } d.tx = x + w / 2; d.ty = y; x += w + gapB; lastY = y; }
    const newH = Math.max(200, lastY + R + 26);
    if (Math.abs(newH - H) > 1 || first) { H = newH; pool.style.height = H + "px"; }
    pool.classList.toggle("is-empty", !act.length);
    if (first || RM) beads.forEach((d) => { d.x = d.tx; d.y = d.ty; d.vx = d.vy = 0; });
    first = false;
  };
  const resize = () => {
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    layout();
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cell = W < 500 ? 2.5 : 2; GX = Math.ceil(W / cell); GY = Math.ceil(H / cell);
    fieldCv.width = GX; fieldCv.height = GY; img = fg.createImageData(GX, GY); F = new Float32Array(GX * GY);
    render(); place();
  };

  /* ---------- physics ---------- */
  const physics = (dt) => {
    let moving = 0;
    for (const d of beads) {
      const ax = (d.tx - d.x) * 140 - d.vx * 15, ay = (d.ty - d.y) * 140 - d.vy * 15;
      d.vx += ax * dt; d.vy += ay * dt; d.x += d.vx * dt; d.y += d.vy * dt;
      const sp = Math.hypot(d.vx, d.vy);
      // speed stretches the bead along its travel; arrival (sudden deceleration) excites the squash mode
      if (d.wasMoving && sp < 40 && Math.hypot(d.tx - d.x, d.ty - d.y) < 6) { d.sv -= 2.6; d.wasMoving = false; }
      if (sp > 120) d.wasMoving = true;
      d.sv += (-420 * d.s - 7 * d.sv) * dt; d.s += d.sv * dt; d.s = clamp(d.s, -0.3, 0.3);
      if (sp > 2 || Math.abs(d.sv) > 0.02 || Math.abs(d.s) > 0.004) moving++;
    }
    return moving;
  };

  /* ---------- field + shading ---------- */
  const render = () => {
    F.fill(0);
    for (const d of beads) {
      const sx = 1 + d.s, sy = 1 - d.s * 0.9;                 // squash: wider and flatter (or taller) with conserved-ish area
      const hl = d.hl * sx, rr = R, Rk = 1.8 * rr, R2 = Rk * Rk;
      const x0 = Math.max(0, ((d.x - hl - Rk * sx) / cell) | 0), x1 = Math.min(GX - 1, Math.ceil((d.x + hl + Rk * sx) / cell));
      const y0 = Math.max(0, ((d.y - Rk) / cell) | 0), y1 = Math.min(GY - 1, Math.ceil((d.y + Rk) / cell));
      for (let gy = y0; gy <= y1; gy++) {
        const py = (gy * cell - d.y) / sy;
        for (let gx = x0; gx <= x1; gx++) {
          let px = gx * cell - d.x; px = px > hl ? px - hl : px < -hl ? px + hl : 0; px /= sx;
          const q = (px * px + py * py) / R2;
          if (q < 1) F[gy * GX + gx] += (1 - q) * (1 - q);
        }
      }
    }
    const p = img.data;
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) {
      const i = y * GX + x, k = i * 4, f = F[i];
      if (f < T - 0.03) { p[k + 3] = 0; continue; }
      // pseudo-height above the iso-level, its gradient gives the normal
      const h = (v) => Math.sqrt(Math.max(0, v - T));
      const hx = h(F[Math.min(i + 1, F.length - 1)]) - h(F[Math.max(i - 1, 0)]);
      const hy = h(y < GY - 1 ? F[i + GX] : f) - h(y > 0 ? F[i - GX] : f);
      const s = 3.4; let nx = -hx * s, ny = -hy * s, nz = 1; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      // chrome environment: reflected ray's vertical component picks sky / horizon / floor
      const ry = ny * 2 * nz, rx = nx * 2 * nz, wy = Math.abs(ry) / (Math.abs(rx) + Math.abs(ry) + 1e-4);
      // sky above, floor below, a dark horizon band only where the surface tilts up/down (not at the round ends)
      let v = ry < 0 ? 0.9 + ry * 0.1 : 0.62 - Math.min(0.25, ry * 0.4);
      v -= 0.42 * Math.exp(-((ry + 0.12) ** 2) / 0.02) * wy;
      v -= Math.abs(rx) * 0.12;
      if (nz > 0.93) v = Math.max(v, 0.74 + (nz - 0.93) * 2.5 - ny * 0.6);   // flat top reflects the ceiling
      const spec = Math.pow(Math.max(0, -0.38 * nx - 0.5 * ny + 0.78 * nz), 60) * 0.9;
      v = clamp(v + spec, 0, 1.05);
      p[k] = 232 * v + 8; p[k + 1] = 233 * v + 8; p[k + 2] = 228 * v + 10;
      p[k + 3] = clamp((f - (T - 0.03)) / 0.06, 0, 1) * 255;
    }
    fg.putImageData(img, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    // soft contact shadow under all mercury, then the metal
    g.globalAlpha = 0.35; g.filter = "blur(6px)"; g.drawImage(fieldCv, 0, 0, GX, GY, 2 * dpr, 7 * dpr, GX * cell * dpr, GY * cell * dpr); g.filter = "none"; g.globalAlpha = 1;
    g.globalCompositeOperation = "source-in"; g.fillStyle = "rgba(10,10,8,.9)"; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = "source-over";
    g.imageSmoothingEnabled = true; g.drawImage(fieldCv, 0, 0, GX, GY, 0, 0, GX * cell * dpr, GY * cell * dpr);
  };
  const place = () => { for (const d of beads) d.b.style.transform = `translate(${(d.x - d.b.offsetWidth / 2).toFixed(1)}px, ${(d.y - 18).toFixed(1)}px)`; };

  /* ---------- ui ---------- */
  const total = () => { const a = beads.filter((d) => d.on); return a.length ? a.reduce((s, d) => s + (COUNTS[d.b.textContent.trim()] || 50), 0) : 1204; };
  const ui = (moving) => { const n = beads.filter((d) => d.on).length; countEl.textContent = total().toLocaleString("en"); readout.textContent = `${n} merged · ${moving} moving`; };

  const tick = (now) => {
    raf = 0; if (!visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    let m = 0; const n = Math.max(1, Math.ceil(dt / (1 / 120))); for (let i = 0; i < n; i++) m = physics(dt / n);
    render(); place(); ui(m);
    if (m) raf = requestAnimationFrame(tick); else last = 0;
  };
  const kick = () => { if (RM) { render(); place(); ui(0); return; } if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  const toggle = (d) => {
    d.on = !d.on; d.order = seq++; d.b.setAttribute("aria-pressed", String(d.on));
    // leaving the pool: a little sideways kick so the neck stretches before it snaps
    d.vy += d.on ? -260 : 200; d.vx += (Math.random() - 0.5) * 120;
    layout();
    const name = d.b.textContent.trim(), n = beads.filter((q) => q.on).length;
    live.textContent = `${name} ${d.on ? "added" : "removed"}. ${n} filter${n === 1 ? "" : "s"}, ${total().toLocaleString("en")} results.`;
    kick();
  };
  beads.forEach((d) => {
    on(d.b, "click", () => toggle(d));
    on(d.b, "keydown", (e) => {
      const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!k) return;
      e.preventDefault(); const vis = [...beads].sort((a, b) => a.ty - b.ty || a.tx - b.tx); const i = vis.indexOf(d); vis[(i + k + vis.length) % vis.length].b.focus();
    });
  });
  on(clearBtn, "click", () => {
    const act = beads.filter((d) => d.on); if (!act.length) return;
    act.forEach((d, j) => { d.on = false; d.b.setAttribute("aria-pressed", "false"); d.vx += (j - act.length / 2) * 90; d.vy += 240; });
    layout(); live.textContent = "All filters cleared."; kick();
  });

  const ro = new ResizeObserver(() => { const w = pool.getBoundingClientRect().width; if (Math.abs(w - W) > 1 || !img) resize(); }); ro.observe(pool);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(pool);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  let dead = false;
  document.fonts?.ready?.then(() => { if (!dead) { first = true; resize(); } });
  resize(); ui(0);

  return () => { dead = true; offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); stop(); btns.forEach((b) => { b.style.transform = ""; }); pool.style.height = ""; zoneB.style.top = ""; };
}
