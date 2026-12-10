import { clamp, reduced } from "../../js/core.js";

// Tree-ring Timeline — a history grown by accretion.
// Ring n's boundary is ring n−1's boundary pushed outward by that year's growth, times a lean term (1 + LEAN·cos(θ−θ₀),
// reaction wood) and a few low harmonics of per-ring irregularity, so every ring inherits the wobble of all the rings
// inside it, exactly like real wood. A scar year pinches its ring to almost nothing over an arc; the next rings get a
// Gaussian bulge of wound wood and close over it. Within the growing ring the pale earlywood forms first and the dark
// latewood line only appears as the season closes (frac 0.7→1). Growth G is a critically damped spring toward the year.

const YEARS = [
  { y: 2014, g: 0.55, note: "Founded in a spare bedroom. Two laptops, one chair." , mark: true },
  { y: 2015, g: 0.8, note: "First client paid on time. We framed the invoice." },
  { y: 2016, g: 0.35, note: "A dry year. Rent was a creative act." },
  { y: 2017, g: 0.9, note: "Moved into the old print shop on Cross Street.", mark: true },
  { y: 2018, g: 0.7, note: "Hired Noor, then Sami. Bought a second kettle." },
  { y: 2019, g: 1.0, note: "Best year yet: fourteen launches, zero weekends." },
  { y: 2020, g: 0.28, note: "Everyone went home. The fire scar is this one.", scar: true },
  { y: 2021, g: 0.6, note: "Rebuilt slower, on purpose." },
  { y: 2022, g: 0.85, note: "Opened a desk in Lisbon.", mark: true },
  { y: 2023, g: 0.65, note: "Shipped Atlas 1.0, quietly." },
  { y: 2024, g: 0.75, note: "Twelve people, still one kettle." },
  { y: 2025, g: 0.95, note: "Atlas went open source.", mark: true },
  { y: 2026, g: 0.6, note: "This year. Still growing." },
];
const M = 160, LEAN = 0.16, LEAN_A = -0.7, SCAR_A = 2.3;
const EARLY = ["#e2dccd", "#d9d2c1"], LATE = "#8f866f", BARK = "#2f2c27";

export default function mount(root) {
  const host = root.querySelector(".ma-tree-rings-timeline");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const slice = q("[data-tr-slice]"), cv = q("[data-tr-canvas]"), track = q("[data-tr-track]"), ticksEl = q("[data-tr-ticks]"), thumb = q("[data-tr-thumb]"), fill = q("[data-tr-fill]");
  const yearEl = q("[data-tr-year]"), noteEl = q("[data-tr-note]"), ringEl = q("[data-tr-ring]"), widthEl = q("[data-tr-width]"), seasonEl = q("[data-tr-season]"), ageEl = q("[data-tr-age]");
  const readout = q("[data-tr-readout]"), live = q("[data-tr-live]");
  const ctx = cv.getContext("2d");
  if (!ctx) return () => {};
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const n = YEARS.length;

  // ---------- geometry (unit space) ----------
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const B = []; // B[i] = Float32Array(M) outer boundary of ring i
  let prev = new Float32Array(M).fill(0.25);
  const harm = (i) => { const a = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28], s = [0.07 + rnd() * 0.06, 0.05 + rnd() * 0.04, 0.03]; return (t) => s[0] * Math.sin(2 * t + a[0]) + s[1] * Math.sin(3 * t + a[1]) + s[2] * Math.sin(5 * t + a[2]); };
  const scarI = YEARS.findIndex((d) => d.scar);
  YEARS.forEach((d, i) => {
    const h = harm(i), w = 0.6 + d.g * 2.4, b = new Float32Array(M);
    for (let j = 0; j < M; j++) {
      const t = j / M * Math.PI * 2;
      let m = 1 + LEAN * Math.cos(t - LEAN_A) + h(t);
      const ds = Math.atan2(Math.sin(t - SCAR_A), Math.cos(t - SCAR_A));
      if (i === scarI) m *= 1 - 0.9 * Math.exp(-((ds / 0.42) ** 2));
      else if (scarI >= 0 && i > scarI && i <= scarI + 2) m *= 1 + (i === scarI + 1 ? 0.75 : 0.35) * Math.exp(-((ds / 0.5) ** 2));
      b[j] = prev[j] + w * Math.max(0.04, m);
    }
    B.push(b); prev = b;
  });
  // bbox of the final outline (centre the whole slice, pith stays eccentric)
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  const last = B[n - 1];
  for (let j = 0; j < M; j++) { const t = j / M * 6.2832, x = Math.cos(t) * last[j], y = Math.sin(t) * last[j]; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const span = Math.max(maxX - minX, maxY - minY) * 1.24, offX = -(minX + maxX) / 2, offY = -(minY + maxY) / 2;
  const barkJ = new Float32Array(M); for (let j = 0; j < M; j++) barkJ[j] = 0.75 + rnd() * 0.5;
  const marks = YEARS.map((d, i) => (d.mark ? 0.4 + i * 1.7 : null));
  const cracks = [0.35, 3.9, 5.2];

  // ---------- state ----------
  let W = 0, H = 0, dpr = 1, S = 1, cx = 0, cy = 0, raf = 0, last_t = 0, visible = true, dead = false;
  let sel = n - 1, G = RM ? n : 0.0001, V = 0, peek = -1, dragging = null, swapT = 0;

  const resize = () => {
    const r = slice.getBoundingClientRect(); if (r.width < 2) return;
    W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    S = Math.min(W, H) / span; cx = W / 2 + offX * S; cy = H / 2 + offY * S;
    draw();
  };

  const boundary = (i, frac) => { // outline of ring i at season fraction frac, in px
    const a = i > 0 ? B[i - 1] : null, b = B[i];
    const pts = new Float32Array(M * 2);
    for (let j = 0; j < M; j++) { const r0 = a ? a[j] : 0.25, r = (r0 + (b[j] - r0) * frac) * S, t = j / M * 6.2832; pts[j * 2] = cx + Math.cos(t) * r; pts[j * 2 + 1] = cy + Math.sin(t) * r; }
    return pts;
  };
  const path = (pts, scale) => {
    ctx.beginPath();
    for (let j = 0; j < M; j++) { let x = pts[j * 2], y = pts[j * 2 + 1]; if (scale) { x = cx + (x - cx) * scale[j]; y = cy + (y - cy) * scale[j]; } j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.closePath();
  };

  const draw = () => {
    if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const full = Math.floor(G), frac = G - full;
    const top = Math.min(n - 1, frac > 0.001 ? full : full - 1);
    if (top < 0) return;
    const topFrac = top === full ? frac : 1;
    const outer = boundary(top, topFrac);
    // bark (outer edge pushed out, irregular)
    const k = Math.min(W, H) / 400;
    const bark = new Float32Array(M); for (let j = 0; j < M; j++) { const x = outer[j * 2] - cx, y = outer[j * 2 + 1] - cy, r = Math.hypot(x, y) || 1; bark[j] = 1 + (9 * k * barkJ[j]) / r; }
    ctx.shadowColor = "rgba(0,0,0,.28)"; ctx.shadowBlur = 24 * k; ctx.shadowOffsetY = 10 * k;
    ctx.fillStyle = BARK; path(outer, bark); ctx.fill();
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    // bark ridges
    ctx.strokeStyle = "rgba(255,255,255,.08)"; ctx.lineWidth = 1; ctx.beginPath();
    for (let j = 0; j < M; j += 3) { const x = outer[j * 2], y = outer[j * 2 + 1], s = bark[j]; ctx.moveTo(x + (x - cx) * 0.012, y + (y - cy) * 0.012); ctx.lineTo(cx + (x - cx) * (s - 0.01), cy + (y - cy) * (s - 0.01)); }
    ctx.stroke();
    // rings, outside in
    for (let i = top; i >= 0; i--) {
      const f = i === top ? topFrac : 1, pts = i === top ? outer : boundary(i, 1);
      ctx.fillStyle = EARLY[i % 2]; path(pts); ctx.fill();
      // latewood band at the outer edge (forms late in the season)
      const lw = (1.1 + (1 - YEARS[i].g) * 1.8) * k;
      const la = i === top ? clamp((f - 0.7) / 0.3, 0, 1) : 1;
      if (la > 0) { ctx.globalAlpha = 0.9 * la; ctx.strokeStyle = LATE; ctx.lineWidth = lw; path(pts); ctx.stroke(); ctx.globalAlpha = 1; }
      // faint grain inside the earlywood
      if (f > 0.5) { ctx.globalAlpha = 0.22; ctx.strokeStyle = LATE; ctx.lineWidth = 0.6; path(boundary(i, f * 0.55)); ctx.stroke(); ctx.globalAlpha = 1; }
    }
    // pith
    ctx.fillStyle = "#6d644f"; ctx.beginPath(); ctx.arc(cx, cy, 2.4 * k, 0, 6.2832); ctx.fill();
    // drying checks: thin wedges from the bark inward
    if (G > 4) {
      ctx.fillStyle = "rgba(40,36,30,.55)";
      cracks.forEach((a, ci) => {
        const j = Math.round(a / 6.2832 * M) % M, x = outer[j * 2] - cx, y = outer[j * 2 + 1] - cy, R = Math.hypot(x, y), ux = x / R, uy = y / R;
        const L = R * (0.2 + ci * 0.07) * clamp((G - 4) / 3, 0, 1), wd = 2.2 * k;
        ctx.beginPath(); ctx.moveTo(cx + ux * (R + 2) - uy * wd, cy + uy * (R + 2) + ux * wd); ctx.lineTo(cx + ux * (R + 2) + uy * wd, cy + uy * (R + 2) - ux * wd); ctx.lineTo(cx + ux * (R - L), cy + uy * (R - L)); ctx.closePath(); ctx.fill();
      });
    }
    // selected ring (or peeked ring) outline
    const hl = peek >= 0 ? peek : sel;
    if (hl <= top) {
      const pts = hl === top ? outer : boundary(hl, 1);
      ctx.strokeStyle = "#171714"; ctx.lineWidth = 4.2 * k; path(pts); ctx.stroke();
      ctx.strokeStyle = "#d0ff41"; ctx.lineWidth = 2.4 * k; path(pts); ctx.stroke();
    }
    // milestone pins
    marks.forEach((a, i) => {
      if (a === null || i > top) return;
      const j = Math.round(((a % 6.2832) / 6.2832) * M) % M, r0 = i > 0 ? B[i - 1][j] : 0.25, r1 = B[i][j], f = i === top ? topFrac : 1, r = (r0 + (r1 - r0) * 0.5 * f) * S, t = j / M * 6.2832;
      const x = cx + Math.cos(t) * r, y = cy + Math.sin(t) * r, s = (i === hl ? 5.5 : 4) * k;
      ctx.fillStyle = "#171714"; ctx.beginPath(); ctx.arc(x, y, s + 1.4, 0, 6.2832); ctx.fill();
      ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.arc(x, y, s, 0, 6.2832); ctx.fill();
    });
  };

  // ---------- UI ----------
  YEARS.forEach((d, i) => { const t = document.createElement("span"); t.className = "tr-tick" + (d.mark ? " is-mark" : ""); t.style.left = `${(i / (n - 1)) * 100}%`; t.innerHTML = `<span>${String(d.y).slice(2)}</span>`; ticksEl.appendChild(t); });
  const ticks = [...ticksEl.children];
  const season = (g) => (g > 0.85 ? "wet, good" : g > 0.6 ? "steady" : g > 0.4 ? "dry" : "hard");
  const show = (i, isPeek) => {
    const d = YEARS[i];
    yearEl.textContent = String(d.y); noteEl.textContent = d.note;
    ringEl.textContent = `${isPeek ? "peeking · " : ""}ring ${i + 1} of ${n}`;
    widthEl.textContent = `${(1.5 + d.g * 4).toFixed(1)} mm`; seasonEl.textContent = season(d.g); ageEl.textContent = i ? `${i} yr${i > 1 ? "s" : ""}` : "seedling";
    host.classList.remove("is-swap"); void host.offsetWidth; host.classList.add("is-swap");
  };
  const ui = () => {
    const p = sel / (n - 1);
    thumb.style.transform = `translateX(${(p * (track.clientWidth - 20)).toFixed(1)}px)`;
    fill.style.transform = `scaleX(${clamp((G - 1) / (n - 1), 0, 1).toFixed(4)})`;
    ticks.forEach((t, i) => t.classList.toggle("is-on", i <= sel));
    const d = YEARS[sel];
    track.setAttribute("aria-valuenow", String(d.y)); track.setAttribute("aria-valuetext", `${d.y}: ${d.note}`);
    readout.textContent = `${Math.min(n, Math.max(0, Math.ceil(G - 0.001)))} rings`;
  };
  const setSel = (i, announce) => {
    i = clamp(i, 0, n - 1); if (i === sel && announce !== "force") return;
    sel = i; show(i); ui();
    if (announce) live.textContent = `${YEARS[i].y}. ${YEARS[i].note}`;
    if (RM) { G = sel + 1; V = 0; draw(); ui(); } else kick();
  };

  const tick = (now) => {
    raf = 0;
    if (!visible || dead) return;
    const dt = Math.min(0.033, (now - (last_t || now)) / 1000); last_t = now;
    const T = sel + 1, K = Math.abs(T - G) > 3 ? 9 : 30, C = 2 * Math.sqrt(K) * 1.05;
    V += (K * (T - G) - C * V) * dt; G += V * dt;
    G = clamp(G, 0.0001, n);
    draw(); ui();
    if (Math.abs(T - G) > 0.0015 || Math.abs(V) > 0.002) raf = requestAnimationFrame(tick);
    else { G = T; V = 0; draw(); ui(); }
  };
  function kick() { if (!raf && visible && !RM && !dead && !document.hidden) { last_t = 0; raf = requestAnimationFrame(tick); } }

  // ring under a point (unit geometry is fixed, so this works beyond the grown edge too)
  const ringAt = (px, py) => {
    const x = px - cx, y = py - cy, r = Math.hypot(x, y) / S; let t = Math.atan2(y, x); if (t < 0) t += 6.2832;
    const j = Math.round(t / 6.2832 * M) % M;
    for (let i = 0; i < n; i++) if (r <= B[i][j]) return i;
    return r <= B[n - 1][j] * 1.1 ? n - 1 : -2;
  };
  const local = (e, el) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  on(slice, "pointerdown", (e) => { const p = local(e, slice), i = ringAt(p.x, p.y); dragging = "slice"; slice.setPointerCapture?.(e.pointerId); peek = -1; setSel(i === -2 ? n - 1 : i, true); });
  on(slice, "pointermove", (e) => {
    const p = local(e, slice), i = ringAt(p.x, p.y);
    if (dragging === "slice") { setSel(i === -2 ? n - 1 : i, false); return; }
    if (e.pointerType === "mouse") { const np = i >= 0 && i <= Math.ceil(G) - 1 && i !== sel ? i : -1; if (np !== peek) { peek = np; show(peek >= 0 ? peek : sel, peek >= 0); draw(); } }
  });
  const end = () => { if (dragging) { dragging = null; live.textContent = `${YEARS[sel].y}. ${YEARS[sel].note}`; } };
  on(slice, "pointerup", end); on(slice, "pointercancel", end);
  on(slice, "pointerleave", () => { if (peek >= 0) { peek = -1; show(sel); draw(); } });
  const trackIdx = (e) => { const p = local(e, track), w = track.clientWidth - 20; return Math.round(clamp((p.x - 10) / w, 0, 1) * (n - 1)); };
  on(track, "pointerdown", (e) => { dragging = "track"; track.setPointerCapture?.(e.pointerId); setSel(trackIdx(e), false); });
  on(track, "pointermove", (e) => { if (dragging === "track") setSel(trackIdx(e), false); });
  on(track, "pointerup", end); on(track, "pointercancel", end);
  on(track, "keydown", (e) => {
    const m = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 3, PageDown: -3 }[e.key];
    if (m !== undefined) { e.preventDefault(); setSel(sel + m, true); } else if (e.key === "Home") { e.preventDefault(); setSel(0, true); } else if (e.key === "End") { e.preventDefault(); setSel(n - 1, true); }
  });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(); });
  let roT = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(roT); roT = requestAnimationFrame(() => { resize(); ui(); }); });
  ro.observe(slice); ro.observe(track);

  resize(); show(sel); ui();
  if (!RM) { G = 0.0001; kick(); } else { G = n; draw(); ui(); }
  return () => { dead = true; offs.forEach((f) => f()); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(roT); raf = 0; };
}
