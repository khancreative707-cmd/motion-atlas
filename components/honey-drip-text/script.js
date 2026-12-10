import { clamp, reduced } from "../../js/core.js";

// Honey Drip Text — the italic word is coated in honey and each letter feeds a drip. A drip is a viscous thread with a
// drop at its tip: it stretches under the drop's weight at the Trouton rate (dL/dt = m·g·L² / (3η·V), volume V
// conserved, so the neck thins as it lengthens), viscosity η falls with temperature (η = η₀·e^(−2.4T)), honey keeps
// feeding the drop, and once the neck radius √(V/πL) falls below the break radius the thread snaps: the drop falls
// free and the stub recoils on a damped spring. Hover warms letters, tap adds a dollop, you can pull a drip by hand.

const G = 1000, RMIN = 0.8, ETA0 = 26, STEP = 1 / 120;   // RMIN in px at a 100px headline; everything scales with k = fontSize/100

export default function mount(root) {
  const host = root.querySelector(".ma-honey-drip-text");
  if (!host) return () => {};
  const card = host.querySelector("[data-hd-card]"), cv = host.querySelector("[data-hd-canvas]"), honey = host.querySelector("[data-hd-honey]");
  const warmBtn = host.querySelector("[data-hd-warm]"), readout = host.querySelector("[data-hd-readout]"), countEl = host.querySelector("[data-hd-count]"), live = host.querySelector("[data-hd-live]");
  const g = cv.getContext("2d");
  const RM = reduced();
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  // split the honey word into letters, each with a zero-size baseline marker
  const text = honey.textContent; honey.textContent = "";
  const chars = [];
  for (const ch of text) {
    if (ch === " ") { honey.append(" "); continue; }
    const s = document.createElement("span"); s.className = "hd-ch"; s.textContent = ch; s.setAttribute("aria-hidden", "true");
    const bl = document.createElement("i"); bl.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"; s.append(bl);
    honey.append(s); chars.push({ el: s, bl, ch });
  }
  const sr = document.createElement("span"); sr.textContent = text; sr.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"; honey.append(sr);

  let W = 600, H = 400, dpr = 1, fs = 80, k = 0.8;
  const drips = [], falls = [];
  let warmAll = false, sel = 0, fallen = 0, grab = null, raf = 0, last = 0, visible = true, t = 0;
  const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  const fresh = (d, i, preroll) => {
    d.m = 0.25 + rnd(i + 3) * 0.3; d.V = (260 + rnd(i + 7) * 120) * k * k; d.L = 5 * k; d.v = 0; d.Lv = 0; d.phase = "hang";
    if (preroll) { d.m += rnd(i + 11) * 1.4; d.L += rnd(i + 13) * 30 * k; }
  };
  const layout = () => {
    const cr = card.getBoundingClientRect(); W = cr.width; H = cr.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    fs = parseFloat(getComputedStyle(honey).fontSize) || 80; k = fs / 100;
    const use = small ? chars.filter((_, i) => i % 3 !== 1) : chars;
    chars.forEach((c, i) => {
      const r = c.el.getBoundingClientRect(), b = c.bl.getBoundingClientRect();
      let d = drips.find((q) => q.c === c);
      if (!use.includes(c)) { if (d) drips.splice(drips.indexOf(d), 1); return; }
      if (!d) { d = { c, i, T: 0, jit: 0.75 + rnd(i) * 0.5 }; fresh(d, i, true); drips.push(d); }
      // italic glyphs lean, so the bottom of the stem sits left of the box centre
      d.x = r.left - cr.left + r.width * (0.38 + rnd(i + 5) * 0.2) - fs * 0.05; d.y = b.top - cr.top - fs * 0.035;
      d.w = clamp(r.width * 0.5, 6, fs * 0.24);
      d.rect = { l: r.left - cr.left, r: r.right - cr.left, t: r.top - cr.top, b: r.bottom - cr.top };
    });
    if (RM) staticPose();
    draw();
  };
  const staticPose = () => { drips.forEach((d, k) => { d.m = 0.6 + rnd(k) * 0.9; d.V = 220; d.L = 8 + rnd(k + 2) * fs * 0.6; }); };

  const eta = (d) => ETA0 * d.jit * Math.exp(-2.4 * d.T);
  const neck = (d) => Math.sqrt(d.V / (Math.PI * Math.max(1, d.L)));
  const drop = (d) => 6.2 * k * Math.cbrt(d.m + 0.2);
  const snap = (d) => {
    const rd = drop(d);
    falls.push({ x: d.x, y: d.y + d.L, vy: Math.max(d.v, 60), r: rd, life: 1 });
    d.phase = "recoil"; d.Lv = 0; d.m = 0.15; d.V = (200 + rnd(fallen) * 120) * k * k;
    fallen++; countEl.textContent = `${fallen} drop${fallen === 1 ? "" : "s"}`;
    if (fallen % 5 === 0) live.textContent = `${fallen} drops fallen.`;
  };

  const physics = (dt) => {
    t += dt;
    for (const d of drips) {
      const hot = warmAll ? 1 : 0;
      d.T += (Math.max(hot * 0.85, d.T > 0 ? 0 : 0) - d.T) * (1 - Math.exp(-dt * (hot ? 1.2 : 0.25)));
      if (d.heat) { d.T = Math.min(1, d.T + dt * 1.6); d.heat -= dt; if (d.heat < 0) d.heat = 0; }
      const feed = 0.16 * (0.5 + 1.4 * d.T);
      if (d.phase === "recoil") {
        d.Lv += (-260 * (d.L - 5 * k) - 9 * d.Lv) * dt; d.L += d.Lv * dt;
        d.m += feed * dt; d.V += feed * 60 * k * k * dt;
        if (Math.abs(d.Lv) < 4 && Math.abs(d.L - 5 * k) < 0.6) { d.phase = "hang"; d.v = 0; }
        continue;
      }
      d.m += feed * dt; d.V += feed * 60 * k * k * dt;
      if (grab && grab.d === d) {
        const tgt = Math.max(4, grab.y - d.y); d.v = (tgt - d.L) / dt * 0.25; d.L += (tgt - d.L) * (1 - Math.exp(-dt * 18));
      } else {
        d.v = (d.m * G * d.L * 20 * k) / (3 * eta(d) * d.V);   // Trouton stretching with the thread drained toward the drop (v ∝ L, not L²)
        d.L += d.v * dt;
      }
      if (neck(d) < RMIN * k || d.y + d.L > H - 8) { snap(d); if (grab && grab.d === d) grab = null; }
    }
    for (let i = falls.length - 1; i >= 0; i--) { const f = falls[i]; f.vy += G * dt; f.y += f.vy * dt; if (f.y > H + 30) falls.splice(i, 1); }
  };

  const honeyFill = (x, w) => {
    const gr = g.createLinearGradient(x - w, 0, x + w, 0);
    gr.addColorStop(0, "#7a3c03"); gr.addColorStop(0.32, "#d98a10"); gr.addColorStop(0.52, "#ffcf5a"); gr.addColorStop(0.72, "#e39a17"); gr.addColorStop(1, "#8f4a05");
    return gr;
  };
  const drawDrip = (d) => {
    const r = Math.max(0.4, neck(d)), rd = drop(d), L = d.L, x = d.x, y0 = d.y - 2;
    const half = d.w / 2, N = 18;
    const prof = (s) => r + (half - r) * Math.exp(-s / (5 + half * 0.6));
    g.beginPath();
    g.moveTo(x - half - 3, y0 - 3);
    for (let k = 0; k <= N; k++) { const s = (k / N) * L; g.lineTo(x - prof(s), y0 + s); }
    // tip: a teardrop that hangs below the thread end
    const ty = y0 + L;
    g.bezierCurveTo(x - rd * 1.05, ty + rd * 0.2, x - rd * 1.1, ty + rd * 1.9, x, ty + rd * 2.05);
    g.bezierCurveTo(x + rd * 1.1, ty + rd * 1.9, x + rd * 1.05, ty + rd * 0.2, x + prof(L), ty);
    for (let k = N; k >= 0; k--) { const s = (k / N) * L; g.lineTo(x + prof(s), y0 + s); }
    g.lineTo(x + half + 3, y0 - 3); g.closePath();
    g.fillStyle = honeyFill(x, Math.max(half, rd)); g.fill();
    // specular: a thin highlight down the left of the thread and a catch-light on the drop
    g.strokeStyle = "rgba(255,246,214,.55)"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x - prof(2) * 0.45, y0 + 2); g.lineTo(x - r * 0.4, y0 + L * 0.92); g.stroke();
    g.fillStyle = "rgba(255,250,232,.8)"; g.beginPath(); g.ellipse(x - rd * 0.42, ty + rd * 0.9, rd * 0.22, rd * 0.42, 0.2, 0, Math.PI * 2); g.fill();
  };
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    for (const d of drips) drawDrip(d);
    for (const f of falls) {
      const st = clamp(f.vy / 900, 0, 1.6);
      g.fillStyle = honeyFill(f.x, f.r); g.beginPath(); g.ellipse(f.x, f.y, f.r * (1 - st * 0.18), f.r * (1 + st * 0.6), 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(255,250,232,.7)"; g.beginPath(); g.arc(f.x - f.r * 0.35, f.y - f.r * 0.3, f.r * 0.22, 0, Math.PI * 2); g.fill();
    }
    let e = 0; drips.forEach((d) => { e += eta(d); });
    readout.textContent = `η ${Math.round(drips.length ? (e / drips.length) * 2.7 : 0)} Pa·s · ${fallen} drop${fallen === 1 ? "" : "s"}`;
  };

  const tick = (now) => {
    raf = 0; if (!visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const n = Math.max(1, Math.round(dt / STEP)); for (let i = 0; i < n; i++) physics(dt / n);
    draw();
    raf = requestAnimationFrame(tick);   // honey never stops moving while it is on screen
  };
  const kick = () => { if (RM) { draw(); return; } if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  /* ---------- input ---------- */
  const local = (e) => { const r = card.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const dollop = (d) => {
    if (!d) return;
    if (RM) { d.L = Math.min(d.L + fs * 0.25, fs * 1.1); d.m += 0.3; draw(); live.textContent = `A dollop on “${d.c.ch}”.`; return; }
    d.m += 0.9; d.V += 90 * k * k; d.heat = 0.4; if (d.phase === "hang") d.L += 2;
    live.textContent = `A dollop on “${d.c.ch}”.`;
  };
  on(card, "pointermove", (e) => {
    const p = local(e);
    if (grab) { grab.y = p.y; return; }
    for (const d of drips) if (p.x > d.rect.l - 6 && p.x < d.rect.r + 6 && p.y > d.rect.t - 10 && p.y < d.y + d.L + 20) d.heat = 0.25;
  });
  on(card, "pointerdown", (e) => {
    const p = local(e);
    let best = null, bd = 26;
    for (const d of drips) { const dd = Math.hypot(p.x - d.x, p.y - (d.y + d.L + 4)); if (dd < bd && d.phase === "hang") { bd = dd; best = d; } }
    if (best && !RM) { grab = { d: best, y: p.y, id: e.pointerId }; card.setPointerCapture?.(e.pointerId); e.preventDefault(); return; }
    const hit = drips.find((d) => p.x > d.rect.l && p.x < d.rect.r && p.y > d.rect.t && p.y < d.rect.b);
    if (hit) { dollop(hit); select(drips.indexOf(hit)); }
  });
  const release = (e) => { if (grab && grab.id === e.pointerId) grab = null; };
  on(card, "pointerup", release); on(card, "pointercancel", release);

  const select = (i) => {
    sel = (i + drips.length) % drips.length;
    drips.forEach((d, k) => d.c.el.classList.toggle("is-sel", k === sel && document.activeElement === honey));
    honey.setAttribute("aria-label", `take time — letter “${drips[sel].c.ch}” selected, Enter adds a dollop of honey`);
  };
  on(honey, "keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); select(sel + (e.key === "ArrowRight" ? 1 : -1)); live.textContent = `Letter “${drips[sel].c.ch}”.`; }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); dollop(drips[sel]); }
  });
  on(honey, "focus", () => select(sel)); on(honey, "blur", () => drips.forEach((d) => d.c.el.classList.remove("is-sel")));
  on(warmBtn, "click", () => {
    warmAll = !warmAll; warmBtn.setAttribute("aria-pressed", String(warmAll)); warmBtn.textContent = warmAll ? "Let it cool" : "Warm it up";
    live.textContent = warmAll ? "Warming the honey: it runs faster." : "Cooling: the honey thickens.";
    if (RM) { drips.forEach((d) => { d.L = warmAll ? Math.min(d.L * 1.6, fs * 1.2) : d.L / 1.6; d.T = warmAll ? 0.85 : 0; }); draw(); }
  });

  const ro = new ResizeObserver(layout); ro.observe(card);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(card);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  let dead = false;
  document.fonts?.ready?.then(() => { if (!dead) layout(); });
  layout();
  if (!RM) for (let i = 0; i < 90; i++) physics(STEP * 2);
  kick();

  return () => {
    dead = true; offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); stop();
    honey.textContent = text;
  };
}
