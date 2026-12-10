import { clamp, reduced } from "../../js/core.js";

// Dandelion Dismiss — blow the clock, lose the notification.
// Wind field: every fast pointer move deposits a Gaussian gust u(x) = v·exp(−|x−p|²/σ²) that decays in ~0.35 s; the
// field at a point is the sum of live gusts. Head: seeds sit on a Fibonacci sphere (projected, depth → alpha/size); the
// stem is a damped rotational spring driven by the wind at the head. A seed detaches when the wind it feels exceeds
// its own attachment strength (random 260–900 px/s, outer-facing seeds slightly weaker). Loose seeds are pappus
// parachutes: drag-dominated, so velocity relaxes to wind + OU turbulence (τ ≈ 0.4 s) with a slow terminal sink and a
// faint thermal lift; they tilt into their motion. When ≥ 82% are gone the rest let go and the card leaves.

const NOTES = [
  { kind: "Trial · reminder", title: "Your trial ends in <em>three days.</em>", body: "Nothing happens if you do nothing. We just thought you'd like to know." },
  { kind: "Tip · editor", title: "Press <em>/</em> to search anything.", body: "Files, people, that one comment from March. It's all a slash away." },
  { kind: "What's new · 2.0", title: "Dark mode now <em>follows the sun.</em>", body: "It switches at sunset where you are. Your eyes will not write to thank us, but they'll know." },
];
const GONE = 0.82;
let UID = 0;

export default function mount(root) {
  const host = root.querySelector(".ma-dandelion-dismiss");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const cv = q("[data-dd-canvas]"), card = q("[data-dd-card]"), headEl = q("[data-dd-head]"), blowBtn = q("[data-dd-blow]"), resetBtn = q("[data-dd-reset]");
  const kindEl = q("[data-dd-kind]"), titleEl = q("[data-dd-title]"), bodyEl = q("[data-dd-body]"), posEl = q("[data-dd-pos]"), readout = q("[data-dd-readout]"), live = q("[data-dd-live]");
  const ctx = cv.getContext("2d");
  if (!ctx) return () => {};
  const RM = reduced();
  const offs = [], timers = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const tid = `dd-${++UID}-t`; titleEl.id = tid; card.setAttribute("aria-labelledby", tid);

  let W = 0, H = 0, dpr = 1, fg = "#f2f1ea", hx = 0, hy = 0, R = 60, baseX = 0, baseY = 0, k = 1;
  let seeds = [], gusts = [], note = 0, going = false, grow = 1, sway = 0, swayV = 0, clock = 0, aloft = 0;
  let raf = 0, last = 0, visible = true, dead = false, lastP = null;

  const makeHead = () => {
    const n = W < 520 ? 72 : 120; seeds = [];
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), t = i * ga;
      const x = Math.cos(t) * r, z = Math.sin(t) * r;
      seeds.push({ ux: x, uy: -y, uz: z, hold: 260 + Math.random() * 640 - (z > 0 ? 60 : 0), free: false, x: 0, y: 0, vx: 0, vy: 0, nx: 0, ny: 0, a: 0, life: 0, sz: 0.85 + Math.random() * 0.3 });
    }
    seeds.sort((a, b) => a.uz - b.uz); // back to front
    grow = RM ? 1 : 0; sway = 0; swayV = 0;
  };
  const windAt = (x, y) => {
    let wx = 0, wy = 0;
    for (const g of gusts) { const dx = x - g.x, dy = y - g.y, e = Math.exp(-(dx * dx + dy * dy) / (g.s * g.s)) * g.life; wx += g.vx * e; wy += g.vy * e; }
    return [wx, wy];
  };
  const seedPos = (s) => { // attached position (head sways about the stem base)
    const ang = sway, c = Math.cos(ang), sn = Math.sin(ang);
    const cx = baseX + (hx - baseX) * c - (hy - baseY) * sn, cy = baseY + (hx - baseX) * sn + (hy - baseY) * c;
    const g = grow, rr = R * (0.25 + 0.75 * g);
    return [cx + (s.ux * c - s.uy * sn) * rr, cy + (s.ux * sn + s.uy * c) * rr, cx, cy];
  };

  const step = (dt) => {
    clock += dt;
    for (const g of gusts) g.life -= dt / 0.35; gusts = gusts.filter((g) => g.life > 0);
    if (grow < 1) { grow = Math.min(1, grow + dt / 0.9); measure(); }
    const [hw] = windAt(hx, hy);
    swayV += (-60 * sway - 5 * swayV + clamp(hw * 0.012, -6, 6)) * dt; sway += swayV * dt; sway = clamp(sway, -0.45, 0.45);
    let attached = 0; aloft = 0;
    for (const s of seeds) {
      if (!s.free) {
        const [x, y] = seedPos(s); s.x = x; s.y = y;
        const [wx, wy] = windAt(x, y), w = Math.hypot(wx, wy);
        if (w * (0.75 + 0.25 * (s.uz + 1)) > s.hold && grow > 0.9) { s.free = true; s.vx = wx * (0.2 + Math.random() * 0.6) + (Math.random() - 0.5) * 220; s.vy = wy * (0.2 + Math.random() * 0.6) + (Math.random() - 0.5) * 220; s.life = 0; s.tx = (Math.random() - 0.5) * 120; s.ty = (Math.random() - 0.5) * 120; s.cd = 0.9 + Math.random() * 2.6; }
        else { attached++; continue; }
      }
      s.life += dt;
      // OU turbulence
      s.tx += -s.tx * dt / 0.4 + (Math.random() - 0.5) * Math.sqrt(dt) * 520; s.ty += -s.ty * dt / 0.4 + (Math.random() - 0.5) * Math.sqrt(dt) * 420;
      const [wx, wy] = windAt(s.x, s.y);
      const ax = (wx * 0.45 + 22 + s.tx - s.vx) * s.cd, ay = (wy * 0.45 + 14 - 10 * Math.sin(clock * 0.7 + s.ux * 3) + s.ty - s.vy) * s.cd;
      s.vx += ax * dt; s.vy += ay * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      s.a += (clamp(s.vx * 0.004, -0.8, 0.8) - s.a) * dt * 4;
      if (s.x > -30 && s.x < W + 30 && s.y > -30 && s.y < H + 30 && s.life < 9) aloft++;
    }
    const gone = 1 - attached / seeds.length;
    if (!going && gone >= GONE) dismiss();
    readout.textContent = `${attached} seeds · ${aloft} aloft`;
    return gusts.length || aloft || Math.abs(swayV) > 0.01 || Math.abs(sway) > 0.002 || grow < 1;
  };

  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = fg; ctx.fillStyle = fg; ctx.lineCap = "round";
    // stem
    const c = Math.cos(sway), sn = Math.sin(sway);
    const cx = baseX + (hx - baseX) * c - (hy - baseY) * sn, cy = baseY + (hx - baseX) * sn + (hy - baseY) * c;
    ctx.globalAlpha = 0.85; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.quadraticCurveTo(baseX + (cx - baseX) * 0.3, baseY - (baseY - cy) * 0.55, cx, cy); ctx.stroke();
    // attached: stalks then pappi
    ctx.lineWidth = 0.7 * k;
    ctx.beginPath();
    for (const s of seeds) { if (s.free) continue; const al = 0.25 + 0.3 * (s.uz + 1) / 2; void al; const px = s.x, py = s.y; ctx.moveTo(cx + (px - cx) * 0.18, cy + (py - cy) * 0.18); ctx.lineTo(px, py); }
    ctx.globalAlpha = 0.32; ctx.stroke();
    for (const s of seeds) if (!s.free) pappus(s.x, s.y, Math.atan2(s.y - cy, s.x - cx), 0.35 + 0.5 * (s.uz + 1) / 2, s.sz * (0.8 + 0.2 * grow));
    // receptacle
    ctx.globalAlpha = 1; ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.arc(cx, cy, 4.2 * k, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = "#171714"; ctx.lineWidth = 1; ctx.stroke(); ctx.strokeStyle = fg; ctx.fillStyle = fg;
    // free seeds: achene below, beak, umbrella above (pointing against their fall)
    for (const s of seeds) {
      if (!s.free || s.life > 9) continue;
      const fade = clamp(1 - (s.life - 6.5) / 2.5, 0, 1); if (fade <= 0) continue;
      const up = -Math.PI / 2 + s.a;
      ctx.globalAlpha = 0.7 * fade; ctx.lineWidth = 0.7 * k;
      const bx = s.x - Math.cos(up) * 9 * k, by = s.y - Math.sin(up) * 9 * k;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(s.x, s.y); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(bx - Math.cos(up) * 2 * k, by - Math.sin(up) * 2 * k, 1.1 * k, 2.3 * k, up + Math.PI / 2, 0, 6.2832); ctx.fill();
      pappus(s.x, s.y, up, 0.85 * fade, s.sz);
    }
    ctx.globalAlpha = 1;
  };
  const pappus = (x, y, dir, alpha, sz) => {
    const L = 7 * k * sz; ctx.globalAlpha = alpha; ctx.lineWidth = 0.6 * k; ctx.beginPath();
    for (let f = -3; f <= 3; f++) { const a = dir + f * 0.36; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); }
    ctx.stroke();
  };

  const tick = (now) => {
    raf = 0;
    if (!visible || dead) return;
    const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now;
    const more = step(dt); draw();
    if (more) raf = requestAnimationFrame(tick);
  };
  function kick() { if (!raf && visible && !RM && !dead && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } }

  // ---------- notifications ----------
  const show = (i, focus) => {
    const d = NOTES[i];
    kindEl.textContent = d.kind; titleEl.innerHTML = d.title; bodyEl.textContent = d.body; posEl.textContent = `${i + 1} / ${NOTES.length}`;
    card.hidden = false; card.classList.remove("is-going"); card.classList.remove("is-coming"); void card.offsetWidth; card.classList.add("is-coming");
    resetBtn.hidden = true; going = false;
    measure(); makeHead();
    if (RM) { place(); draw(); } else kick();
    if (focus) blowBtn.focus({ preventScroll: true });
  };
  function dismiss() {
    going = true;
    for (const s of seeds) if (!s.free) { s.free = true; s.vx = 40 + Math.random() * 200; s.vy = -20 - Math.random() * 140; s.life = 0; s.tx = (Math.random() - 0.5) * 120; s.ty = (Math.random() - 0.5) * 120; s.cd = 0.9 + Math.random() * 2.6; }
    card.classList.add("is-going");
    const next = note + 1;
    live.textContent = next < NOTES.length ? `Dismissed. Next: ${NOTES[next].kind}.` : "Dismissed. That was the last one.";
    timers.push(setTimeout(() => {
      if (dead) return;
      note = next;
      if (note < NOTES.length) show(note, host.contains(document.activeElement));
      else { card.hidden = true; posEl.textContent = `0 / ${NOTES.length}`; resetBtn.hidden = false; if (host.contains(document.activeElement) || document.activeElement === document.body) resetBtn.focus({ preventScroll: true }); }
    }, RM ? 250 : 1100));
    if (RM) { seeds = []; draw(); readout.textContent = "0 seeds · 0 aloft"; }
  }
  const puff = () => {
    if (going) return;
    if (RM) { dismiss(); return; }
    const sx = hx - R * 2.2, sy = hy + R * 0.9;
    for (let i = 0; i < 6; i++) timers.push(setTimeout(() => { if (dead) return; const t = i / 5; gusts.push({ x: sx + (hx - sx) * t * 1.4, y: sy + (hy - sy) * t * 1.4, vx: 900, vy: -300, s: R * 1.3, life: 1 }); kick(); }, i * 60));
  };

  // ---------- input ----------
  on(host, "pointermove", (e) => {
    if (RM || going) return;
    const r = host.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, t = performance.now();
    if (lastP) {
      const dtp = Math.max(8, t - lastP.t) / 1000, vx = (x - lastP.x) / dtp, vy = (y - lastP.y) / dtp, sp = Math.hypot(vx, vy);
      if (sp > 120 && Math.hypot(x - hx, y - hy) < R * 3) { gusts.push({ x, y, vx: clamp(vx, -2600, 2600), vy: clamp(vy, -2600, 2600), s: R * 0.7, life: 1 }); if (gusts.length > 14) gusts.shift(); kick(); }
    }
    lastP = { x, y, t };
  });
  on(host, "pointerleave", () => { lastP = null; });
  on(host, "pointerdown", (e) => { const r = host.getBoundingClientRect(); lastP = { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() }; });
  on(blowBtn, "click", puff);
  on(resetBtn, "click", () => { note = 0; show(0, true); live.textContent = "They grew back."; });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(); });
  function measure() {
    const r = host.getBoundingClientRect(), h = headEl.getBoundingClientRect();
    if (!card.hidden && h.width > 2) {
      R = clamp(Math.min(h.width, h.height) * 0.3, 38, 66); k = clamp(R / 60, 0.75, 1.1);
      hx = h.left - r.left + h.width / 2; hy = h.top - r.top + R + 10; baseX = hx + R * 0.15; baseY = h.bottom - r.top - 4;
    }
  }
  const place = () => { for (const s of seeds) if (!s.free) { const [x, y] = seedPos(s); s.x = x; s.y = y; } };
  const resize = () => {
    const r = host.getBoundingClientRect(); if (r.width < 2) return;
    const changed = Math.abs(r.width - W) > 1;
    W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    fg = getComputedStyle(host).color || fg;
    measure(); if (changed && !going && seeds.length && seeds.length !== (W < 520 ? 72 : 120)) { makeHead(); grow = 1; }
    place(); draw(); kick();
  };
  let roT = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(roT); roT = requestAnimationFrame(resize); });
  ro.observe(host);

  const r0 = host.getBoundingClientRect(); W = r0.width; H = r0.height;
  measure(); makeHead(); grow = 1; resize();
  if (!RM) { sway = -0.12; kick(); }
  return () => { dead = true; offs.forEach((f) => f()); timers.forEach(clearTimeout); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(roT); raf = 0; };
}
