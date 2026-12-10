import { clamp, reduced } from "../../js/core.js";

// Ink Pen Nib — a signature pad written with a flexible fountain-pen nib.
// The nib's two tines are a damped spring that splays under pressure (s'' = k·(Smax·p − s) − c·s'), so a line swells a
// beat after a downstroke starts and thins as it ends. Width is the tine gap projected across the stroke: the slit runs
// along the pen axis, so pulling toward the writer along that axis gives the full swell and a sideways or up stroke is a
// hairline. With a stylus the pressure is real; with a mouse or finger it comes from how hard writers bear down on
// pulled, slower strokes. Ink reaches the tip by capillary feed (m' = r·(1 − m) − w·v/Q): a wide, fast stroke out-draws
// the feed and the middle starves until only the tine edges print (railroading); a pen held still pools a blot. Wet ink
// carries a sheen that dries off over a few seconds, then the stroke is baked onto the sheet.

const SMAX = 7.5, K = 900, CD = 34, REFILL = 2.4, Q = 2400, DRY = 3.2;
const AX = [0.574, -0.819];   // pen axis, tip → body (right hand, pen leaning up-right)

export default function mount(root) {
  const host = root.querySelector(".ma-ink-pen-nib");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const sheet = q("[data-pn-sheet]"), cv = q("[data-pn-canvas]"), g = cv.getContext("2d"), stamp = q("[data-pn-stamp]"), stampT = q("[data-pn-stamp-t]"), dateEl = q("[data-pn-date]");
  const input = q("[data-pn-input]"), label = q("[data-pn-label]"), clearBtn = q("[data-pn-clear]"), signBtn = q("[data-pn-sign]"), readout = q("[data-pn-readout]"), live = q("[data-pn-live]");
  const RM = reduced();
  const uid = "pn" + Math.random().toString(36).slice(2, 8);
  input.id = uid + "-name"; label.htmlFor = input.id; live.id = uid + "-live"; cv.setAttribute("aria-describedby", live.id);
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 600, H = 250, dpr = 1;
  const dry = document.createElement("canvas"), dg = dry.getContext("2d");
  const P = { x: 0, y: 0, down: false, over: false, id: null, s: 0, sv: 0, m: 1, p: 0, w: 1, v: 0, dir: [0, 1], still: 0, lastT: 0, pool: null, hover: false };
  let wet = [], strokes = [], cur = null, signed = false, fade = 0, typed = "";

  const layout = () => {
    const r = sheet.getBoundingClientRect(); const nw = Math.max(200, r.width), nh = Math.max(150, r.height);
    const old = document.createElement("canvas"); old.width = dry.width; old.height = dry.height; if (dry.width) old.getContext("2d").drawImage(dry, 0, 0);
    W = nw; H = nh; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); dry.width = cv.width; dry.height = cv.height;
    dg.setTransform(1, 0, 0, 1, 0, 0); if (old.width) dg.drawImage(old, 0, 0); dg.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  };

  /* ---------- ink rendering ---------- */
  const INK = [24, 30, 74];
  const seg = (c, s, wetness) => {
    const dx = s.x1 - s.x0, dy = s.y1 - s.y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const a = s.a, col = `rgba(${INK[0] + wetness * 10},${INK[1] + wetness * 12},${INK[2] + wetness * 40},${a})`;
    if (s.rail > 0) {   // starved: only the tine edges print
      const e = 0.7 + (1 - s.rail) * 0.8;
      c.strokeStyle = col; c.lineCap = "round"; c.lineWidth = e;
      for (const sg of [-1, 1]) { c.beginPath(); c.moveTo(s.x0 + nx * sg * (s.w0 / 2 - e / 2), s.y0 + ny * sg * (s.w0 / 2 - e / 2)); c.lineTo(s.x1 + nx * sg * (s.w1 / 2 - e / 2), s.y1 + ny * sg * (s.w1 / 2 - e / 2)); c.stroke(); }
      if (s.rail < 1) { c.globalAlpha = 1 - s.rail; c.fillStyle = col; quad(c, s, nx, ny); c.globalAlpha = 1; }
    } else { c.fillStyle = col; quad(c, s, nx, ny); c.beginPath(); c.arc(s.x1, s.y1, s.w1 / 2, 0, Math.PI * 2); c.fill(); }
    if (wetness > 0.02 && s.w1 > 1.6 && !s.rail) {   // wet sheen along the upper edge
      c.strokeStyle = `rgba(190,205,255,${0.38 * wetness})`; c.lineWidth = Math.max(0.5, s.w1 * 0.18); c.lineCap = "round";
      c.beginPath(); c.moveTo(s.x0 + nx * s.w0 * 0.22, s.y0 + ny * s.w0 * 0.22); c.lineTo(s.x1 + nx * s.w1 * 0.22, s.y1 + ny * s.w1 * 0.22); c.stroke();
    }
  };
  const quad = (c, s, nx, ny) => { c.beginPath(); c.moveTo(s.x0 + nx * s.w0 / 2, s.y0 + ny * s.w0 / 2); c.lineTo(s.x1 + nx * s.w1 / 2, s.y1 + ny * s.w1 / 2); c.lineTo(s.x1 - nx * s.w1 / 2, s.y1 - ny * s.w1 / 2); c.lineTo(s.x0 - nx * s.w0 / 2, s.y0 - ny * s.w0 / 2); c.closePath(); c.fill(); };
  const blot = (c, b, wetness) => {
    const gr = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r); gr.addColorStop(0, `rgba(${INK.join(",")},.95)`); gr.addColorStop(0.85, `rgba(${INK.join(",")},.85)`); gr.addColorStop(1, `rgba(${INK.join(",")},.4)`);
    c.fillStyle = gr; c.beginPath(); for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI * 2, rr = b.r * (0.9 + 0.1 * Math.sin(a * 5 + b.seed)); k ? c.lineTo(b.x + Math.cos(a) * rr, b.y + Math.sin(a) * rr) : c.moveTo(b.x + rr, b.y); } c.fill();
    if (wetness > 0.02) { c.fillStyle = `rgba(200,215,255,${0.4 * wetness})`; c.beginPath(); c.ellipse(b.x - b.r * 0.3, b.y - b.r * 0.35, b.r * 0.3, b.r * 0.16, -0.5, 0, Math.PI * 2); c.fill(); }
  };
  const bake = (item) => { if (item.blot) blot(dg, item, 0); else seg(dg, item, 0); };

  /* ---------- pen physics ---------- */
  const say = (m) => { live.textContent = m; };
  const advance = (x, y, dt, pressureIn) => {
    const dx = x - P.x, dy = y - P.y, d = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(d / 2)), h = dt / steps;
    for (let i = 1; i <= steps; i++) {
      const x0 = P.x, y0 = P.y, w0 = P.w;
      P.x = x0 + dx / steps; P.y = y0 + dy / steps;
      const v = d / Math.max(dt, 1e-3);
      if (d > 0.01) { P.dir = [dx / d, dy / d]; }
      P.v += (v - P.v) * Math.min(1, h * 25);
      const pull = clamp(-(P.dir[0] * AX[0] + P.dir[1] * AX[1]), 0, 1);
      const pt = pressureIn != null ? pressureIn : 0.12 + 0.88 * Math.pow(pull, 1.3) * clamp(1.15 - P.v / 1500, 0.35, 1);
      P.p += (pt - P.p) * Math.min(1, h * 30);
      P.sv += (K * (SMAX * P.p - P.s) - CD * P.sv) * h; P.s = Math.max(0, P.s + P.sv * h);
      const align = Math.abs(P.dir[0] * AX[0] + P.dir[1] * AX[1]);
      P.w = 0.9 + P.s * (0.3 + 0.7 * align);
      P.m = clamp(P.m + (REFILL * (1 - P.m) - (P.w * P.v) / Q) * h, 0, 1);
      const rail = P.w > 3 && P.m < 0.32 ? clamp((0.32 - P.m) / 0.18, 0, 1) : 0;
      const a = 0.9 * (0.55 + 0.45 * Math.min(1, P.m / 0.4));
      const s = { x0, y0, x1: P.x, y1: P.y, w0: i === 1 && cur.pts.length === 1 ? P.w : w0, w1: P.w, rail, a, t: now() };
      if (RM) bake(s); else wet.push(s);
    }
    cur.pts.push([Math.round(P.x * 10) / 10, Math.round(P.y * 10) / 10]);
  };
  const now = () => performance.now() / 1000;

  /* ---------- drawing ---------- */
  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    g.globalAlpha = 1 - fade; g.drawImage(dry, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t = now();
    for (const s of wet) { const w = clamp(1 - (t - s.t) / DRY, 0, 1); if (s.blot) blot(g, s, w); else seg(g, s, w); }
    if (P.pool) blot(g, P.pool, 1);
    g.globalAlpha = 1;
    if (typed && !strokes.length) {
      g.font = `italic 500 ${Math.min(64, W / (typed.length * 0.5 + 1))}px Fraunces, Georgia, serif`; g.fillStyle = `rgba(${INK.join(",")},.9)`; g.textBaseline = "alphabetic"; g.fillText(typed, W * 0.06 + 30, H - 62);
    }
    // the nib itself: two tines, splayed by the current spread
    if ((P.hover || P.down) && !RM) drawNib();
    readout.textContent = P.down ? `p ${P.p.toFixed(2)} · w ${P.w.toFixed(1)} px · ink ${Math.round(P.m * 100)}%` : strokes.length ? `${strokes.length} stroke${strokes.length > 1 ? "s" : ""} · ${wet.length ? "wet" : "dry"}` : "nib at rest";
  };
  const drawNib = () => {
    const L = 34, s = P.s * 0.5, ux = AX[0], uy = AX[1], nx = -uy, ny = ux;
    g.save(); g.translate(P.x, P.y);
    g.fillStyle = "rgba(0,0,0,.12)"; g.beginPath(); g.ellipse(6, 8, 4, 2, 0, 0, Math.PI * 2); g.fill();
    for (const sg of [-1, 1]) {
      const tx = nx * sg * s * 0.5, ty = ny * sg * s * 0.5;
      g.beginPath(); g.moveTo(tx, ty); g.lineTo(ux * L + nx * sg * 9, uy * L + ny * sg * 9); g.lineTo(ux * L * 0.98, uy * L * 0.98); g.lineTo(ux * 6 + tx * 0.4, uy * 6 + ty * 0.4); g.closePath();
      const gr = g.createLinearGradient(0, 0, ux * L, uy * L); gr.addColorStop(0, "#c8a85a"); gr.addColorStop(1, "#f1dc9a"); g.fillStyle = gr; g.fill();
      g.strokeStyle = "rgba(80,60,20,.5)"; g.lineWidth = 0.6; g.stroke();
    }
    g.fillStyle = "#5a4520"; g.beginPath(); g.arc(ux * L * 0.62, uy * L * 0.62, 1.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#d0ff41"; g.beginPath(); g.arc(ux * (L + 4), uy * (L + 4), 2.4, 0, Math.PI * 2); g.fill();
    g.restore();
  };

  /* ---------- loop ---------- */
  let raf = 0, last = 0, visible = false, dead = false;
  const frame = (ts) => {
    raf = 0; if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
    const t = now();
    if (P.down) {   // tines relax and ink refills while the pen rests; a still pen pools
      P.sv += (K * (SMAX * P.p * 0.6 - P.s) - CD * P.sv) * dt; P.s = Math.max(0, P.s + P.sv * dt); P.m = clamp(P.m + REFILL * (1 - P.m) * dt, 0, 1);
      if (t - P.lastT > 0.2) { P.still += dt; if (P.still > 0.35) { if (!P.pool) P.pool = { blot: true, x: P.x, y: P.y, r: P.w / 2, seed: Math.random() * 9, t }; P.pool.r = Math.min(10, P.w / 2 + Math.sqrt(P.still - 0.35) * 5); P.pool.x = P.x; P.pool.y = P.y; } }
    }
    if (fade > 0) { fade = Math.min(1, fade + dt * 3); if (fade >= 1) wipe(); }
    while (wet.length && t - wet[0].t > DRY) bake(wet.shift());
    draw();
    if (P.down || wet.length || fade > 0 || P.hover) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (dead || !visible || document.hidden) return; if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  /* ---------- input ---------- */
  const local = (e) => { const r = sheet.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const pres = (e) => (e.pointerType === "pen" && e.pressure > 0 ? e.pressure : null);
  const endPool = () => { if (P.pool) { if (RM) bake(P.pool); else wet.push({ ...P.pool, t: now() }); P.pool = null; } P.still = 0; };
  on(sheet, "pointerdown", (e) => {
    if (signed) return;
    const [x, y] = local(e); P.down = true; P.id = e.pointerId; P.x = x; P.y = y; P.lastT = now(); P.v = 0; P.still = 0; P.p = 0.2; P.s = 1.2; P.w = 1.2;
    if (typed) { typed = ""; input.value = ""; }
    cur = { pts: [[x, y]] }; strokes.push(cur); sheet.setPointerCapture?.(e.pointerId); e.preventDefault();
    const s = { x0: x, y0: y, x1: x + 0.01, y1: y, w0: 1.6, w1: 1.6, rail: 0, a: 0.9, t: now() }; if (RM) bake(s); else wet.push(s);
    updateSign(); kick(); if (RM) draw();
  });
  on(sheet, "pointermove", (e) => {
    const [x, y] = local(e);
    if (!P.down || e.pointerId !== P.id) { if (e.pointerType === "mouse" && !signed) { P.hover = true; P.x = x; P.y = y; kick(); } return; }
    const t = now(), dt = Math.max(0.004, t - P.lastT); P.lastT = t;
    if (Math.hypot(x - P.x, y - P.y) > 0.6) { endPool(); advance(x, y, dt, pres(e)); }
    if (RM) draw(); else kick();
  });
  const up = (e) => { if (!P.down || e.pointerId !== P.id) return; P.down = false; endPool(); cur = null; if (strokes.length === 1) say("Signature started. Sign lease when you're done."); if (RM) draw(); kick(); };
  on(sheet, "pointerup", up); on(sheet, "pointercancel", up);
  on(sheet, "pointerleave", (e) => { if (e.pointerType === "mouse") { P.hover = false; kick(); } });

  const wipe = () => { dg.setTransform(1, 0, 0, 1, 0, 0); dg.clearRect(0, 0, dry.width, dry.height); dg.setTransform(dpr, 0, 0, dpr, 0, 0); wet = []; strokes = []; fade = 0; P.pool = null; draw(); updateSign(); };
  const updateSign = () => { signBtn.setAttribute("aria-disabled", String(!(strokes.length || typed) || signed)); };
  on(clearBtn, "click", () => {
    signed = false; stamp.classList.remove("is-on"); dateEl.textContent = "signed · —"; signBtn.textContent = "Sign lease"; typed = ""; input.value = "";
    if (RM || (!strokes.length && !wet.length)) wipe(); else { fade = 0.001; kick(); }
    say("Cleared. The sheet is blank.");
  });
  on(input, "input", () => {
    typed = input.value.trim(); if (typed && strokes.length) { dg.setTransform(1, 0, 0, 1, 0, 0); dg.clearRect(0, 0, dry.width, dry.height); dg.setTransform(dpr, 0, 0, dpr, 0, 0); wet = []; strokes = []; }
    updateSign(); draw();
  });
  on(input, "keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); signBtn.click(); } });
  const toSVG = () => {
    const sx = 1; const d = strokes.map((s) => "M" + s.pts.map(([x, y]) => `${(x * sx).toFixed(1)} ${(y * sx).toFixed(1)}`).join("L")).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.round(W)} ${Math.round(H)}"><path d="${d}" fill="none" stroke="#181e4a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  };
  on(signBtn, "click", () => {
    if (signBtn.getAttribute("aria-disabled") === "true") { if (!signed) say("Draw or type your signature first."); return; }
    signed = true; P.hover = false; const d = new Date(), stampStr = `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getFullYear()).slice(2)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    stampT.textContent = stampStr; stamp.classList.add("is-on"); dateEl.textContent = `signed · ${stampStr}`; signBtn.textContent = "Signed ✓"; updateSign();
    host.dispatchEvent(new CustomEvent("pn:sign", { bubbles: true, detail: { svg: strokes.length ? toSVG() : null, typed: typed || null, at: d.toISOString() } }));
    say(`Lease signed ${typed ? `as ${typed}` : "by hand"} at ${stampStr}.`); kick();
  });

  const ro = new ResizeObserver(layout); ro.observe(sheet);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); }); io.observe(sheet);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  layout(); updateSign();
  host.inkPen = { svg: toSVG, clear: () => clearBtn.click() };

  return () => { dead = true; stop(); offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); stamp.classList.remove("is-on"); delete host.inkPen; };
}
