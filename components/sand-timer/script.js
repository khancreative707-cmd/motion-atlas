import { clamp, lerp, reduced } from "../../js/core.js";

// Sand Timer Cooldown — an hourglass on a real glass profile. Each bulb's sand is a heightfield of M columns resting on
// the glass wall (the funnel on top, the bowl below) that relaxes at an angle of repose; grains leave the top's centre
// column at a fixed rate, fall as particles and land on the bottom cone, which avalanches. Turning the glass rolls it on
// a spring, then the sand falls back onto the other funnel and the elapsed time is handed back.

const W = 200, H = 320, CX = 100, NECK = 160, DMAX = 126, NECKW = 3.5, MAXW = 68, M = 34, DX = (2 * MAXW) / M;
const Q = 2.4, AREA = 6200, G = 950, REP = 3.4, TAU = Math.PI * 2;

const S = (t) => (t < 0.4 ? Math.pow(Math.sin((Math.PI / 2) * (t / 0.4)), 1.15)
  : t < 0.84 ? 1 - 0.06 * Math.pow((t - 0.4) / 0.44, 2)
  : 0.94 * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.84) / 0.16, 2))));
const wAt = (d) => NECKW + (MAXW - NECKW) * S(clamp(d / DMAX, 0, 1));

// per column: nearest and farthest glass wall distance from the neck (the floors of the two bulbs)
const fdN = new Float32Array(M), fdF = new Float32Array(M), colX = new Float32Array(M);
for (let i = 0; i < M; i++) {
  colX[i] = -MAXW + (i + 0.5) * DX;
  const ax = Math.abs(colX[i]); let n = -1, f = 0;
  for (let d = 0; d <= DMAX; d += 0.25) if (wAt(d) >= ax) { if (n < 0) n = d; f = d; }
  fdN[i] = Math.max(0, n); fdF[i] = f;
}
const floorT = fdN, floorB = new Float32Array(M).map((_, i) => -fdF[i]);

const glassPath = (() => {
  const p = new Path2D();
  for (let d = DMAX; d >= 0; d -= 3) { const y = NECK - d, x = CX - wAt(d); d === DMAX ? p.moveTo(x, y) : p.lineTo(x, y); }
  for (let d = 0; d <= DMAX; d += 3) p.lineTo(CX - wAt(d), NECK + d);
  p.lineTo(CX + wAt(DMAX), NECK + DMAX);
  for (let d = DMAX; d >= 0; d -= 3) p.lineTo(CX + wAt(d), NECK + d);
  for (let d = 0; d <= DMAX; d += 3) p.lineTo(CX + wAt(d), NECK - d);
  p.closePath(); return p;
})();

function levelHeights(floor, area, out) {
  let lo = -DMAX - 2, hi = DMAX + 2;
  for (let k = 0; k < 28; k++) {
    const mid = (lo + hi) / 2; let a = 0;
    for (let i = 0; i < M; i++) a += Math.max(0, mid - floor[i]) * DX;
    if (a > area) hi = mid; else lo = mid;
  }
  for (let i = 0; i < M; i++) out[i] = Math.max(0, lo - floor[i]);
  return out;
}
const sum = (h) => { let s = 0; for (let i = 0; i < M; i++) s += h[i]; return s; };
function relax(h, fl) {
  for (let p = 0; p < 3; p++) for (let k = 0; k < M - 1; k++) {
    const i = p & 1 ? M - 2 - k : k, j = i + 1, d = fl[i] + h[i] - (fl[j] + h[j]);
    if (d > REP && h[i] > 0) { const m = Math.min(Q, h[i]); h[i] -= m; h[j] += m; }
    else if (d < -REP && h[j] > 0) { const m = Math.min(Q, h[j]); h[j] -= m; h[i] += m; }
  }
}

export default function mount(root) {
  const host = root.querySelector(".ma-sand-timer");
  if (!host) return () => {};
  const cv = host.querySelector(".st-canvas"), flipBtn = host.querySelector("[data-st-flip]");
  const timeEl = host.querySelector("[data-st-time]"), readout = host.querySelector("[data-st-readout]"), live = host.querySelector("[data-st-live]");
  const resend = host.querySelector("[data-st-resend]"), chips = [...host.querySelectorAll("[data-st-secs]")];
  const ctx = cv.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let seconds = Math.max(3, +host.dataset.seconds || 30);
  const rate = () => (AREA / DX / Q) / seconds;          // grains per second
  const topH = new Float32Array(M), botH = new Float32Array(M);
  const loT = new Float32Array(M), hiT = new Float32Array(M), loB = new Float32Array(M), hiB = new Float32Array(M);
  const hangT = new Float32Array(M), hangB = new Float32Array(M), tgtT = new Float32Array(M), tgtB = new Float32Array(M);
  const parts = [];
  let mode = "run"; // run | done | flip | fall
  let ang = 0, av = 0, ft = 0, acc = 0, dpr = 1, scale = 1, raf = 0, last = 0, visible = true, shown = "", rmTimer = 0, rmT = 0;
  let sand = "#e6dcc2", glass = "rgba(255,255,255,.4)", glassFill = "rgba(255,255,255,.05)";
  levelHeights(floorT, AREA, topH);

  const say = (s) => { if (live) live.textContent = s; };
  const fmt = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const topUnits = () => sum(topH) / Q;
  const leftSeconds = () => topUnits() / rate();

  const grain = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 48; const g = c.getContext("2d");
    for (let i = 0; i < 260; i++) { g.fillStyle = Math.random() < .5 ? "rgba(0,0,0,.16)" : "rgba(255,255,255,.2)"; g.fillRect(Math.random() * 48, Math.random() * 48, 1.4, 1.4); }
    return c;
  })();
  let pattern = null;
  const readTheme = () => {
    const cs = getComputedStyle(host);
    sand = cs.getPropertyValue("--st-sand").trim() || sand; glass = cs.getPropertyValue("--st-glass").trim() || glass; glassFill = cs.getPropertyValue("--st-glass-fill").trim() || glassFill;
  };

  const setMode = (m) => {
    mode = m;
    host.classList.toggle("is-done", m === "done");
    resend.disabled = m !== "done";
    const t = m === "done" ? "done" : m === "flip" || m === "fall" ? "turning" : "running";
    if (readout) readout.textContent = t;
  };
  const setTime = () => { const s = mode === "done" ? "Ready" : fmt(leftSeconds()); if (s !== shown) { shown = s; timeEl.textContent = s; } };

  const layout = () => {
    const w = cv.parentElement.clientWidth || 200;
    dpr = Math.min(1.5, window.devicePixelRatio || 1); scale = w / W;
    cv.width = Math.round(w * dpr); cv.height = Math.round(w * dpr * H / W);
    readTheme(); pattern = ctx.createPattern(grain, "repeat"); draw();
  };

  const finishCheck = () => {
    if (mode === "run" && topUnits() < 0.6 && !parts.length) { topH.fill(0); setMode("done"); say("Time is up. You can resend the code."); host.dispatchEvent(new CustomEvent("st:done", { bubbles: true })); }
  };

  const drain = () => {
    const mid = M / 2; let best = -1, bv = 0;
    for (let o = 0; o < 6; o++) for (const i of [mid - 1 - o, mid + o]) if (topH[i] > bv) { bv = topH[i]; best = i; }
    if (best < 0) for (let i = 0; i < M; i++) if (topH[i] > bv) { bv = topH[i]; best = i; }
    if (best < 0) return false;
    const m = Math.min(Q, topH[best]); topH[best] -= m;
    const p = { x: CX + (Math.random() - .5) * 1.6, y: NECK + 3, vx: (Math.random() - .5) * 10, vy: 50, m };
    if (parts.length < 60) parts.push(p); else botH[M / 2] += m;
    return true;
  };

  const step = (h) => {
    if (mode === "run") {
      acc += rate() * h;
      while (acc >= 1) { acc -= 1; if (!drain()) break; }
    }
    if (mode === "flip") {
      av += (95 * (Math.PI - ang) - 12 * av) * h; ang += av * h;
      if (Math.abs(Math.PI - ang) < 0.004 && Math.abs(av) < 0.06) swapAfterFlip();
    }
    if (mode === "fall") { ft += h; if (ft >= 0.5) { topH.set(tgtT); botH.set(tgtB); ft = 0; setMode("run"); } }
    for (let k = parts.length - 1; k >= 0; k--) {
      const p = parts[k]; p.vy += G * h; p.y += p.vy * h; p.x += p.vx * h; p.vx *= 0.96;
      const i = clamp(Math.floor((p.x - CX + MAXW) / DX), 0, M - 1), sy = NECK - (floorB[i] + botH[i]);
      if (p.y >= sy) { botH[i] += p.m; parts.splice(k, 1); }
    }
    if (mode === "run" || mode === "done") { relax(topH, floorT); relax(botH, floorB); }
    finishCheck();
  };

  const swapAfterFlip = () => {
    const ot = topH.slice(), ob = botH.slice();
    levelHeights(floorT, sum(ob) * DX, tgtT); levelHeights(floorB, sum(ot) * DX, tgtB);
    for (let i = 0; i < M; i++) {
      const j = M - 1 - i;
      hangT[i] = fdF[i] - ob[j]; loT[i] = hangT[i]; hiT[i] = fdF[i];
      hangB[i] = -(fdN[i] + ot[j]); loB[i] = hangB[i]; hiB[i] = -fdN[i];
    }
    ang = 0; av = 0; ft = 0; topH.fill(0); botH.fill(0); setMode("fall");
    if (RM) { topH.set(tgtT); botH.set(tgtB); setMode("run"); }
  };

  const band = (lo, hi) => {
    ctx.beginPath();
    ctx.moveTo(CX - MAXW, NECK - hi[0]);
    for (let i = 0; i < M; i++) ctx.lineTo(CX + colX[i], NECK - hi[i]);
    ctx.lineTo(CX + MAXW, NECK - hi[M - 1]); ctx.lineTo(CX + MAXW, NECK - lo[M - 1]);
    for (let i = M - 1; i >= 0; i--) ctx.lineTo(CX + colX[i], NECK - lo[i]);
    ctx.lineTo(CX - MAXW, NECK - lo[0]); ctx.closePath(); ctx.fill();
  };

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    const k = dpr * scale; ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.save();
    if (ang) { ctx.translate(CX, NECK); ctx.rotate(ang); ctx.translate(-CX, -NECK); }
    ctx.fillStyle = glassFill; ctx.fill(glassPath);
    ctx.save(); ctx.clip(glassPath);
    if (mode === "fall") {
      const e = Math.pow(Math.min(1, ft / 0.5), 2);
      for (let i = 0; i < M; i++) { loT[i] = lerp(hangT[i], floorT[i], e); hiT[i] = lerp(fdF[i], floorT[i] + tgtT[i], e); loB[i] = lerp(hangB[i], floorB[i], e); hiB[i] = lerp(-fdN[i], floorB[i] + tgtB[i], e); }
    } else {
      for (let i = 0; i < M; i++) { loT[i] = floorT[i]; hiT[i] = floorT[i] + topH[i]; loB[i] = floorB[i]; hiB[i] = floorB[i] + botH[i]; }
    }
    ctx.fillStyle = sand; band(loT, hiT); band(loB, hiB);
    if (pattern) { ctx.globalAlpha = .55; ctx.fillStyle = pattern; band(loT, hiT); band(loB, hiB); ctx.globalAlpha = 1; }
    // falling stream
    if (parts.length && mode === "run") {
      const ib = M / 2, sy = NECK - (floorB[ib] + botH[ib]);
      ctx.fillStyle = sand; ctx.globalAlpha = .85; ctx.fillRect(CX - 0.7, NECK, 1.4, Math.max(0, sy - NECK));
      ctx.globalAlpha = 1; for (const p of parts) ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    }
    ctx.restore();
    ctx.lineWidth = 1.6; ctx.strokeStyle = glass; ctx.stroke(glassPath);
    // highlight
    ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,.28)"; ctx.beginPath();
    for (let d = DMAX * 0.45; d <= DMAX * 0.78; d += 4) { const x = CX - wAt(d) + 7; d === DMAX * 0.45 ? ctx.moveTo(x, NECK - d) : ctx.lineTo(x, NECK - d); } ctx.stroke();
    // caps
    for (const y of [NECK - DMAX - 14, NECK + DMAX + 2]) { ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.roundRect(CX - 84, y, 168, 12, 5); ctx.fill(); ctx.fillStyle = "rgba(23,23,20,.18)"; ctx.fillRect(CX - 80, y + 8, 160, 1.5); }
    ctx.restore();
  }

  const settled = () => mode === "done" && !parts.length;
  const loop = (t) => {
    raf = 0; if (!visible || document.hidden) { last = 0; return; }
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016; last = t;
    let n = Math.ceil(dt / (1 / 120)); const h = dt / n; while (n--) step(h);
    draw(); setTime();
    if (!settled()) raf = requestAnimationFrame(loop); else last = 0;
  };
  const kick = () => { if (RM) { rmTick(); return; } if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop); };

  // reduced motion: flat levels that move in 1 s steps, no particles, instant flip
  const rmTick = () => {
    if (!RM) return;
    clearTimeout(rmTimer);
    if (mode === "run") {
      rmT += 1; const frac = Math.max(0, topUnits() - rate()) / (AREA / DX / Q);
      levelHeights(floorT, frac * AREA, topH); levelHeights(floorB, (1 - frac) * AREA, botH);
      if (topUnits() < 0.6) { topH.fill(0); setMode("done"); say("Time is up. You can resend the code."); host.dispatchEvent(new CustomEvent("st:done", { bubbles: true })); }
      draw(); setTime();
    } else { draw(); setTime(); }
    if (mode === "run") rmTimer = setTimeout(rmTick, 1000);
  };

  const flip = () => {
    if (mode !== "run" && mode !== "done") return;
    for (const p of parts) botH[clamp(Math.floor((p.x - CX + MAXW) / DX), 0, M - 1)] += p.m; parts.length = 0;
    host.dispatchEvent(new CustomEvent("st:flip", { bubbles: true }));
    say("Glass turned. Elapsed time given back.");
    if (RM) { setMode("flip"); swapAfterFlip(); rmTick(); return; }
    ang = 0; av = 1.2; acc = 0; setMode("flip"); kick();
  };
  on(flipBtn, "click", flip);
  on(resend, "click", () => { if (resend.disabled) return; host.dispatchEvent(new CustomEvent("st:resend", { bubbles: true })); flip(); });
  chips.forEach((c) => on(c, "click", () => {
    seconds = +c.dataset.stSecs; chips.forEach((x) => x.setAttribute("aria-pressed", String(x === c))); shown = ""; setTime(); kick(); if (RM) rmTick();
  }));

  const ro = new ResizeObserver(layout); ro.observe(cv.parentElement);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });
  const mo = new MutationObserver(() => { readTheme(); draw(); }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  setMode("run"); layout(); setTime();
  if (RM) rmTick(); else kick();

  return () => {
    offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); mo.disconnect();
    cancelAnimationFrame(raf); clearTimeout(rmTimer); raf = 0; parts.length = 0;
  };
}
