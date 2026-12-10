import { clamp, reduced } from "../../js/core.js";

// Wax Seal Confirm — hold to pour a molten blob, release early and it cools back, hold on and a die stamps it.
// The rim is a ring of N points, each a damped radial spring coupled to its neighbours (a 1D wave on a circle),
// so pouring injects lobes that travel and die out. The die hit is an impulse on every point, then a flat, ridged rim.

const N = 44, HOLD_MS = 1100, R0 = 12, R_FULL = 66, CANVAS = 240, STEP = 1 / 120;
const TAU = Math.PI * 2;

export default function mount(root) {
  const host = root.querySelector(".ma-wax-seal");
  if (!host) return () => {};
  const cv = host.querySelector(".ws-canvas"), hit = host.querySelector("[data-ws-hit]");
  const readout = host.querySelector("[data-ws-readout]"), live = host.querySelector("[data-ws-live]");
  const hint = host.querySelector("[data-ws-hint]"), brk = host.querySelector("[data-ws-break]");
  const mono = host.dataset.monogram || "M";
  const ctx = cv.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  const r = new Float32Array(N).fill(R0), v = new Float32Array(N), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) seed[i] = Math.random() * TAU;
  let dpr = 1, size = CANVAS;
  let phase = "idle";          // idle | pour | stamp | sealed
  let p = 0, holding = false, held = 0, dieY = 0, dieV = 0, press = 0, imprint = 0, shown = 0;
  let raf = 0, last = 0, acc = 0, visible = true, t = 0, quiet = 0;

  const say = (s) => { if (live) live.textContent = s; };
  const setReadout = (s) => { if (readout) readout.textContent = s; };

  const layout = () => {
    const w = Math.min(CANVAS, cv.parentElement.clientWidth || CANVAS);
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    size = w;
    cv.width = Math.round(w * dpr); cv.height = Math.round(w * dpr);
    cv.style.width = cv.style.height = w + "px";
    draw();
  };

  const targetR = () => R0 + (R_FULL - R0) * (1 - Math.pow(1 - clamp(p, 0, 1), 2.2));

  const step = (h) => {
    t += h;
    const tr = phase === "stamp" || phase === "sealed" ? R_FULL * (1 + press * 0.0) + 2 : targetR();
    // while pouring the stream wobbles the rim; cooling damps it
    const pour = phase === "pour" && holding;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      const l = r[(i + N - 1) % N], rr = r[(i + 1) % N];
      let drive = 0;
      if (pour) drive = Math.sin(a * 3 + t * 6 + seed[i] * 0.4) * 38 * (0.3 + p) + Math.sin(a * 5 - t * 9) * 16;
      const flat = phase === "sealed" ? 1.5 : phase === "stamp" ? 0 : 0;
      const k = 220, c = phase === "sealed" ? 14 : pour ? 7.5 : 11, cp = 60;
      const f = k * (tr - r[i] + flat) + cp * (l + rr - 2 * r[i]) + drive;
      v[i] += (f - c * v[i]) * h;
    }
    for (let i = 0; i < N; i++) r[i] = Math.max(2, r[i] + v[i] * h);
    // phase logic
    if (phase === "pour") {
      p = clamp(p + (holding ? h / (HOLD_MS / 1000) : -h / 0.55), 0, 1);
      if (!holding && p <= 0) { phase = "idle"; }
      else if (holding && p >= 1) { phase = "stamp"; dieY = -170; dieV = 0; }
    } else if (phase === "stamp") {
      dieV += 2600 * h; dieY += dieV * h;
      if (dieY >= 0) {
        dieY = 0;
        for (let i = 0; i < N; i++) v[i] += 150 + (i % 2 ? 22 : 0);
        press = 1; phase = "sealed"; imprint = 0;
        hit.disabled = true; hit.setAttribute("aria-label", "Sealed");
        brk.hidden = false; hint.textContent = "sealed";
        host.classList.add("is-sealed"); setReadout("sealed");
        say("Sealed."); host.dispatchEvent(new CustomEvent("ws:sealed", { bubbles: true }));
      }
    } else if (phase === "sealed") {
      press = Math.max(0, press - h * 2.2); imprint = Math.min(1, imprint + h * 4);
    }
    if (phase === "idle") { for (let i = 0; i < N; i++) { v[i] *= Math.exp(-6 * h); } }
  };

  const settled = () => {
    if (phase === "pour" || phase === "stamp") return false;
    if (phase === "sealed" && (imprint < 1 || press > 0)) return false;
    let m = 0; for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(v[i]), Math.abs(r[i] - (phase === "sealed" ? R_FULL + 3.5 : R0)) * (phase === "idle" ? 1 : 0.3));
    return m < 0.4;
  };

  const path = (scale, cx, cy) => {
    ctx.beginPath();
    const pts = [];
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU; pts.push([cx + Math.cos(a) * r[i] * scale, cy + Math.sin(a) * r[i] * scale]); }
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let m0 = mid(pts[N - 1], pts[0]);
    ctx.moveTo(m0[0], m0[1]);
    for (let i = 0; i < N; i++) { const m = mid(pts[i], pts[(i + 1) % N]); ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
    ctx.closePath();
  };

  const draw = () => {
    const s = size * dpr, c = s / 2, u = size / CANVAS * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, s, s);
    ctx.setTransform(u, 0, 0, u, 0, 0);
    const cx = CANVAS / 2, cy = CANVAS / 2 + 4;
    const css = getComputedStyle(host);
    const signal = css.getPropertyValue("--ma-signal").trim() || "#d0ff41";
    const ink = "#171714";
    const mx = Math.max(...r);
    if (mx > 5) {
      // contact shadow
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.38)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
      path(1, cx, cy); ctx.fillStyle = signal; ctx.fill(); ctx.restore();
      const hot = phase === "pour" ? 1 - p * 0.55 : phase === "idle" ? p : 0.12;
      const g = ctx.createRadialGradient(cx - mx * 0.3, cy - mx * 0.35, 2, cx, cy, mx * 1.1);
      g.addColorStop(0, "#f4ffbf"); g.addColorStop(0.45, signal); g.addColorStop(1, "#8fb21c");
      path(1, cx, cy); ctx.fillStyle = g; ctx.fill();
      if (hot > 0.05) { path(1, cx, cy); ctx.fillStyle = `rgba(255,252,200,${(hot * 0.35).toFixed(3)})`; ctx.fill(); }
      // ridged rim after the die
      if (phase === "sealed") {
        ctx.save(); path(0.9, cx, cy); ctx.lineWidth = 2; ctx.strokeStyle = "rgba(23,23,20,.35)"; ctx.stroke();
        path(0.8, cx, cy); ctx.lineWidth = 1; ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.stroke(); ctx.restore();
        const a = imprint;
        ctx.save(); ctx.globalAlpha = a; ctx.translate(cx, cy);
        // embossed monogram: highlight offset down-right, shadow up-left, then the face
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.font = `italic 640 ${Math.round(r[0] * 0.95)}px Fraunces, Georgia, serif`;
        ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.fillText(mono, 1.2, 1.9);
        ctx.fillStyle = "rgba(23,23,20,.55)"; ctx.fillText(mono, -0.8, -0.6);
        ctx.fillStyle = "#8fb21c"; ctx.fillText(mono, 0, 0.6);
        ctx.restore();
      }
    }
    // brass die
    if (phase === "stamp" || (phase === "sealed" && press > 0)) {
      const y = phase === "stamp" ? dieY : -press * 26;
      ctx.save(); ctx.globalAlpha = phase === "sealed" ? clamp(press * 1.4, 0, 1) : 1;
      ctx.translate(cx, cy + y - 40);
      ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(-42, -62, 84, 62, 10); ctx.fill();
      ctx.fillStyle = "#d9d6cb"; ctx.beginPath(); ctx.roundRect(-52, -2, 104, 10, 4); ctx.fill();
      ctx.restore();
    }
    // reduced-motion style fill ring (also reads as progress for all)
    if (phase === "pour" || (phase === "idle" && p > 0.01)) {
      ctx.save(); ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.strokeStyle = signal;
      ctx.beginPath(); ctx.arc(cx, cy, R_FULL + 14, -Math.PI / 2, -Math.PI / 2 + TAU * p); ctx.stroke(); ctx.restore();
    }
    if (c < 0) return;
  };

  const tick = (now) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || STEP); last = now; acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    draw();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 8) { draw(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(tick); };

  /* ---------- input ---------- */
  const begin = () => {
    if (phase === "sealed" || phase === "stamp" || holding) return;
    holding = true; phase = "pour"; host.classList.add("is-pouring"); hint.textContent = "pouring…";
    if (RM) rmLoop();
    else kick();
  };
  const finish = () => {
    if (!holding) return;
    holding = false; host.classList.remove("is-pouring");
    if (phase === "pour") { say("Pour cancelled."); host.dispatchEvent(new CustomEvent("ws:cancel", { bubbles: true })); hint.textContent = "hold · space · enter"; setReadout("unsealed"); }
    if (!RM) kick();
  };
  // reduced motion: no ring physics — a flat disc fills with the hold and the seal appears still
  let rmTimer = 0;
  const rmLoop = () => {
    const t0 = performance.now(), p0 = p;
    const run = () => {
      if (!holding) { p = 0; r.fill(R0); phase = "idle"; draw(); return; }
      p = clamp(p0 + (performance.now() - t0) / HOLD_MS, 0, 1);
      r.fill(targetR()); draw();
      if (p >= 1) { phase = "sealed"; r.fill(R_FULL + 3.5); imprint = 1; press = 0; hit.disabled = true; brk.hidden = false; hint.textContent = "sealed"; host.classList.add("is-sealed"); setReadout("sealed"); say("Sealed."); host.dispatchEvent(new CustomEvent("ws:sealed", { bubbles: true })); draw(); return; }
      rmTimer = requestAnimationFrame(run);
    };
    run();
  };

  on(hit, "pointerdown", (e) => { if (e.button > 0) return; try { hit.setPointerCapture(e.pointerId); } catch {} begin(); });
  on(hit, "pointerup", finish); on(hit, "pointercancel", finish); on(hit, "lostpointercapture", finish);
  on(hit, "keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) begin(); } });
  on(hit, "keyup", (e) => { if (e.key === " " || e.key === "Enter") finish(); });
  on(hit, "blur", finish);
  on(hit, "contextmenu", (e) => e.preventDefault());

  const reset = () => {
    phase = "idle"; p = 0; holding = false; press = 0; imprint = 0; dieY = 0;
    r.fill(R0); v.fill(0);
    hit.disabled = false; hit.setAttribute("aria-label", "Hold to seal and send");
    brk.hidden = true; hint.textContent = "hold · space · enter";
    host.classList.remove("is-sealed", "is-pouring"); setReadout("unsealed"); say("Seal broken.");
    draw(); hit.focus({ preventScroll: true });
  };
  on(brk, "click", reset);

  const ro = new ResizeObserver(layout); ro.observe(cv.parentElement);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });
  layout();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); cancelAnimationFrame(rmTimer); raf = 0; holding = false;
    host.classList.remove("is-sealed", "is-pouring");
  };
}
