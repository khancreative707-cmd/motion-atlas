import { reduced, loopWhileVisible, clamp, lerp, finePointer } from "../../js/core.js";
import { recognize, resample, centroid, bbox, ICONS } from "./recognizer.js";

// Ink Commands — draw a glyph anywhere in the scene to run a command.
// Ink: speed/pressure-varying nib. Recognized ink springs into its icon on a lime seal and flies to
// what it commands; unknown ink shakes its head and evaporates into drifting droplets.

const TASKS = [
  { t: "Ship the onboarding flow", tag: "today" },
  { t: "Reply to the landlord, politely", tag: "overdue" },
  { t: "Send the invoice for the menu", tag: "money" },
  { t: "Water the plant you named", tag: "ritual" },
];
const QUERY = "invoice";
const LABEL = { circle: "search", check: "done", zigzag: "undo", arrow: "next" };
const SIGN = { circle: "◯", check: "✓", zigzag: "⌇", arrow: "→" };
const LIME = "#d0ff41", INK = "#171714";
const CHECK_SVG = '<svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg>';

// hand-ish paths for the ghost writer (unit box, y down)
const GHOST = {
  circle: Array.from({ length: 34 }, (_, i) => { const a = -2.2 + (i / 33) * Math.PI * 2.08; return [0.5 + Math.cos(a) * 0.46 * (1 + 0.04 * Math.sin(i)), 0.5 + Math.sin(a) * 0.4]; }),
  check: [[0, 0.55], [0.12, 0.68], [0.24, 0.82], [0.33, 0.93], [0.5, 0.66], [0.68, 0.4], [0.86, 0.15], [1, 0]],
  zigzag: [[0, 0.85], [0.1, 0.45], [0.2, 0.08], [0.3, 0.5], [0.4, 0.9], [0.5, 0.5], [0.6, 0.1], [0.7, 0.5], [0.8, 0.88], [0.9, 0.45], [1, 0.1]],
  arrow: [[0, 0.5], [0.25, 0.49], [0.5, 0.5], [0.75, 0.51], [1, 0.5], [0.86, 0.36], [0.72, 0.22], [0.86, 0.36], [1, 0.5], [0.86, 0.65], [0.72, 0.79]],
};

export default function mount(root) {
  const scene = root.querySelector(".ma-gesture-glyphs") || root;
  const canvas = scene.querySelector(".gg-ink");
  const app = scene.querySelector(".gg-app");
  const list = scene.querySelector(".gg-list");
  const q = scene.querySelector(".gg-q");
  const searchEl = scene.querySelector(".gg-search");
  const histEl = scene.querySelector(".gg-hist");
  const countEl = scene.querySelector(".gg-count");
  const foot = scene.querySelector(".gg-foot");
  const read = scene.querySelector(".gg-read");
  const live = scene.querySelector(".gg-live");
  const ctx = canvas.getContext("2d");
  const scratch = document.createElement("canvas");
  const sctx = scratch.getContext("2d");
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };

  // ---------------- app state ----------------
  let state = { done: TASKS.map(() => false), focus: 0, search: false };
  const history = [];
  let typing = 0;
  const rows = TASKS.map((task, i) => {
    const li = document.createElement("li");
    li.className = "gg-row";
    li.innerHTML = `<span class="gg-box">${CHECK_SVG}</span><span class="gg-txt"></span><span class="gg-tag">${task.tag}</span>`;
    list.append(li);
    return li;
  });
  function render() {
    rows.forEach((li, i) => {
      li.classList.toggle("is-done", state.done[i]);
      li.classList.toggle("is-focus", state.focus === i);
      const match = TASKS[i].t.toLowerCase().includes(QUERY);
      li.classList.toggle("is-match", match);
      const txt = li.querySelector(".gg-txt");
      txt.innerHTML = state.search && match ? TASKS[i].t.replace(new RegExp(`(${QUERY})`, "i"), "<mark>$1</mark>") : TASKS[i].t;
    });
    if (state.search) app.setAttribute("data-search", ""); else app.removeAttribute("data-search");
    const open = state.done.filter((d) => !d).length;
    countEl.textContent = open ? `${open} open` : "inbox zero";
    histEl.querySelector("b").textContent = history.length;
  }
  function typeQuery(on) {
    clearInterval(typing); typing = 0;
    if (!on) { q.textContent = ""; return; }
    if (reduced()) { q.textContent = QUERY; return; }
    let n = 0; q.textContent = "";
    typing = setInterval(() => { q.textContent = QUERY.slice(0, ++n); if (n >= QUERY.length) { clearInterval(typing); typing = 0; } }, 55);
  }
  const say = (html, mood) => { read.innerHTML = html; foot.dataset.state = mood; live.textContent = read.textContent; };
  function act(cmd) {
    if (cmd === "zigzag") {
      const prev = history.pop();
      if (!prev) { say("<b>undo</b> · nothing left to regret", "ok"); return; }
      const reopen = prev.search !== state.search;
      state = prev; render(); if (reopen) typeQuery(state.search);
      say(`<b>⌇ undo</b> · ${history.length} step${history.length === 1 ? "" : "s"} left`, "ok");
      return;
    }
    history.push({ done: state.done.slice(), focus: state.focus, search: state.search });
    if (history.length > 24) history.shift();
    if (cmd === "check") {
      const i = state.focus; state.done[i] = !state.done[i];
      if (state.done[i]) { const nxt = [1, 2, 3].map((k) => (i + k) % TASKS.length).find((k) => !state.done[k]); if (nxt !== undefined) state.focus = nxt; }
    } else if (cmd === "arrow") {
      state.focus = (state.focus + 1) % TASKS.length;
    } else if (cmd === "circle") {
      state.search = !state.search;
      if (state.search) state.focus = TASKS.findIndex((t) => t.t.toLowerCase().includes(QUERY));
      typeQuery(state.search);
    }
    render();
  }
  function targetOf(cmd) {
    const r = scene.getBoundingClientRect();
    let el = histEl;
    if (cmd === "circle") el = searchEl;
    else if (cmd === "check") el = rows[state.focus].querySelector(".gg-box");
    else if (cmd === "arrow") el = rows[(state.focus + 1) % TASKS.length];
    const b = el.getBoundingClientRect();
    const x = cmd === "arrow" ? b.left + 28 : b.left + b.width / 2;
    return { x: x - r.left, y: b.top + b.height / 2 - r.top };
  }

  // ---------------- canvas ----------------
  let W = 0, H = 0, dpr = 1, inkColor = "#f2f1ea";
  function resize() {
    const r = scene.getBoundingClientRect();
    dpr = Math.min(1.5, window.devicePixelRatio || 1); W = r.width; H = r.height;
    for (const c of [canvas, scratch]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    inkColor = getComputedStyle(scene).color || inkColor;
    dirty = true;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(scene);

  function strokePath(g, pts, scale = 1, ox = 0, oy = 0) {
    // variable-width nib: each segment carries the mean width of its ends
    g.lineCap = "round"; g.lineJoin = "round";
    if (pts.length === 1) { g.beginPath(); g.arc(pts[0].x * scale + ox, pts[0].y * scale + oy, (pts[0].w * scale) / 2, 0, 7); g.fill(); return; }
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      g.lineWidth = Math.max(0.6, ((a.w + b.w) / 2) * scale);
      g.beginPath(); g.moveTo(a.x * scale + ox, a.y * scale + oy); g.lineTo(b.x * scale + ox, b.y * scale + oy); g.stroke();
    }
  }
  function withAlpha(alpha, draw) {
    // draw at full opacity on a scratch layer, then composite once: no beading where segments overlap
    sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, scratch.width, scratch.height);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw(sctx);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = alpha; ctx.drawImage(scratch, 0, 0); ctx.restore();
  }

  // ---------------- ink input ----------------
  let stroke = null; // { pts:[{x,y,w,t}], id, ghost }
  const items = [];  // morphs, shrugs, droplets
  let dirty = true;
  const local = (e) => { const r = scene.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function addPoint(p, t, pressure = 0.5, pen = false) {
    const s = stroke, last = s.pts[s.pts.length - 1];
    if (last) {
      const d = Math.hypot(p.x - last.x, p.y - last.y);
      if (d < 1.2) return;
      const v = d / Math.max(1, t - last.t); // px per ms
      let target = clamp(10.5 - v * 3.4, 2.4, 10.5);
      if (pen) target *= 0.45 + pressure * 1.1;
      const taper = Math.min(1, s.pts.length / 5);
      s.w = lerp(s.w, target, 0.28);
      s.pts.push({ x: p.x, y: p.y, w: s.w * (0.45 + 0.55 * taper), t });
    } else { s.w = 5; s.pts.push({ x: p.x, y: p.y, w: 3, t }); }
    dirty = true;
  }
  function onDown(e) {
    if (stroke || e.button > 0) return;
    if (e.target.closest("button, a, input")) return;
    if (e.pointerType === "touch" && !e.target.closest(".gg-app")) return; // let the page scroll elsewhere on touch
    stroke = { pts: [], id: e.pointerId };
    scene.setAttribute("data-inking", "");
    addPoint(local(e), performance.now(), e.pressure || 0.5, e.pointerType === "pen");
    try { scene.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  }
  function onMove(e) {
    if (!stroke || stroke.ghost || e.pointerId !== stroke.id) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) addPoint(local(ev), ev.timeStamp || performance.now(), ev.pressure || 0.5, e.pointerType === "pen");
  }
  function onUp(e) {
    if (!stroke || stroke.ghost || e.pointerId !== stroke.id) return;
    finish();
  }
  function finish() {
    const s = stroke; stroke = null; scene.removeAttribute("data-inking");
    if (!s || !s.pts.length) return;
    // taper the tail like a lifted nib
    const n = s.pts.length; for (let k = 1; k <= Math.min(6, n); k++) s.pts[n - k].w *= 0.35 + 0.65 * ((k - 1) / 6);
    const res = recognize(s.pts);
    if (res.name) {
      say(`<b>${SIGN[res.name]} ${res.name}</b> → ${LABEL[res.name]} · ${res.score.toFixed(2)}`, "ok");
      fire(res.name, s.pts, s.ghost);
    } else if (res.reason === "short") {
      items.push({ kind: "fade", pts: s.pts, t: 0 });
    } else {
      say(`<b>?</b> unknown glyph · ${res.score.toFixed(2)} · the ink shrugs`, "no");
      items.push({ kind: "shrug", pts: s.pts, t: 0 });
    }
    dirty = true;
  }

  function fire(cmd, pts, fromButton) {
    flashLegend(cmd);
    if (reduced()) { act(cmd); items.push({ kind: "fade", pts, t: 0 }); return; }
    const res = resample(pts, 48);
    const c = centroid(res), b = bbox(res);
    const size = clamp(Math.max(b.w, b.h) * 0.8, 60, 112);
    const icon = resample(ICONS[cmd].map((p) => ({ x: p.x, y: p.y })), 48).map((p) => ({ x: p.x * size, y: p.y * size }));
    // per-point spring state, relative to the glyph's centre
    const widths = resampleWidths(pts, 48);
    const P = res.map((p, i) => ({ x: p.x - c.x, y: p.y - c.y, vx: 0, vy: 0, w: widths[i], tx: icon[i].x, ty: icon[i].y, d: i * 0.004 }));
    items.push({ kind: "morph", cmd, P, cx: c.x, cy: c.y, size, t: 0, seal: 0, sealV: 0, fired: false, target: null });
  }
  function resampleWidths(pts, n) {
    const out = []; for (let i = 0; i < n; i++) out.push(pts[Math.round((i / (n - 1)) * (pts.length - 1))].w); return out;
  }
  function flashLegend(cmd) {
    const b = scene.querySelector(`.gg-legend [data-cmd="${cmd}"]`); if (!b) return;
    b.classList.add("is-fired"); later(() => b.classList.remove("is-fired"), 650);
  }

  // ---------------- ghost writer (buttons, intro) ----------------
  function ghost(cmd) {
    if (stroke) return;
    if (reduced()) { say(`<b>${SIGN[cmd]} ${cmd}</b> → ${LABEL[cmd]} · key`, "ok"); flashLegend(cmd); act(cmd); return; }
    const ar = app.getBoundingClientRect(), sr = scene.getBoundingClientRect();
    const size = clamp(ar.width * 0.42, 110, 190), hgt = cmd === "zigzag" || cmd === "arrow" ? size * 0.55 : size * 0.85;
    const ox = ar.left - sr.left + ar.width * 0.5 - size / 2, oy = ar.top - sr.top + ar.height * 0.56 - hgt / 2;
    const path = GHOST[cmd].map(([x, y]) => ({ x: ox + x * size, y: oy + y * hgt }));
    // densify with slight wobble
    const dense = [];
    for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < 6; k++) { const t = k / 6; dense.push({ x: lerp(path[i].x, path[i + 1].x, t) + Math.sin(i * 3 + k) * 0.6, y: lerp(path[i].y, path[i + 1].y, t) + Math.cos(i * 2 + k) * 0.6 }); }
    dense.push(path[path.length - 1]);
    stroke = { pts: [], id: -1, ghost: true };
    scene.setAttribute("data-inking", "");
    const dur = 560, t0 = performance.now(); let fed = 0;
    const step = () => {
      if (!stroke || !stroke.ghost) return;
      const now = performance.now(), u = Math.min(1, (now - t0) / dur);
      const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2; // ease in-out, like a real hand
      const upto = Math.floor(e * (dense.length - 1));
      while (fed <= upto) { addPoint(dense[fed], t0 + (fed / dense.length) * dur * (0.7 + Math.random() * 0.6)); fed++; }
      if (u < 1) ghostRaf = requestAnimationFrame(step); else { stroke.pts.length && finish(); stroke = null; }
    };
    ghostRaf = requestAnimationFrame(step);
  }
  let ghostRaf = 0;

  // ---------------- simulation + drawing ----------------
  function tick(dt) {
    for (let k = items.length - 1; k >= 0; k--) {
      const it = items[k]; it.t += dt;
      if (it.kind === "fade" && it.t > 0.28) items.splice(k, 1);
      else if (it.kind === "shrug" && it.t > 0.42) {
        // evaporate: the ink lifts off as droplets that spread, rise and thin out
        const drops = [];
        const step = Math.max(1, Math.floor(it.pts.length / 70));
        for (let i = 0; i < it.pts.length; i += step) {
          const p = it.pts[i];
          drops.push({ x: p.x + it.dx, y: p.y, r: Math.max(1.2, p.w * 0.62), vx: (Math.random() - 0.5) * 26, vy: -(14 + Math.random() * 46), life: 0.7 + Math.random() * 0.6 });
        }
        const end = it.pts[it.pts.length - 1];
        items.splice(k, 1, { kind: "drops", drops, t: 0, qx: end.x + 14, qy: end.y - 10 });
      } else if (it.kind === "shrug") {
        it.dx = Math.sin(it.t * 34) * 11 * Math.exp(-it.t * 5.5);
      } else if (it.kind === "drops") {
        let alive = 0;
        for (const d of it.drops) { d.vy -= 18 * dt; d.vx *= 0.98; d.x += d.vx * dt; d.y += d.vy * dt; d.r += 2.2 * dt; if (it.t < d.life) alive++; }
        if (!alive) items.splice(k, 1);
      } else if (it.kind === "morph") {
        const flying = it.t > 0.78;
        for (const p of it.P) {
          if (it.t < p.d) continue;
          const ax = -260 * (p.x - p.tx) - 19 * p.vx, ay = -260 * (p.y - p.ty) - 19 * p.vy;
          p.vx += ax * dt; p.vy += ay * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          p.w = lerp(p.w, it.size * 0.055, 1 - Math.exp(-dt * 9));
        }
        if (it.t > 0.1) { const a = -300 * (it.seal - 1) - 18 * it.sealV; it.sealV += a * dt; it.seal += it.sealV * dt; }
        if (flying) {
          if (!it.target) { it.target = targetOf(it.cmd); it.fx = it.cx; it.fy = it.cy; }
          const u = clamp((it.t - 0.78) / 0.46, 0, 1), e = u * u * (3 - 2 * u);
          // arc the flight: a little lift before landing
          it.cx = lerp(it.fx, it.target.x, e); it.cy = lerp(it.fy, it.target.y, e) - Math.sin(Math.PI * e) * 40;
          it.scale = lerp(1, 0.26, e); it.alpha = 1 - Math.max(0, (u - 0.72) / 0.28);
          if (u > 0.82 && !it.fired) { it.fired = true; act(it.cmd); }
          if (u >= 1) items.splice(k, 1);
        }
      }
    }
  }
  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const it of items) {
      if (it.kind === "fade") withAlpha(1 - it.t / 0.28, (g) => { g.strokeStyle = g.fillStyle = inkColor; strokePath(g, it.pts); });
      else if (it.kind === "shrug") withAlpha(1, (g) => { g.strokeStyle = g.fillStyle = inkColor; const k = 1 - it.t * 0.9; strokePath(g, it.pts.map((p) => ({ x: p.x, y: p.y, w: p.w * k })), 1, it.dx || 0, 0); });
      else if (it.kind === "drops") {
        ctx.fillStyle = inkColor;
        for (const d of it.drops) { const a = clamp(1 - it.t / d.life, 0, 1); if (!a) continue; ctx.globalAlpha = a * a * 0.85; ctx.beginPath(); ctx.arc(d.x, d.y, d.r * (0.6 + 0.4 * a), 0, 7); ctx.fill(); }
        // a small italic shrug where the nib lifted
        const qa = clamp(1 - it.t / 0.9, 0, 1);
        if (qa > 0) { ctx.globalAlpha = qa; ctx.font = "italic 500 26px Fraunces, Georgia, serif"; ctx.fillText("?", it.qx, it.qy - it.t * 26); }
        ctx.globalAlpha = 1;
      } else if (it.kind === "morph") {
        const s = it.scale ?? 1, R = it.size * 0.56 * Math.max(0, it.seal);
        withAlpha(it.alpha ?? 1, (g) => {
          if (R > 0.5) {
            g.fillStyle = LIME; g.beginPath(); g.arc(it.cx, it.cy, R * s, 0, 7); g.fill();
            g.strokeStyle = "rgba(23,23,20,.18)"; g.lineWidth = 1; g.stroke();
          }
          // ink darkens to ink-on-lime as the seal grows under it
          g.strokeStyle = g.fillStyle = clamp(it.seal, 0, 1) > 0.5 ? INK : inkColor;
          strokePath(g, it.P, s, it.cx, it.cy);
        });
      }
    }
    if (stroke && stroke.pts.length) { ctx.strokeStyle = ctx.fillStyle = inkColor; strokePath(ctx, stroke.pts); }
  }

  let lastT = 0;
  const stopLoop = loopWhileVisible(scene, (_, now) => {
    const dt = Math.min(0.033, lastT ? (now - lastT) / 1000 : 0.016); lastT = now;
    if (!items.length && !stroke && !dirty) return;
    tick(dt); draw(); dirty = items.length > 0;
  });

  // ---------------- wiring ----------------
  const onClick = (e) => { const b = e.target.closest("[data-cmd]"); if (b) ghost(b.dataset.cmd); };
  scene.addEventListener("pointerdown", onDown);
  scene.addEventListener("pointermove", onMove);
  scene.addEventListener("pointerup", onUp);
  scene.addEventListener("pointercancel", onUp);
  scene.addEventListener("click", onClick);

  render();
  resize();
  const hint = scene.querySelector(".gg-hint");
  if (hint && !finePointer()) hint.textContent = "Write on the list";
  // a one-time demonstration the first time the scene is seen: the ink circles "invoice" into view
  let introDone = false;
  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !introDone) { introDone = true; if (!reduced()) later(() => ghost("circle"), 650); }
  }, { threshold: 0.4 });
  io.observe(scene);

  return () => {
    stopLoop(); ro.disconnect(); io.disconnect(); clearInterval(typing); cancelAnimationFrame(ghostRaf);
    timers.forEach(clearTimeout); timers.clear();
    scene.removeEventListener("pointerdown", onDown);
    scene.removeEventListener("pointermove", onMove);
    scene.removeEventListener("pointerup", onUp);
    scene.removeEventListener("pointercancel", onUp);
    scene.removeEventListener("click", onClick);
    list.textContent = "";
  };
}
