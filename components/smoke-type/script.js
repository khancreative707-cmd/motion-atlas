import { clamp, reduced } from "../../js/core.js";

// Smoke Type — each keystroke lets a wisp of smoke out of the caret, and the smoke writes the letter. Wisps are
// tracer particles advected by a divergence-free curl-noise field (velocity = (∂ψ/∂y, −∂ψ/∂x) of a drifting stream
// function ψ) plus buoyancy; each carries a target point sampled from its glyph and a spring that ramps in over
// ~0.7 s, so the smoke rises, curls, and then condenses into the letter, which sharpens out of a blur as the wisps
// arrive. Then the wisps let go and drift up and away. Deleting a letter (or sending the wish) turns the glyph back
// into smoke that rises off the line. The real <input> stays the value; the canvas only draws it.

let uid = 0;
export default function mount(root) {
  const host = root.querySelector(".ma-smoke-type");
  if (!host) return () => {};
  const field = host.querySelector("[data-st-field]"), cv = host.querySelector("[data-st-canvas]"), input = host.querySelector("[data-st-input]");
  const form = host.querySelector("[data-st-form]"), label = host.querySelector("[data-st-label]"), sent = host.querySelector("[data-st-sent]");
  const readout = host.querySelector("[data-st-readout]"), live = host.querySelector("[data-st-live]");
  const id = `st-input-${++uid}`; input.id = id; label.htmlFor = id;
  const g = cv.getContext("2d");
  const glyphCv = document.createElement("canvas"), gg = glyphCv.getContext("2d", { willReadFrequently: true });
  const RM = reduced();
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const PER = small ? 12 : 22, MAXP = small ? 420 : 900;
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 600, H = 190, dpr = 1, font = "", base = 0, padL = 24, raf = 0, last = 0, visible = true, t = 0;
  let chars = [], ps = [], prev = "";
  const cache = new Map();

  const measureSetup = () => {
    const cs = getComputedStyle(input);
    font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    padL = parseFloat(cs.paddingLeft) || 24;
    const fr = field.getBoundingClientRect(), ir = input.getBoundingClientRect();
    base = ir.top - fr.top + ir.height / 2;
    cache.clear();
  };
  const resize = () => {
    const r = field.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    measureSetup(); draw();
  };
  const xOf = (i) => { g.font = font; return padL + g.measureText(input.value.slice(0, i)).width - input.scrollLeft; };
  // sample points inside a glyph (cached per character)
  const glyphPts = (ch) => {
    if (cache.has(ch)) return cache.get(ch);
    const fs = parseFloat(getComputedStyle(input).fontSize) || 36, w = Math.ceil(fs * 1.4), h = Math.ceil(fs * 1.4);
    glyphCv.width = w; glyphCv.height = h; gg.clearRect(0, 0, w, h); gg.font = font; gg.textBaseline = "middle"; gg.fillStyle = "#fff"; gg.fillText(ch, fs * 0.1, h / 2);
    const d = gg.getImageData(0, 0, w, h).data, pts = [];
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 140) pts.push([x - fs * 0.1, y - h / 2]);
    for (let i = pts.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [pts[i], pts[j]] = [pts[j], pts[i]]; }
    cache.set(ch, pts); return pts;
  };

  /* ---------- smoke ---------- */
  const psi = (x, y) => Math.sin(x * 0.021 + t * 0.6) * Math.cos(y * 0.027 - t * 0.45) * 1.1 + Math.sin((x + y) * 0.013 - t * 0.3) * 0.8 + Math.cos(x * 0.047 - y * 0.031 + t) * 0.35;
  const curl = (x, y) => { const e = 1.5; return [(psi(x, y + e) - psi(x, y - e)) / (2 * e), -(psi(x + e, y) - psi(x - e, y)) / (2 * e)]; };
  const spawn = (x, y, tx, ty, char, mode) => {
    if (ps.length >= MAXP) ps.shift();
    ps.push({ x, y, vx: (Math.random() - 0.5) * 30, vy: -150 - Math.random() * 120, tx, ty, char, mode, age: 0, life: 1, trail: [], seed: Math.random() * 100 });
  };
  const emitFor = (c) => {
    const pts = glyphPts(c.ch); if (!pts.length) return;
    const n = Math.min(PER, pts.length), cx = xOf(c.i), sy = H - 16;
    for (let k = 0; k < n; k++) { const p = pts[(k * 7) % pts.length]; spawn(cx + (Math.random() - 0.5) * 8, sy + Math.random() * 6, p[0], p[1], c, "write"); }
  };
  const dissolve = (ch, x) => {
    const pts = glyphPts(ch); const n = Math.min(PER, pts.length);
    for (let k = 0; k < n; k++) { const p = pts[(k * 5) % pts.length]; const q = { x: x + p[0], y: base + p[1] }; spawn(q.x, q.y, 0, 0, null, "rise"); ps[ps.length - 1].vy = -20 - Math.random() * 30; ps[ps.length - 1].age = 0.2; }
  };

  const physics = (dt) => {
    t += dt;
    for (const c of chars) c.age += dt;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i]; p.age += dt;
      const [ux, uy] = curl(p.x + p.seed, p.y);
      let ax = ux * 12000 - p.vx * 1.7, ay = uy * 9000 - (p.mode === "write" ? 300 : 120) - p.vy * 1.7;     // advect toward the curl flow + buoyancy, with drag
      if (p.mode === "write") {
        const k = clamp((p.age - 0.42) / 0.6, 0, 1) ** 2;
        if (p.age > 1.45) { p.mode = "rise"; }
        else {
          const cx = xOf(p.char.i) + p.tx, cy = base + p.ty;
          ax = ax * (1 - k) + ((cx - p.x) * 160 - p.vx * 18) * k; ay = ay * (1 - k) + ((cy - p.y) * 160 - p.vy * 18) * k;
        }
      } else p.life -= dt * 0.75;
      p.vx += ax * dt; p.vy += ay * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.trail.push(p.x, p.y); if (p.trail.length > 36) p.trail.splice(0, 2);
      if (p.life <= 0 || p.y < -30) ps.splice(i, 1);
    }
  };

  /* ---------- draw ---------- */
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const plain = input.classList.contains("is-plain");
    // smoke trails
    g.lineCap = "round"; g.lineJoin = "round";
    for (const p of ps) {
      const tr = p.trail; if (tr.length < 4) continue;
      const a = clamp(p.life, 0, 1) * clamp(p.age * 5, 0, 1) * (p.mode === "write" ? 1 : 0.8);
      g.beginPath(); g.moveTo(tr[0], tr[1]); for (let k = 2; k < tr.length; k += 2) g.lineTo(tr[k], tr[k + 1]);
      g.strokeStyle = `rgba(214,212,202,${(a * 0.045).toFixed(3)})`; g.lineWidth = 5 + p.age * 12; g.stroke();   // soft body
      g.strokeStyle = `rgba(236,234,226,${(a * 0.2).toFixed(3)})`; g.lineWidth = 0.9 + p.age * 0.8; g.stroke();   // bright filament
    }
    // letters condense out of the smoke: blur and transparency fall as the wisps arrive
    if (!plain) {
      g.font = font; g.textBaseline = "middle";
      for (const c of chars) {
        const k = RM ? 1 : clamp((c.age - 0.8) / 0.55, 0, 1);
        if (k <= 0) continue;
        const x = xOf(c.i);
        g.shadowColor = `rgba(242,241,234,${0.5 * (1 - k)})`; g.shadowBlur = 14 * (1 - k);
        g.fillStyle = `rgba(242,241,234,${(k * 0.96).toFixed(3)})`; g.fillText(c.ch, x, base + (1 - k) * 4);
      }
      g.shadowBlur = 0;
    }
    field.classList.toggle("is-smoking", ps.length > 0);
    readout.textContent = `${ps.length} wisp${ps.length === 1 ? "" : "s"} · ${ps.length ? "drifting" : "still air"}`;
  };

  /* ---------- loop ---------- */
  const tick = (now) => {
    raf = 0; if (!visible || document.hidden) return;
    const dt = Math.min(0.04, (now - (last || now)) / 1000); last = now;
    const n = Math.max(1, Math.ceil(dt / (1 / 90))); for (let i = 0; i < n; i++) physics(dt / n);
    draw();
    if (ps.length || chars.some((c) => c.age < 1.4)) raf = requestAnimationFrame(tick); else last = 0;
  };
  const kick = () => { if (RM) { draw(); return; } if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  /* ---------- sync the canvas with the real input ---------- */
  const sync = () => {
    const v = input.value;
    input.classList.toggle("is-plain", input.scrollWidth > input.clientWidth + 1);
    let a = 0; while (a < v.length && a < prev.length && v[a] === prev[a]) a++;
    let b = 0; while (b < v.length - a && b < prev.length - a && v[v.length - 1 - b] === prev[prev.length - 1 - b]) b++;
    const removed = prev.slice(a, prev.length - b), added = v.slice(a, v.length - b);
    // removed letters go up in smoke from where they stood
    if (removed && !RM) { g.font = font; let x = padL + g.measureText(prev.slice(0, a)).width; for (const ch of removed) { if (ch.trim()) dissolve(ch, x); x += g.measureText(ch).width; } }
    const kept = chars.filter((c) => c.i < a || c.i >= prev.length - b);
    kept.forEach((c) => { if (c.i >= prev.length - b) c.i += added.length - removed.length; });
    const fresh = [...added].map((ch, k) => ({ ch, i: a + k, age: 0 }));
    chars = [...kept, ...fresh].sort((p, q) => p.i - q.i);
    if (!RM) for (const c of fresh) if (c.ch.trim()) emitFor(c);
    prev = v; kick();
  };
  on(input, "input", sync);
  on(input, "scroll", () => draw());
  on(form, "submit", (e) => {
    e.preventDefault();
    const v = input.value.trim(); if (!v) { live.textContent = "Type a wish first."; input.focus(); return; }
    const li = document.createElement("li"); li.textContent = v; sent.prepend(li); while (sent.children.length > 3) sent.lastChild.remove();
    input.value = ""; sync();
    live.textContent = `Wish sent: ${v}.`;
    input.focus({ preventScroll: true });
  });

  const ro = new ResizeObserver(resize); ro.observe(field);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(field);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  let dead = false;
  document.fonts?.ready?.then(() => { if (!dead) { measureSetup(); draw(); } });
  resize();
  prev = input.value; chars = [...prev].map((ch, i) => ({ ch, i, age: 2 }));

  return () => { dead = true; offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); stop(); input.classList.remove("is-plain"); field.classList.remove("is-smoking"); };
}
