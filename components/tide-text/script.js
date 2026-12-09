import { clamp, reduced } from "../../js/core.js";

// Floating Type — a headline whose letters float on a water line simulated as a 1D wave equation.
// Taps drop a stone (the one lime thing), ripples travel and reflect, scroll velocity builds swell,
// each letter is a buoyant body that bobs, tilts with the local slope and splashes when it falls back in.

const PRESETS = {
  "404": { text: "lost at sea.", italic: "at,sea.", eyebrow: "Error 404 · page not found", body: "The page you wanted drifted off. Tap the water while you wait — the letters don’t mind.", cta: "Back to shore" },
  hero: { text: "make waves.", italic: "waves.", eyebrow: "Landing · hero headline", body: "A headline that rides the scroll: the faster the page moves, the higher the swell. Calm again when you stop.", cta: "Start a project" },
};
const STATES = ["glassy", "rippled", "smooth", "slight", "moderate", "rough", "very rough"];

export default function mount(root) {
  const host = root.querySelector(".ma-tide-text");
  if (!host) return () => {};
  const sea = host.querySelector("[data-tt-sea]");
  const canvas = host.querySelector(".tt-canvas");
  const word = host.querySelector("[data-tt-word]");
  const readout = host.querySelector("[data-tt-readout]");
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  /* ---------- colours follow the theme ---------- */
  let ink = "#f2f1ea", paper = "#131311", lime = "#d0ff41";
  const readColors = () => {
    const cs = getComputedStyle(host);
    ink = cs.getPropertyValue("--ma-fg").trim() || ink;
    paper = cs.getPropertyValue("--ma-canvas").trim() || paper;
    lime = cs.getPropertyValue("--ma-signal").trim() || lime;
  };
  readColors();
  const mo = new MutationObserver(() => { readColors(); if (RM || sleeping) draw(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });

  /* ---------- letters ---------- */
  let letters = [];
  const build = (text, italic) => {
    const it = (italic || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    word.textContent = "";
    word.setAttribute("aria-label", text);
    const frag = document.createDocumentFragment();
    letters = [];
    text.split(" ").forEach((w, wi, arr) => {
      const isIt = it.includes(w.toLowerCase());
      for (const ch of w) {
        const s = document.createElement("span");
        s.className = "tt-ch" + (isIt ? " is-it" : "");
        s.textContent = ch; s.setAttribute("aria-hidden", "true");
        frag.append(s);
        letters.push({ el: s, cx: 0, w: 0, y: 0, vy: 0, r: 0, vr: 0, air: false });
      }
      if (wi < arr.length - 1) { const sp = document.createElement("span"); sp.className = "tt-sp"; sp.setAttribute("aria-hidden", "true"); frag.append(sp); }
    });
    word.append(frag);
  };

  /* ---------- water ---------- */
  let W = 0, H = 0, dpr = 1, N = 0, dx = 6, baseY = 0, h = new Float32Array(0), v = new Float32Array(0);
  let glyph = 100;
  const layout = () => {
    const r = sea.getBoundingClientRect();
    W = r.width; H = r.height;
    if (!W || !H) return;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const n = clamp(Math.round(W / 6), 60, 200);
    if (n !== N) { N = n; h = new Float32Array(N); v = new Float32Array(N); }
    dx = W / (N - 1);
    glyph = parseFloat(getComputedStyle(word).fontSize) || 100;
    baseY = Math.round(H * (W < 560 ? 0.42 : 0.47));
    // sit the line box so roughly a fifth of each glyph rides under the surface
    word.style.top = `${baseY - glyph * 0.86}px`;
    for (const L of letters) {
      L.el.style.transform = "";
    }
    const wr = sea.getBoundingClientRect();
    for (const L of letters) { const b = L.el.getBoundingClientRect(); L.cx = b.left - wr.left + b.width / 2; L.w = b.width; }
  };

  // analytic ambient swell + simulated displacement, positive = down
  let t = 0, swell = 0, swellPhase = 0;
  const ambient = (x) => 2.6 * Math.sin(x * 0.012 + t * 0.85) + 1.4 * Math.sin(x * 0.027 - t * 1.25) + swell * Math.sin(x * 0.016 - swellPhase);
  const sampleH = (x) => {
    const f = clamp(x / dx, 0, N - 1.001), i = Math.floor(f), u = f - i;
    return h[i] * (1 - u) + h[i + 1] * u;
  };
  const surf = (x) => baseY + sampleH(x) + ambient(x);
  const impulse = (x, amount, sigma = 2.2) => {
    const c = x / dx, r = Math.ceil(sigma * 3);
    for (let i = Math.max(0, Math.floor(c - r)); i <= Math.min(N - 1, Math.ceil(c + r)); i++) v[i] += amount * Math.exp(-((i - c) ** 2) / (2 * sigma * sigma));
  };

  /* ---------- drops & droplets ---------- */
  const drops = [];   // the lime stone
  const marks = [];   // lime impact marks (dot + ring)
  const spray = [];   // ink droplets
  const MAX_SPRAY = 36;
  const dropAt = (x, y) => {
    if (drops.length > 4) drops.shift();
    const y0 = Math.min(y, baseY - 70);
    drops.push({ x, y: y0, vy: y < baseY - 70 ? 0 : -60, h0: baseY - y0 });
  };
  const splash = (x, power, n) => {
    for (let k = 0; k < n && spray.length < MAX_SPRAY; k++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
      const sp = power * (0.45 + Math.random() * 0.6);
      spray.push({ x: x + (Math.random() - 0.5) * 8, y: surf(x) - 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 1 + Math.random() * 1.8 });
    }
  };

  /* ---------- simulation ---------- */
  const K = 0.24, DAMP = 0.988, FLAT = 0.0016;
  const stepWater = () => {
    const n = N;
    for (let s = 0; s < 3; s++) {
      for (let i = 0; i < n; i++) {
        const l = h[i > 0 ? i - 1 : 1], r = h[i < n - 1 ? i + 1 : n - 2]; // reflective ends
        v[i] += K * (l + r - 2 * h[i]) - FLAT * h[i];
      }
      for (let i = 0; i < n; i++) { v[i] *= DAMP; h[i] += v[i]; }
    }
  };
  const step = (dt) => {
    t += dt;
    // scroll swell: decays, phase travels
    swell *= Math.exp(-1.1 * dt); swellPhase += dt * (1.6 + swell * 0.05);
    stepWater();
    const G = 1500;
    for (let k = drops.length - 1; k >= 0; k--) {
      const d = drops[k];
      d.vy += G * dt; d.y += d.vy * dt;
      if (d.y >= surf(d.x)) {
        const power = clamp(d.vy, 150, 1400);
        impulse(d.x, power * 0.009, 2.4);
        marks.push({ x: d.x, age: 0 });
        if (marks.length > 5) marks.shift();
        if (power > 520) splash(d.x, power * 0.42, Math.round(power / 70));
        // nearby letters get shoved by the blast
        for (const L of letters) {
          const dist = Math.abs(L.cx - d.x);
          if (dist < glyph * 0.9) { const f = 1 - dist / (glyph * 0.9); L.vy -= power * 0.32 * f; L.vr += (L.cx > d.x ? 1 : -1) * power * 0.004 * f; }
        }
        drops.splice(k, 1);
      }
    }
    for (const m of marks) m.age += dt;
    while (marks.length && marks[0].age > 1.4) marks.shift();
    for (let k = spray.length - 1; k >= 0; k--) {
      const p = spray[k];
      p.vy += G * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.vy > 0 && p.y >= surf(p.x)) { impulse(p.x, p.vy * 0.0016 * p.r, 1.2); spray.splice(k, 1); }
      else if (p.x < -10 || p.x > W + 10) spray.splice(k, 1);
    }
    // buoyant letters: spring toward the local surface, tilt with the local slope
    const half = Math.max(6, glyph * 0.18);
    for (const L of letters) {
      const s = surf(L.cx) - baseY;
      const slope = (surf(L.cx + half) - surf(L.cx - half)) / (2 * half);
      const sub = L.y - s; // > 0 below the surface
      const inWater = sub > -2;
      if (inWater) {
        if (L.air && L.vy > 260) { impulse(L.cx, L.vy * 0.006, 2); if (L.vy > 420) splash(L.cx, L.vy * 0.35, 4); }
        L.air = false;
        // buoyancy is bounded: once fully under, it can't push any harder
        L.vy += (-Math.min(sub, glyph * 0.14) * 150 - L.vy * 7.5) * dt;
        L.vr += ((Math.atan(slope) * 0.95 - L.r) * 120 - L.vr * 9) * dt;
      } else {
        L.air = true;
        L.vy += G * 0.9 * dt;
        L.vr *= Math.exp(-0.4 * dt);
      }
      L.y += L.vy * dt; L.r += L.vr * dt;
      L.y = clamp(L.y, -H * 0.6, H * 0.4); L.r = clamp(L.r, -1.4, 1.4);
    }
  };

  /* ---------- drawing: an engraving, ink on paper ---------- */
  const LINES = 15;
  const draw = () => {
    if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const step = Math.max(4, dx);
    const ys = [];
    for (let x = -step; x <= W + step; x += step) ys.push([x, surf(x)]);
    // body of water veils the submerged part of each letter
    ctx.beginPath();
    ctx.moveTo(-step, H);
    for (const [x, y] of ys) ctx.lineTo(x, y);
    ctx.lineTo(W + step, H); ctx.closePath();
    ctx.globalAlpha = 0.84; ctx.fillStyle = paper; ctx.fill(); ctx.globalAlpha = 1;
    // hatching: lines that echo the surface and calm down with depth
    ctx.strokeStyle = ink; ctx.lineWidth = 1;
    for (let d = 1; d <= LINES; d++) {
      const depth = d * (d < 6 ? 7 : 9 + (d - 6) * 1.2);
      const k = Math.exp(-d * 0.2);
      ctx.globalAlpha = 0.34 * Math.exp(-d * 0.16);
      ctx.setLineDash(d % 3 === 0 ? [2, 5] : d % 2 ? [26 + d * 3, 8 + d] : [60, 6 + d]);
      ctx.lineDashOffset = -t * (6 + d) * (d % 2 ? 1 : -1);
      ctx.beginPath();
      ys.forEach(([x, y], i) => { const yy = baseY + (y - baseY) * k + depth; i ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); });
      ctx.stroke();
    }
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    // the surface
    ctx.beginPath();
    ys.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineWidth = 1.6; ctx.strokeStyle = ink; ctx.stroke();
    // lime: only where the stone fell
    for (const m of marks) {
      const a = Math.max(0, 1 - m.age / 1.4), y = surf(m.x);
      ctx.globalAlpha = a * 0.9; ctx.strokeStyle = lime; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(m.x, y, 6 + m.age * 70, 2 + m.age * 9, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = a; ctx.fillStyle = lime; ctx.beginPath(); ctx.arc(m.x, y - 1, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const d of drops) {
      ctx.fillStyle = lime; ctx.beginPath(); ctx.arc(d.x, d.y, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#171714"; ctx.globalAlpha = 0.5; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
    }
    ctx.fillStyle = ink;
    for (const p of spray) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
    // letters
    for (const L of letters) L.el.style.transform = `translate3d(0, ${L.y.toFixed(2)}px, 0) rotate(${L.r.toFixed(4)}rad)`;
  };

  const energy = () => { let e = 0; for (let i = 0; i < N; i += 2) e = Math.max(e, Math.abs(h[i])); return e + swell * 0.5; };
  let lastState = -1, readTick = 0;
  const updateReadout = () => {
    if (!readout || ++readTick % 12) return;
    const st = clamp(1 + Math.floor(energy() / 5), 1, 6);
    if (st !== lastState) { lastState = st; readout.textContent = `sea state ${st} · ${STATES[st]}`; }
  };

  /* ---------- loop: pauses offscreen & on hidden tabs; the ambient tide keeps it alive while visible ---------- */
  let raf = 0, last = 0, visible = true, sleeping = false;
  const frame = (now) => {
    raf = 0;
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016); last = now;
    step(dt); draw(); updateReadout();
    if (visible && !document.hidden) raf = requestAnimationFrame(frame); else sleeping = true;
  };
  const wake = () => { if (RM || raf || !visible || document.hidden) return; sleeping = false; last = performance.now(); raf = requestAnimationFrame(frame); };
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) wake(); });

  /* ---------- input ---------- */
  let calmTimer = 0, introTimer = 0, disposed = false;
  const local = (e) => { const r = sea.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  on(sea, "pointerdown", (e) => {
    if (e.target.closest("a,button")) return;
    const p = local(e);
    if (RM) {
      // calm version: a single lime mark that fades, no waves
      marks.length = 0; marks.push({ x: p.x, age: 0.5 }); draw();
      clearTimeout(calmTimer); calmTimer = setTimeout(() => { marks.length = 0; draw(); }, 700);
      return;
    }
    dropAt(p.x, p.y);
    wake();
  });
  // trailing a finger/cursor through the surface leaves a small wake
  let lastP = null;
  on(sea, "pointermove", (e) => {
    if (RM) return;
    const p = local(e);
    if (lastP) {
      const s = surf(p.x);
      if (Math.abs(p.y - s) < 16) impulse(p.x, clamp((p.y - lastP.y) * 0.25 + Math.abs(p.x - lastP.x) * 0.04, -3, 3), 1.6);
    }
    lastP = p;
  });
  on(sea, "pointerleave", () => { lastP = null; });
  // scroll velocity → swell (page scroll on phones, wheel over the stage on desktop)
  let lastScroll = window.scrollY;
  const addSwell = (d) => { if (RM) return; swell = clamp(swell + Math.abs(d) * 0.03, 0, 18); wake(); };
  on(window, "scroll", () => { const y = window.scrollY; addSwell(y - lastScroll); lastScroll = y; }, { passive: true });
  on(host, "wheel", (e) => addSwell(e.deltaY * 0.5), { passive: true });

  // presets
  const eyebrow = host.querySelector("[data-tt-eyebrow]"), body = host.querySelector("[data-tt-body]"), ctaL = host.querySelector("[data-tt-cta-label]");
  const cta = host.querySelector("[data-tt-cta]");
  if (cta) on(cta, "click", (e) => { e.preventDefault(); if (!RM) { dropAt(W * 0.5, 0); wake(); } });
  const setPreset = (key) => {
    const P = PRESETS[key]; if (!P) return;
    host.dataset.preset = key;
    host.querySelectorAll("[data-tt-preset]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.ttPreset === key)));
    eyebrow.textContent = P.eyebrow; body.textContent = P.body; ctaL.textContent = P.cta;
    build(P.text, P.italic); layout();
    if (!RM) {
      // new letters surface from the deep, one after another
      letters.forEach((L, i) => { L.y = glyph * 0.9 + i * 6; L.vy = -40 - i * 4; L.r = (i % 2 ? 1 : -1) * 0.3; });
      impulse(W / 2, 6, 10);
      wake();
    } else draw();
  };
  host.querySelectorAll("[data-tt-preset]").forEach((b) => on(b, "click", () => setPreset(b.dataset.ttPreset)));

  /* ---------- init ---------- */
  const initial = PRESETS[host.dataset.preset] ? host.dataset.preset : "404";
  const original = word.textContent;
  build(word.textContent.trim(), word.dataset.italic || PRESETS[initial].italic);
  const ro = new ResizeObserver(() => { layout(); draw(); });
  ro.observe(sea);
  layout();
  if (!RM) {
    letters.forEach((L, i) => { L.y = glyph * 0.7 + i * 7; L.vy = -30; L.r = (i % 2 ? 1 : -1) * 0.25; });
    // a little weather to arrive in
    introTimer = setTimeout(() => { if (!disposed && W) { dropAt(W * 0.62, 0); wake(); } }, 650);
  } else {
    // calm: freeze a gentle swell so the type still floats at an angle
    t = 2.1; for (const L of letters) { const half = glyph * 0.18; L.y = surf(L.cx) - baseY; L.r = Math.atan((surf(L.cx + half) - surf(L.cx - half)) / (2 * half)) * 0.9; }
  }
  draw();
  wake();

  return () => {
    disposed = true;
    cancelAnimationFrame(raf); raf = 0; clearTimeout(calmTimer); clearTimeout(introTimer);
    io.disconnect(); ro.disconnect(); mo.disconnect();
    offs.forEach((f) => f());
    word.textContent = original; word.removeAttribute("aria-label"); word.style.top = "";
  };
}
