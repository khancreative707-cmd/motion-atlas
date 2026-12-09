import { reduced, loopWhileVisible, clamp, lerp } from "../../js/core.js";

// Breathing Layout — attention-aware density.
// Pointer kinematics (speed + how often direction flips) feed an "attention" signal that rises fast and exhales
// slowly. Crossing thresholds (with hysteresis and a dwell time) re-flows the same DOM between three densities;
// every tile FLIPs with its own damped spring, so the grid inhales and exhales instead of snapping.

const NAMES = ["calm", "focused", "busy"];
const DESC = ["editorial", "balanced", "scan mode"];
const UP = [0.34, 0.62], DOWN = [0.16, 0.42]; // enter/leave thresholds per level

export default function mount(root) {
  const scene = root.querySelector(".ma-breathing-layout") || root;
  const grid = scene.querySelector(".bl-grid");
  const tiles = [...grid.querySelectorAll(".bl-tile")];
  const aEl = scene.querySelector(".bl-a"), rpmEl = scene.querySelector(".bl-rpm"), stateW = scene.querySelector(".bl-state-w");
  const tilesEl = scene.querySelector(".bl-tiles");
  const lungI = scene.querySelector(".bl-lung-i");
  const trace = scene.querySelector(".bl-trace"), tctx = trace.getContext("2d");
  const segBtns = [...scene.querySelectorAll(".bl-seg [data-set]")];
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };

  // sparklines from data-s
  for (const svg of grid.querySelectorAll(".bl-spark")) {
    const v = svg.dataset.s.split(",").map(Number), mn = Math.min(...v), mx = Math.max(...v);
    const pts = v.map((y, i) => [(i / (v.length - 1)) * 100, 27 - ((y - mn) / (mx - mn || 1)) * 24]);
    svg.innerHTML = `<polyline points="${pts.map((p) => p.join(",")).join(" ")}"/><circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="1.8"/>`;
  }

  let density = 0, mode = "auto", lastSwitch = 0;
  let A = 0, energy = 0, speedEMA = 0, flipEMA = 0, impulse = 0;
  let last = null, lastV = null;
  const springs = new Map(); // tile -> anim state

  function applyVisibility(d) { for (const t of tiles) t.hidden = +t.dataset.min > d; }
  applyVisibility(0);

  // ---------- FLIP with springs ----------
  function setDensity(d, instant = false) {
    if (d === density) return;
    const gr = grid.getBoundingClientRect();
    const first = new Map();
    for (const t of tiles) if (!t.hidden) { const r = t.getBoundingClientRect(); first.set(t, { x: r.left - gr.left, y: r.top - gr.top, w: r.width, h: r.height }); }
    // freeze anything mid-flight at its current visual size so springs continue from what you see
    for (const [t, s] of springs) { const r = s.bg.getBoundingClientRect(); const f = first.get(t); if (f) { f.w = r.width; f.h = r.height; } }
    stopAll();
    density = d;
    grid.dataset.d = d;
    applyVisibility(d);
    updateLabels();
    if (instant || reduced()) return;
    const leaving = [];
    tiles.forEach((t, i) => {
      const f = first.get(t);
      if (t.hidden && f) leaving.push([t, f]);
    });
    tiles.forEach((t, i) => {
      if (t.hidden) return;
      const r = t.getBoundingClientRect(); const l = { x: r.left - gr.left, y: r.top - gr.top, w: r.width, h: r.height };
      const f = first.get(t);
      const bg = t.querySelector(".bl-bg"), inn = t.querySelector(".bl-in");
      const delay = i * 0.028;
      if (!f) { // entering: grow from a seed in its new cell
        springs.set(t, { t, bg, inn, from: { x: 0, y: 0, w: l.w * 0.82, h: l.h * 0.82 }, to: l, p: 0, v: 0, delay, enter: true, k: 210, c: 22 });
      } else {
        springs.set(t, { t, bg, inn, from: { x: f.x - l.x, y: f.y - l.y, w: f.w, h: f.h }, to: l, p: 0, v: 0, delay, k: 170 + (i % 3) * 25, c: 19 });
      }
    });
    // leaving tiles: hold them where they were, absolutely, and let them sink away
    for (const [t, f] of leaving) {
      t.hidden = false;
      Object.assign(t.style, { position: "absolute", left: f.x + "px", top: f.y + "px", width: f.w + "px", height: f.h + "px", zIndex: 0, pointerEvents: "none" });
      t.animate([{ opacity: 1, transform: "scale(1)", filter: "blur(0px)" }, { opacity: 0, transform: "scale(.9)", filter: "blur(6px)" }], { duration: 320, easing: "cubic-bezier(.23,1,.32,1)", fill: "forwards" })
        .finished.then(() => { if (+t.dataset.min > density) { t.hidden = true; } t.removeAttribute("style"); t.getAnimations().forEach((a) => a.cancel()); }).catch(() => {});
    }
    for (const s of springs.values()) paint(s);
  }
  function paint(s) {
    const { from, to, p } = s;
    const q = clamp(p, -0.2, 1.3);
    const x = from.x * (1 - q), y = from.y * (1 - q);
    if (s.enter) {
      const sc = lerp(0.82, 1, q);
      s.t.style.transform = `translate(${(to.w * (1 - sc)) / 2}px, ${(to.h * (1 - sc)) / 2}px)`;
      s.bg.style.width = to.w * sc + "px"; s.bg.style.height = to.h * sc + "px";
      s.t.style.opacity = clamp(p * 1.6, 0, 1);
    } else {
      s.t.style.transform = `translate(${x}px, ${y}px)`;
      s.bg.style.width = Math.max(8, lerp(from.w, to.w, q)) + "px"; s.bg.style.height = Math.max(8, lerp(from.h, to.h, q)) + "px";
    }
    // content settles in a beat behind its card
    const c = clamp((p - 0.15) / 0.7, 0, 1);
    s.inn.style.opacity = 0.25 + 0.75 * c;
    s.inn.style.filter = c < 1 ? `blur(${(1 - c) * 5}px)` : "";
    s.inn.style.clipPath = `inset(0 ${Math.max(0, to.w - parseFloat(s.bg.style.width))}px ${Math.max(0, to.h - parseFloat(s.bg.style.height))}px 0 round 12px)`;
  }
  function clearTile(s) { s.t.style.transform = ""; s.t.style.opacity = ""; s.bg.style.width = ""; s.bg.style.height = ""; s.inn.style.opacity = ""; s.inn.style.filter = ""; s.inn.style.clipPath = ""; }
  function stopAll() { for (const s of springs.values()) clearTile(s); springs.clear(); }
  function stepSprings(dt) {
    for (const [t, s] of springs) {
      if (s.delay > 0) { s.delay -= dt; continue; }
      const h = dt / 3;
      for (let i = 0; i < 3; i++) { const a = -s.k * (s.p - 1) - s.c * s.v; s.v += a * h; s.p += s.v * h; }
      if (Math.abs(s.v) < 0.004 && Math.abs(1 - s.p) < 0.002) { clearTile(s); springs.delete(t); } else paint(s);
    }
  }

  // ---------- labels ----------
  function updateLabels() {
    stateW.classList.add("is-swap");
    later(() => { stateW.textContent = NAMES[density]; stateW.classList.remove("is-swap"); }, 160);
    const n = tiles.filter((t) => +t.dataset.min <= density).length;
    tilesEl.textContent = `${n} tiles · ${DESC[density]}`;
  }

  // ---------- attention model ----------
  const onMove = (e) => {
    const now = e.timeStamp || performance.now();
    if (last) {
      const dt = Math.max(8, now - last.t) / 1000;
      const vx = (e.clientX - last.x) / dt, vy = (e.clientY - last.y) / dt;
      const sp = Math.hypot(vx, vy);
      speedEMA = lerp(speedEMA, sp, 0.18);
      if (lastV && sp > 120) {
        const dot = (vx * lastV.x + vy * lastV.y) / (sp * Math.hypot(lastV.x, lastV.y) + 1e-6);
        if (dot < -0.2) flipEMA += 0.55; // a sharp reversal: hunting, scanning, agitated
      }
      if (sp > 60) lastV = { x: vx, y: vy };
    }
    last = { x: e.clientX, y: e.clientY, t: now };
  };
  const onDown = (e) => { if (!e.target.closest("button")) impulse = Math.min(1, impulse + 0.24); };
  const onLeave = () => { last = null; lastV = null; };

  // ---------- trace ----------
  const hist = new Float32Array(120); let hi = 0, traceAcc = 0;
  let traceStyle = null;
  function drawTrace() {
    const cs = getComputedStyle(scene);
    traceStyle = traceStyle || {};
    const w = trace.width, h = trace.height;
    tctx.clearRect(0, 0, w, h);
    tctx.strokeStyle = cs.getPropertyValue("--ma-border-strong") || "#444"; tctx.setLineDash([2, 3]); tctx.lineWidth = 1;
    for (const th of [UP[0], UP[1]]) { const y = Math.round(h - 3 - th * (h - 6)) + 0.5; tctx.beginPath(); tctx.moveTo(0, y); tctx.lineTo(w, y); tctx.stroke(); }
    tctx.setLineDash([]);
    tctx.strokeStyle = cs.color; tctx.lineWidth = 1.4; tctx.beginPath();
    for (let i = 0; i < hist.length; i++) { const v = hist[(hi + i) % hist.length]; const x = (i / (hist.length - 1)) * (w - 4); const y = h - 3 - v * (h - 6); i ? tctx.lineTo(x, y) : tctx.moveTo(x, y); }
    tctx.stroke();
    const v = hist[(hi + hist.length - 1) % hist.length];
    tctx.fillStyle = "#d0ff41"; tctx.beginPath(); tctx.arc(w - 4, h - 3 - v * (h - 6), 3, 0, 7); tctx.fill();
    tctx.strokeStyle = "rgba(23,23,20,.35)"; tctx.lineWidth = 0.8; tctx.stroke();
  }
  const dprT = Math.min(1.5, window.devicePixelRatio || 1);
  trace.width = Math.round(150 * dprT); trace.height = Math.round(38 * dprT);

  // ---------- loop ----------
  let phase = 0, prev = 0, labelAcc = 0;
  const stop = loopWhileVisible(scene, (_, now) => {
    const dt = Math.min(0.05, prev ? (now - prev) / 1000 : 0.016); prev = now;
    // no events → speed decays; reversals and taps fade
    speedEMA *= Math.exp(-dt * 2.2); flipEMA *= Math.exp(-dt * 1.4); impulse *= Math.exp(-dt * 0.55);
    energy = clamp(clamp(speedEMA / 2200, 0, 1) * 0.6 + clamp(flipEMA / 5, 0, 1) * 0.4 + impulse, 0, 1);
    // inhale fast, exhale slow
    A += (energy - A) * (1 - Math.exp(-dt * (energy > A ? 3.2 : 0.55)));
    if (mode === "auto" && now - lastSwitch > 900) {
      let d = density;
      if (density < 2 && A > UP[density]) d = density + 1;
      else if (density > 0 && A < DOWN[density - 1]) d = density - 1;
      if (d !== density) { lastSwitch = now; setDensity(d); }
    }
    stepSprings(dt);
    // breath: rate follows attention (6 → 30 breaths/min)
    const rpm = lerp(6, 30, A);
    if (!reduced()) { phase += dt * (rpm / 60) * Math.PI * 2; lungI.style.transform = `scale(${0.78 + 0.32 * (0.5 + 0.5 * Math.sin(phase)) + A * 0.2})`; }
    traceAcc += dt;
    if (traceAcc > 0.05) { traceAcc = 0; hist[hi] = A; hi = (hi + 1) % hist.length; drawTrace(); }
    labelAcc += dt;
    if (labelAcc > 0.1) { labelAcc = 0; aEl.textContent = A.toFixed(2); rpmEl.textContent = Math.round(rpm); }
  });

  // ---------- manual override ----------
  const onSeg = (e) => {
    const b = e.target.closest("[data-set]"); if (!b) return;
    mode = b.dataset.set === "auto" ? "auto" : "manual";
    segBtns.forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    scene.dataset.mode = mode;
    if (mode === "manual") { const d = +b.dataset.set; A = [0.05, 0.5, 0.9][d]; impulse = 0; speedEMA = 0; flipEMA = 0; setDensity(d); }
    else lastSwitch = performance.now();
  };
  const onKey = (e) => {
    if (!e.target.closest(".bl-seg")) return;
    const i = segBtns.indexOf(document.activeElement); if (i < 0) return;
    const j = e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % segBtns.length : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i + segBtns.length - 1) % segBtns.length : -1;
    if (j >= 0) { e.preventDefault(); segBtns[j].focus(); segBtns[j].click(); }
  };

  scene.addEventListener("pointermove", onMove);
  scene.addEventListener("pointerdown", onDown);
  scene.addEventListener("pointerleave", onLeave);
  scene.addEventListener("click", onSeg);
  scene.addEventListener("keydown", onKey);
  segBtns.forEach((b, i) => (b.tabIndex = i === 0 ? 0 : -1));
  const onFocus = (e) => { const b = e.target.closest("[data-set]"); if (b) segBtns.forEach((x) => (x.tabIndex = x === b ? 0 : -1)); };
  scene.addEventListener("focusin", onFocus);
  const ro = new ResizeObserver(() => drawTrace());
  ro.observe(scene);

  return () => {
    stop(); ro.disconnect(); stopAll(); timers.forEach(clearTimeout); timers.clear();
    tiles.forEach((t) => { t.getAnimations().forEach((a) => a.cancel()); t.removeAttribute("style"); });
    scene.removeEventListener("pointermove", onMove);
    scene.removeEventListener("pointerdown", onDown);
    scene.removeEventListener("pointerleave", onLeave);
    scene.removeEventListener("click", onSeg);
    scene.removeEventListener("keydown", onKey);
    scene.removeEventListener("focusin", onFocus);
  };
}
