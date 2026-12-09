// Sewn Reveal — onboarding progress sewn onto a linen patch.
// A needle runs a real running stitch (over / under / over) from step to step and ties a cross-stitch at
// each node; the thread trailing from its eye is a verlet rope with slack. Drag the loose end: past a
// tension threshold the thread pulls the needle back out and unpicks one stitch at a time (a knot holds
// harder than a stitch). Reduced motion: stitches appear in place, no needle travel.
import { reduced, loopWhileVisible, clamp } from "../../js/core.js";

const SVGNS = "http://www.w3.org/2000/svg";
const STITCH = 10, GAP = 6, OVER = 0.68;      // px over the cloth, px under, share of a cycle spent over
const ROPE_N = 24, ROPE_SEG = 6;             // trailing thread: 23 × 6px
const NEEDLE = 60;                           // tip → eye
const PULL_STITCH = 34, PULL_KNOT = 74;      // px of stretch needed to unpick a stitch / slip the knot
const SPEED = 15;                            // stitches per second
const pad2 = (n) => String(n).padStart(2, "0");
const lerpP = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export default function mount(root) {
  const host = root.querySelector(".ma-thread-stitch");
  if (!host) return () => {};
  const patch = host.querySelector(".ts-patch");
  const svg = host.querySelector(".ts-svg");
  const $ = (s) => host.querySelector(s);
  const chalk = $(".ts-chalk"), holes = $(".ts-holes"), stSh = $(".ts-st-shadow"), st = $(".ts-st"), stHi = $(".ts-st-hi");
  const ropeSh = $(".ts-rope-shadow"), ropeMain = $(".ts-rope-main"), needle = $(".ts-needle"), knot = $(".ts-knot");
  const tail = $(".ts-tail"), nextBtn = $("[data-ts-next]"), nextLabel = $("[data-ts-next-label]");
  const bigEl = $("[data-ts-big]");
  const readEl = $("[data-ts-read]"), tensionEl = $("[data-ts-tension]");
  const items = [...host.querySelectorAll("[data-ts-step]")];
  const STEPS = items.length;

  let W = 0, H = 0, horiz = true, nodes = [];
  let stitches = [], stepEnd = [];
  let p = 0, steps = 0, knotted = false;      // progress in stitches, steps requested, knot tied
  let anim = null;                            // { from, to, t, dur }
  let ang = -0.4, dirty = true, lastSewn = -1;
  const rope = Array.from({ length: ROPE_N }, () => ({ x: 0, y: 0, px: 0, py: 0 }));
  let ropeInit = false;
  const drag = { on: false, x: 0, y: 0, id: -1, cool: 0 };
  const flicks = [];
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  // ---------- geometry ----------
  function bezier(a, c1, c2, b, n = 90) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      pts.push({ x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x, y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y });
    }
    return pts;
  }
  function runningStitches(pts, trimA, trimB) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const total = cum[cum.length - 1];
    const at = (L) => { let i = 1; while (i < cum.length - 1 && cum[i] < L) i++; const t = (L - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return lerpP(pts[i - 1], pts[i], t); };
    const out = [], usable = total - trimA - trimB;
    const n = Math.max(1, Math.floor((usable + GAP) / (STITCH + GAP)));
    const slack = (usable - (n * STITCH + (n - 1) * GAP)) / 2; // centre the run between the nodes
    for (let k = 0; k < n; k++) { const L = trimA + slack + k * (STITCH + GAP); out.push({ a: at(L), b: at(L + STITCH) }); }
    return out;
  }
  const cross = (c, r = 6.5) => [{ a: { x: c.x - r, y: c.y - r }, b: { x: c.x + r, y: c.y + r } }, { a: { x: c.x + r, y: c.y - r }, b: { x: c.x - r, y: c.y + r } }];

  function layout() {
    const r = patch.getBoundingClientRect();
    W = r.width; H = r.height;
    if (W < 50) return;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    horiz = W >= 520;
    const list = host.querySelector(".ts-steps");
    list.classList.toggle("is-h", horiz); list.classList.toggle("is-v", !horiz);
    nodes = items.map((_, i) => horiz
      ? { x: W * (0.135 + i * (0.73 / (STEPS - 1))), y: H * (i % 2 ? 0.3 : 0.47) }
      : { x: 40 + (i % 2) * 12, y: 50 + i * ((H - 200) / (STEPS - 1)) });
    items.forEach((li, i) => {
      const n = nodes[i];
      li.classList.toggle("is-above", horiz && i % 2 === 1);
      if (horiz) { li.style.width = "150px"; li.style.transform = i % 2 ? `translate(${n.x - 75}px, ${n.y - 24}px) translateY(-100%)` : `translate(${n.x - 75}px, ${n.y + 24}px)`; }
      else { li.style.width = `${Math.max(120, W - n.x - 52)}px`; li.style.transform = `translate(${n.x + 28}px, ${n.y - 11}px)`; }
    });
    // route: X at node 0, then curve → X for every following node
    stitches = []; stepEnd = [];
    let chalkD = "";
    nodes.forEach((n, i) => {
      if (i > 0) {
        const a = nodes[i - 1], dx = n.x - a.x, dy = n.y - a.y;
        const c1 = horiz ? { x: a.x + dx * 0.42, y: a.y - 46 } : { x: a.x + 46, y: a.y + dy * 0.42 };
        const c2 = horiz ? { x: n.x - dx * 0.42, y: n.y + 46 } : { x: n.x - 46, y: n.y - dy * 0.42 };
        const pts = bezier(a, c1, c2, n);
        chalkD += "M" + pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join("L");
        stitches.push(...runningStitches(pts, 17, 17));
      }
      stitches.push(...cross(n));
      chalkD += `M${n.x - 13} ${n.y}a13 13 0 1 0 26 0a13 13 0 1 0 -26 0`;
      stepEnd.push(stitches.length);
    });
    chalk.setAttribute("d", chalkD);
    p = steps ? stepEnd[steps - 1] : 0; anim = null;
    knotted = steps === STEPS && knotted;
    ropeInit = false; dirty = true; lastSewn = -1;
  }

  // ---------- needle pose ----------
  function pose() {
    const total = stitches.length;
    if (!total) return { tip: { x: -99, y: -99 }, a: 0, vis: 1 };
    const k = Math.floor(p), f = p - k;
    if (anim && k < total) {
      const s = stitches[k];
      if (f < OVER) { const e = f / OVER; return { tip: lerpP(s.a, s.b, e), a: Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x), vis: 1, partial: e }; }
      const nx = stitches[k + 1] || s, g = (f - OVER) / (1 - OVER);
      return { tip: lerpP(s.b, nx.a, g), a: Math.atan2(nx.a.y - s.b.y, nx.a.x - s.b.x) || ang, vis: 1 - 0.7 * Math.sin(Math.PI * g) };
    }
    const sewn = Math.min(total, Math.round(p));
    const tip = sewn ? stitches[sewn - 1].b : stitches[0].a;
    return { tip, a: ang, vis: 1, rest: true };
  }

  // ---------- drawing ----------
  function drawStitches(partial) {
    const sewn = Math.min(stitches.length, Math.floor(p));
    let d = "", h = "";
    const dot = (q) => `M${(q.x - 1.1).toFixed(1)} ${q.y.toFixed(1)}a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0`;
    for (let i = 0; i < sewn; i++) { const s = stitches[i]; d += `M${s.a.x.toFixed(1)} ${s.a.y.toFixed(1)}L${s.b.x.toFixed(1)} ${s.b.y.toFixed(1)}`; h += dot(s.a) + dot(s.b); }
    if (partial != null && stitches[sewn]) { const s = stitches[sewn], e = lerpP(s.a, s.b, partial); d += `M${s.a.x.toFixed(1)} ${s.a.y.toFixed(1)}L${e.x.toFixed(1)} ${e.y.toFixed(1)}`; h += dot(s.a); }
    stSh.setAttribute("d", d); st.setAttribute("d", d); stHi.setAttribute("d", d); holes.setAttribute("d", h);
  }

  function status() {
    const sewnSteps = stepEnd.filter((e) => p >= e - 0.001).length;
    items.forEach((li, i) => li.classList.toggle("is-sewn", i < sewnSteps));
    if (bigEl) bigEl.textContent = pad2(sewnSteps);
    if (readEl) readEl.textContent = knotted ? `${pad2(STEPS)} / ${pad2(STEPS)} · knotted` : `${pad2(sewnSteps)} / ${pad2(STEPS)} sewn`;
    host.classList.toggle("is-done", knotted);
    if (nextLabel) nextLabel.textContent = knotted ? "Unpick it all" : steps >= STEPS ? "Tying off…" : `Stitch step ${pad2(Math.min(STEPS, steps + 1))}`;
    if (nextBtn) nextBtn.setAttribute("aria-busy", String(!!anim));
  }

  function flick(at, a) { // an unpicked stitch springs loose and curls away
    const path = document.createElementNS(SVGNS, "path");
    path.setAttribute("class", "ts-loose");
    const c = Math.cos(a), s = Math.sin(a);
    path.setAttribute("d", `M${at.x} ${at.y}c${-c * 6 - s * 8} ${-s * 6 + c * 8} ${-c * 14 + s * 4} ${-s * 14 - c * 4} ${-c * 10} ${-s * 10}`);
    svg.insertBefore(path, knot);
    const an = path.animate([{ opacity: 0.9, transform: "translate(0,0)" }, { opacity: 0, transform: `translate(${(Math.random() - 0.5) * 14}px, 16px)` }], { duration: 520, easing: "cubic-bezier(.23,1,.32,1)" });
    flicks.push(path);
    an.onfinish = () => { path.remove(); flicks.splice(flicks.indexOf(path), 1); };
  }

  // ---------- rope ----------
  function stepRope(anchor, dt) {
    if (!ropeInit) {
      rope.forEach((q, i) => { q.x = q.px = anchor.x + i * 2; q.y = q.py = anchor.y + i * ROPE_SEG * 0.9; });
      ropeInit = true;
    }
    const g = 1500 * dt * dt;
    for (let i = 1; i < ROPE_N; i++) {
      const q = rope[i], vx = (q.x - q.px) * 0.985, vy = (q.y - q.py) * 0.985;
      q.px = q.x; q.py = q.y; q.x += vx; q.y += vy + g;
    }
    const end = rope[ROPE_N - 1];
    let tension = 0;
    if (drag.on) {
      const dx = drag.x - anchor.x, dy = drag.y - anchor.y, d = Math.hypot(dx, dy), L = (ROPE_N - 1) * ROPE_SEG;
      tension = Math.max(0, d - L);
      const reach = Math.min(d, L + Math.min(tension, 28) * 0.35); // a little give, then it fights back
      end.x = anchor.x + (dx / (d || 1)) * reach; end.y = anchor.y + (dy / (d || 1)) * reach;
      end.px = end.x; end.py = end.y;
    }
    rope[0].x = rope[0].px = anchor.x; rope[0].y = rope[0].py = anchor.y;
    for (let it = 0; it < 10; it++) {
      for (let i = 0; i < ROPE_N - 1; i++) {
        const a = rope[i], b = rope[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001, diff = (d - ROPE_SEG) / d;
        const wa = i === 0 ? 0 : 0.5, wb = drag.on && i + 1 === ROPE_N - 1 ? 0 : 0.5, sum = wa + wb || 1;
        a.x += dx * diff * (wa / sum); a.y += dy * diff * (wa / sum);
        b.x -= dx * diff * (wb / sum); b.y -= dy * diff * (wb / sum);
      }
      for (const q of rope) { q.x = clamp(q.x, 4, W - 4); q.y = clamp(q.y, 4, H - 4); } // the thread stays on the patch
    }
    let d = `M${rope[0].x.toFixed(1)} ${rope[0].y.toFixed(1)}`;
    for (let i = 1; i < ROPE_N - 1; i++) { const a = rope[i], b = rope[i + 1]; d += `Q${a.x.toFixed(1)} ${a.y.toFixed(1)} ${((a.x + b.x) / 2).toFixed(1)} ${((a.y + b.y) / 2).toFixed(1)}`; }
    d += `L${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
    ropeSh.setAttribute("d", d); ropeMain.setAttribute("d", d);
    tail.style.transform = `translate(${end.x}px, ${end.y}px)`;
    return tension;
  }

  // ---------- actions ----------
  function sewTo(target) {
    const from = p;
    if (reduced()) { p = target; anim = null; afterSew(); return; }
    anim = { from, to: target, t: 0, dur: Math.abs(target - from) / SPEED + 0.3 };
  }
  function afterSew() {
    if (steps >= STEPS && p >= stitches.length - 0.001) { later(() => { knotted = true; dirty = true; status(); }, reduced() ? 0 : 140); }
    dirty = true; status();
  }
  function unpickOne() {
    if (knotted) { knotted = false; dirty = true; status(); return "knot"; }
    const sewn = Math.round(p);
    if (sewn <= 0) return null;
    const s = stitches[sewn - 1];
    p = sewn - 1;
    steps = stepEnd.filter((e) => p >= e - 0.001).length;
    if (!reduced()) flick(s.a, Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x));
    dirty = true; status();
    return "stitch";
  }
  function onNext() {
    if (anim) return;
    if (knotted) { // unpick everything, quickly, backwards
      knotted = false; steps = 0;
      if (reduced()) { p = 0; dirty = true; status(); return; }
      anim = { from: p, to: 0, t: 0, dur: 1.1, back: true }; status(); return;
    }
    if (steps >= STEPS) return;
    steps++; sewTo(stepEnd[steps - 1]); status();
  }

  // ---------- loop ----------
  let last = 0;
  const tick = (_, now) => {
    if (!W || !stitches.length) return;
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016); last = now;
    if (anim) {
      anim.t += dt;
      const k = Math.min(1, anim.t / anim.dur), e = anim.back ? 1 - (1 - k) ** 3 : k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      p = anim.from + (anim.to - anim.from) * e;
      if (k >= 1) { p = anim.to; anim = null; afterSew(); }
      dirty = true;
    }
    const ps = pose();
    // needle angle eases toward its motion (or toward the pull)
    let target = ps.a;
    if (drag.on && ps.rest) target = Math.atan2(ps.tip.y - drag.y, ps.tip.x - drag.x);
    else if (ps.rest) target = horiz ? -0.5 : 0.9;
    let da = ((target - ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    ang += da * Math.min(1, dt * (anim ? 22 : 8));
    const eye = { x: ps.tip.x - Math.cos(ang) * NEEDLE, y: ps.tip.y - Math.sin(ang) * NEEDLE };
    needle.setAttribute("transform", `translate(${ps.tip.x.toFixed(2)} ${ps.tip.y.toFixed(2)}) rotate(${((ang * 180) / Math.PI).toFixed(2)})`);
    needle.style.opacity = knotted ? "" : String(ps.vis);
    const lastHole = Math.round(p) > 0 ? stitches[Math.round(p) - 1].b : stitches[0].a;
    if (knotted) { knot.setAttribute("cx", lastHole.x); knot.setAttribute("cy", lastHole.y); }
    const tension = stepRope(knotted ? lastHole : eye, dt);

    // unpicking under tension: a ratchet with a little cooldown, so you feel each stitch let go
    drag.cool = Math.max(0, drag.cool - dt);
    if (drag.on && !anim && drag.cool === 0 && tension > (knotted ? PULL_KNOT : PULL_STITCH)) {
      const r = unpickOne();
      drag.cool = r === "knot" ? 0.32 : 0.085;
    }
    host.classList.toggle("is-taut", drag.on && tension > 6);
    if (tensionEl) tensionEl.textContent = !drag.on ? "slack" : tension < 6 ? "taut" : `tension ${pad2(Math.min(99, Math.round((tension / (knotted ? PULL_KNOT : PULL_STITCH)) * 99)))}%`;

    const sewnNow = Math.floor(p);
    if (dirty || sewnNow !== lastSewn || anim) { drawStitches(anim && ps.partial != null ? ps.partial : null); lastSewn = sewnNow; dirty = false; }
  };
  const stopLoop = loopWhileVisible(host, tick);

  // ---------- input ----------
  const local = (e) => { const r = patch.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const onDown = (e) => {
    drag.on = true; drag.id = e.pointerId; const q = local(e); drag.x = q.x; drag.y = q.y;
    host.classList.add("is-dragging");
    try { tail.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  };
  const onMove = (e) => { if (!drag.on || e.pointerId !== drag.id) return; const q = local(e); drag.x = q.x; drag.y = q.y; };
  const onUp = (e) => { if (e.pointerId !== drag.id) return; drag.on = false; host.classList.remove("is-dragging"); };
  const onKey = (e) => { // keyboard: Enter / Space / Backspace unpicks the last step
    if (!["Enter", " ", "Backspace", "Delete"].includes(e.key)) return;
    e.preventDefault();
    if (anim) return;
    const below = stepEnd.filter((e) => e < p - 0.001);
    const target = below.length ? below[below.length - 1] : 0;
    knotted = false; steps = below.length;
    if (reduced()) { p = target; dirty = true; status(); return; }
    anim = { from: p, to: target, t: 0, dur: 0.6, back: true }; status();
  };
  tail.addEventListener("pointerdown", onDown);
  tail.addEventListener("pointermove", onMove);
  tail.addEventListener("pointerup", onUp);
  tail.addEventListener("pointercancel", onUp);
  tail.addEventListener("keydown", onKey);
  nextBtn && nextBtn.addEventListener("click", onNext);

  let lastW = 0, roT = 0;
  const ro = new ResizeObserver(() => {
    const w = patch.clientWidth, h = patch.clientHeight; if (Math.abs(w - lastW) < 2 && Math.abs(h - H) < 2) return; lastW = w;
    clearTimeout(roT); roT = setTimeout(() => { layout(); status(); }, 60);
  });
  layout(); lastW = patch.clientWidth; ro.observe(patch);
  status();

  // first visit: the needle sews the first two steps on its own
  if (reduced()) { steps = 2; p = stepEnd[1]; dirty = true; status(); }
  else later(() => { if (!anim && steps === 0) { steps = 2; sewTo(stepEnd[1]); status(); } }, 450);

  return () => {
    stopLoop(); ro.disconnect(); clearTimeout(roT);
    timers.forEach(clearTimeout); timers.clear();
    flicks.forEach((f) => f.remove());
    tail.removeEventListener("pointerdown", onDown);
    tail.removeEventListener("pointermove", onMove);
    tail.removeEventListener("pointerup", onUp);
    tail.removeEventListener("pointercancel", onUp);
    tail.removeEventListener("keydown", onKey);
    nextBtn && nextBtn.removeEventListener("click", onNext);
    host.classList.remove("is-done", "is-taut", "is-dragging");
  };
}
