// Iron Filings — "Magnetic Field UI".
// Every [data-if-pole] element is a magnetic monopole. The active one (hovered / focused / the primary CTA at rest)
// flips to a strong sink, the rest become weak sources, and a few thousand headless ink strokes torque into
// alignment with the summed field B = Σ qᵢ (p − cᵢ) / (|p − cᵢ|² + ε²). Alignment speed scales with |B|, so the
// re-organisation ripples outward from the pole, exactly like filings on paper over a magnet.
import { clamp, reduced, loopWhileVisible, finePointer } from "../../js/core.js";

const Q_SINK = -3.4, Q_SOURCE = 0.55, Q_CURSOR = 0.38, EPS2 = 18 * 18;

export default function mount(root) {
  const host = root.querySelector(".ma-iron-filings");
  const canvas = root.querySelector(".if-canvas");
  if (!host || !canvas) return () => {};
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const readout = root.querySelector("[data-if-readout]");
  const live = root.querySelector("[data-if-live]");
  const poleEls = [...root.querySelectorAll("[data-if-pole]")];
  const primary = root.querySelector("[data-if-primary]") || poleEls[0];
  const fine = finePointer();
  const still = reduced();

  let W = 0, H = 0, dpr = 1;
  let fx, fy, fa, fw, fl, fjx, fjy, fvx, fvy, n = 0;
  let poles = poleEls.map((el) => ({ el, x: 0, y: 0, q: el === primary ? Q_SINK : Q_SOURCE, v: 0, t: 0 }));
  const cursor = { x: -999, y: -999, tx: -999, ty: -999, q: 0, qt: 0 };
  let hovered = null, focused = null, tapped = null, tourIdx = 0, touring = !fine && !still, lastTour = 0;
  let colors = { ink: "#f2f1ea", hot: "#d0ff41" };
  let awake = 2; // seconds of drawing left before the loop may sleep

  const readColors = () => {
    const cs = getComputedStyle(host);
    const light = document.documentElement.dataset.theme === "light";
    colors.ink = cs.getPropertyValue("--ma-fg").trim() || "#f2f1ea";
    colors.hot = light ? (cs.getPropertyValue("--ma-brand").trim() || "#5d7a12") : (cs.getPropertyValue("--ma-signal").trim() || "#d0ff41");
    awake = 1;
  };

  const active = () => hovered || focused || tapped || (touring ? poles[tourIdx % poles.length].el : primary);

  const setTargets = () => {
    const a = active();
    poles.forEach((p) => { p.t = p.el === a ? Q_SINK : Q_SOURCE; });
    const engaged = !!(hovered || focused || tapped || touring);
    poleEls.forEach((el) => el.toggleAttribute("data-active", engaged && el === a));
    const label = a.dataset.ifLabel || "pole";
    if (readout) readout.textContent = `pole · ${label} · ${n.toLocaleString("en-US")} filings`;
    if (live && (hovered || focused)) live.textContent = `Field points at ${label}`;
    awake = 3;
    if (still) { poles.forEach((p) => { p.q = p.t; p.v = 0; }); settleAll(); draw(); }
  };

  // ---------- layout ----------
  const measure = () => {
    const r = host.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    poles.forEach((p) => { const b = p.el.getBoundingClientRect(); p.x = b.left - r.left + b.width / 2; p.y = b.top - r.top + b.height / 2; p.w = b.width; p.h = b.height; });
    // keep-out zones: text blocks, buttons, meta captions
    const zones = [];
    const push = (b, pad) => { if (b.width) zones.push([b.left - r.left - pad, b.top - r.top - pad, b.right - r.left + pad, b.bottom - r.top + pad]); };
    // text keeps out per line box, so the grain hugs the rag of the copy instead of leaving a rectangle
    const range = document.createRange();
    root.querySelectorAll("[data-if-block]").forEach((el) => {
      if (el.children.length && !el.matches("h1,h2,h3,h4,p")) { push(el.getBoundingClientRect(), 6); return; }
      range.selectNodeContents(el);
      for (const b of range.getClientRects()) push(b, 7);
    });
    root.querySelectorAll("[data-if-pole], .ma-scene-meta").forEach((el) => push(el.getBoundingClientRect(), el.matches("[data-if-pole]") ? 9 : 6));
    // jittered grid, capped for slow phones
    const cap = fine ? 4200 : 1500;
    let S = fine ? 10 : 11;
    while ((W / S) * (H / S) > cap * 1.15) S += 0.5;
    const pts = [];
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = S / 2; y < H; y += S) for (let x = S / 2; x < W; x += S) {
      const px = x + (rnd() - 0.5) * S * 0.9, py = y + (rnd() - 0.5) * S * 0.9;
      if (zones.some(([a, b, c, d]) => px > a && px < c && py > b && py < d)) continue;
      pts.push(px, py, 4.5 + rnd() * 4.5, rnd() * Math.PI);
    }
    n = Math.min(pts.length / 4, cap);
    fx = new Float32Array(n); fy = new Float32Array(n); fa = new Float32Array(n); fw = new Float32Array(n); fl = new Float32Array(n);
    fjx = new Float32Array(n); fjy = new Float32Array(n); fvx = new Float32Array(n); fvy = new Float32Array(n);
    for (let i = 0; i < n; i++) { fx[i] = pts[i * 4]; fy[i] = pts[i * 4 + 1]; fl[i] = pts[i * 4 + 2]; fa[i] = pts[i * 4 + 3]; }
    setTargets();
    if (!still) settleAll(0.35); // arrive mostly aligned, finish the swing live
    awake = 3;
    draw();
  };

  // field at (x,y): returns [bx, by]
  let BX = 0, BY = 0;
  const field = (x, y) => {
    let bx = 0, by = 0;
    for (let k = 0; k < poles.length; k++) {
      const p = poles[k], dx = x - p.x, dy = y - p.y, inv = p.q / (dx * dx + dy * dy + EPS2);
      bx += dx * inv; by += dy * inv;
    }
    if (cursor.q > 0.001) { const dx = x - cursor.x, dy = y - cursor.y, inv = cursor.q / (dx * dx + dy * dy + 140); bx += dx * inv; by += dy * inv; }
    BX = bx; BY = by;
  };

  // snap angles towards the field (k = 1 fully, <1 partially)
  function settleAll(k = 1) {
    for (let i = 0; i < n; i++) {
      field(fx[i], fy[i]);
      let d = Math.atan2(BY, BX) - fa[i]; d -= Math.PI * Math.round(d / Math.PI);
      fa[i] += d * k; fw[i] = 0;
    }
  }

  // ---------- simulation ----------
  const step = (dt) => {
    // pole strengths: underdamped springs so a flip overshoots a touch
    let moving = false;
    for (const p of poles) {
      const f = 70 * (p.t - p.q) - 11 * p.v; p.v += f * dt; p.q += p.v * dt;
      if (Math.abs(p.v) > 0.01 || Math.abs(p.t - p.q) > 0.01) moving = true;
    }
    cursor.q += (cursor.qt - cursor.q) * Math.min(1, dt * 6);
    cursor.x += (cursor.tx - cursor.x) * Math.min(1, dt * 14); cursor.y += (cursor.ty - cursor.y) * Math.min(1, dt * 14);
    if (moving) awake = Math.max(awake, 1.2);
    let energy = 0;
    for (let i = 0; i < n; i++) {
      field(fx[i], fy[i]);
      const mag = Math.sqrt(BX * BX + BY * BY);
      const s = clamp(mag * 55, 0.04, 1); // torque ∝ |B|: near the pole they snap, far away they drift
      let d = Math.atan2(BY, BX) - fa[i]; d -= Math.PI * Math.round(d / Math.PI);
      fw[i] += (d * 120 * s - fw[i] * 10) * dt;
      fa[i] += fw[i] * dt;
      // positional hop from a tap, springs home
      if (fjx[i] !== 0 || fjy[i] !== 0) {
        fvx[i] += (-fjx[i] * 160 - fvx[i] * 14) * dt; fvy[i] += (-fjy[i] * 160 - fvy[i] * 14) * dt;
        fjx[i] += fvx[i] * dt; fjy[i] += fvy[i] * dt;
        if (Math.abs(fjx[i]) + Math.abs(fjy[i]) + Math.abs(fvx[i]) + Math.abs(fvy[i]) < 0.02) { fjx[i] = fjy[i] = fvx[i] = fvy[i] = 0; }
        energy += 1;
      }
      energy += Math.abs(fw[i]);
    }
    if (energy / Math.max(1, n) > 0.004) awake = Math.max(awake, 0.3);
  };

  // ---------- render (5 batched paths: 3 ink alphas + 2 hot) ----------
  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = "round";
    ctx.lineWidth = fine ? 1.15 : 1.3;
    const a = active(); const ap = poles.find((p) => p.el === a);
    const hotR = ap ? Math.max(ap.w || 0, 60) * 0.5 + 70 : 0;
    const strength = ap ? clamp(-ap.q / -Q_SINK, 0, 1.3) : 0;
    const buckets = [[], [], [], [], []];
    for (let i = 0; i < n; i++) {
      field(fx[i], fy[i]);
      const s = clamp(Math.sqrt(BX * BX + BY * BY) * 45, 0, 1);
      let b = s < 0.12 ? 0 : s < 0.4 ? 1 : 2;
      if (ap) {
        const dx = fx[i] - ap.x, dy = fy[i] - ap.y, d2 = dx * dx + dy * dy;
        if (d2 < hotR * hotR * strength) b = d2 < hotR * hotR * 0.42 * strength ? 4 : 3;
      }
      const L = fl[i] * (0.62 + 0.55 * s) * 0.5, c = Math.cos(fa[i]) * L, si = Math.sin(fa[i]) * L;
      const x = fx[i] + fjx[i], y = fy[i] + fjy[i];
      buckets[b].push(x - c, y - si, x + c, y + si);
    }
    const style = [[colors.ink, 0.22], [colors.ink, 0.42], [colors.ink, 0.7], [colors.hot, 0.55], [colors.hot, 0.95]];
    for (let b = 0; b < 5; b++) {
      const arr = buckets[b]; if (!arr.length) continue;
      ctx.beginPath();
      for (let j = 0; j < arr.length; j += 4) { ctx.moveTo(arr[j], arr[j + 1]); ctx.lineTo(arr[j + 2], arr[j + 3]); }
      ctx.strokeStyle = style[b][0]; ctx.globalAlpha = style[b][1]; ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  // ---------- input ----------
  const onOver = (e) => { const el = e.target.closest("[data-if-pole]"); if (el && root.contains(el) && hovered !== el) { hovered = el; touring = false; setTargets(); } };
  const onOut = (e) => { const el = e.target.closest("[data-if-pole]"); if (el && el === hovered && !el.contains(e.relatedTarget)) { hovered = null; setTargets(); } };
  const onFocusIn = (e) => { const el = e.target.closest("[data-if-pole]"); if (el) { focused = el; touring = false; setTargets(); } };
  const onFocusOut = () => { focused = null; setTargets(); };
  const onMove = (e) => {
    if (still || e.pointerType !== "mouse") return;
    const r = host.getBoundingClientRect();
    cursor.tx = e.clientX - r.left; cursor.ty = e.clientY - r.top;
    if (cursor.qt === 0) { cursor.x = cursor.tx; cursor.y = cursor.ty; }
    cursor.qt = Q_CURSOR; awake = Math.max(awake, 0.8);
  };
  const onLeave = () => { cursor.qt = 0; awake = Math.max(awake, 1); };
  const onDown = (e) => {
    touring = false;
    const el = e.target.closest("[data-if-pole]");
    if (el) { if (e.pointerType !== "mouse") { tapped = el; setTargets(); } return; }
    if (e.pointerType !== "mouse") { tapped = null; setTargets(); }
    if (still) return;
    // tap the paper: filings hop and spin, strongest under the finger
    const r = host.getBoundingClientRect(), tx = e.clientX - r.left, ty = e.clientY - r.top;
    for (let i = 0; i < n; i++) {
      const dx = fx[i] - tx, dy = fy[i] - ty, f = Math.exp(-(dx * dx + dy * dy) / (2 * 170 * 170));
      if (f < 0.02) continue;
      fw[i] += (Math.random() - 0.5) * 70 * f;
      fvx[i] += (Math.random() - 0.5) * 90 * f; fvy[i] += (Math.random() - 0.5) * 90 * f;
      if (fjx[i] === 0) fjx[i] = 0.0001;
    }
    awake = 2.5;
  };
  const onClick = (e) => { if (e.target.closest("[data-if-pole]")) e.preventDefault(); };

  root.addEventListener("pointerover", onOver);
  root.addEventListener("pointerout", onOut);
  root.addEventListener("focusin", onFocusIn);
  root.addEventListener("focusout", onFocusOut);
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerleave", onLeave);
  root.addEventListener("pointerdown", onDown);
  root.addEventListener("click", onClick);

  const mo = new MutationObserver(() => { readColors(); if (still) draw(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  readColors();

  let rAFm = 0;
  const ro = new ResizeObserver(() => { cancelAnimationFrame(rAFm); rAFm = requestAnimationFrame(measure); });
  ro.observe(host);
  measure();
  let alive = true;
  document.fonts?.ready?.then(() => { if (alive) measure(); });

  let stop = () => {};
  if (!still) {
    let last = 0;
    stop = loopWhileVisible(host, (t) => {
      const dt = Math.min(0.033, last ? t - last : 0.016); last = t;
      if (touring && t - lastTour > 3.4) { lastTour = t; tourIdx = (tourIdx + 1) % poles.length; setTargets(); }
      if (awake <= 0) return; // asleep: nothing is moving, save the battery
      awake -= dt;
      step(dt);
      draw();
    });
  }

  return () => {
    alive = false; stop(); ro.disconnect(); mo.disconnect(); cancelAnimationFrame(rAFm);
    root.removeEventListener("pointerover", onOver); root.removeEventListener("pointerout", onOut);
    root.removeEventListener("focusin", onFocusIn); root.removeEventListener("focusout", onFocusOut);
    root.removeEventListener("pointermove", onMove); root.removeEventListener("pointerleave", onLeave);
    root.removeEventListener("pointerdown", onDown); root.removeEventListener("click", onClick);
    poleEls.forEach((el) => el.removeAttribute("data-active"));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
}
