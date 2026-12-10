import { clamp, reduced } from "../../js/core.js";

// Zoetrope Loader — a loader you watch through the slits of a spinning drum. 12 frames of a hop (squash & stretch)
// line the inside wall, one behind each slit. The drum is a flywheel: a motor whose torque follows how much work is
// in flight spins it up against bearing drag (I·ω' = τ − c·ω − f), and when the upload finishes the motor cuts and
// it coasts down. What you see "through the slit" is the frame behind the slit nearest the eye, lit only while that
// slit passes: the aperture is averaged over each rendered frame and fed through persistence of vision (a ~70 ms
// decay). Slow drum → you see frames stutter with dark gaps; up to speed → the gaps fuse into smooth motion. The
// apparent frame rate is ω·N/2π, capped below the screen rate so it never strobes backwards.

const N = 12, TAU = Math.PI * 2, SLIT = TAU / N;
const APER = 0.16;                                   // half-width of a slit (rad)
const I = 2.4, C = 0.55, FR = 0.3, TORQUE = 7;       // inertia, viscous drag, bearing friction, full motor torque
const PERSIST = 0.07;
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));

// frame k of the hop: x drift, height, squash
const pose = (k) => {
  const t = k / N, h = Math.sin(Math.PI * t);
  const sq = t < 0.08 || t > 0.92 ? 0.62 : t < 0.18 || t > 0.82 ? 0.88 : 1.06 - 0.06 * h;
  return { x: (t - 0.5) * 0.5, h: h * h * 0.9 + h * 0.1, sx: 1 / Math.sqrt(sq), sy: sq };
};

export default function mount(root) {
  const host = root.querySelector(".ma-zoetrope-loader");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const cv = q("[data-zl-canvas]"), vv = q("[data-zl-view]"), drumEl = q("[data-zl-drum]");
  const c = cv.getContext("2d"), v = vv.getContext("2d");
  if (!c || !v) return () => {};
  const pctEl = q("[data-zl-pct]"), stateEl = q("[data-zl-state]"), metaEl = q("[data-zl-meta]"), live = q("[data-zl-live]");
  const goBtn = q("[data-zl-go]"), resetBtn = q("[data-zl-reset]");
  const bars = [...host.querySelectorAll(".zl-bar > i")];
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  /* ---------- state ---------- */
  const SIZES = [4.2, 38, 0.012];
  let prog = [0, 0, 0], running = false, done = false, th = 0.0001, om = 0, bright = 0.85, frameIdx = 0;
  let drag = null, raf = 0, last = 0, visible = true, col = {}, dpr = 1, W = 300, H = 200, VW = 300, VH = 200, liveT = 0, lastPct = -1, rmT = 0;
  const total = SIZES.reduce((a, b) => a + b, 0);
  const pct = () => prog.reduce((a, p, i) => a + p * SIZES[i], 0) / total;

  const readColors = () => {
    const cs = getComputedStyle(host), g = (n, f) => cs.getPropertyValue(n).trim() || f;
    col = { fg: g("--ma-fg", "#f2f1ea"), muted: g("--ma-fg-muted", "#b3b0a4"), sub: g("--ma-fg-subtle", "#8a877b"), surf: g("--ma-surface", "#1c1c19"), elev: g("--ma-elevated", "#232320"), line: g("--ma-border-strong", "#3a3a35"), sig: g("--ma-signal", "#d0ff41"), canvas: g("--ma-canvas", "#131311") };
  };
  const resize = () => {
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const a = cv.getBoundingClientRect(), b = vv.getBoundingClientRect();
    W = Math.max(120, a.width); H = Math.max(80, a.height); VW = Math.max(120, b.width); VH = Math.max(80, b.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); vv.width = Math.round(VW * dpr); vv.height = Math.round(VH * dpr);
    draw();
  };

  /* ---------- drawing ---------- */
  const drawPose = (ctx, k, x0, y0, w, h, alpha) => {
    const p = pose(k), r = h * 0.11, gx = x0 + w * (0.5 + p.x), gy = y0 + h * 0.84;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = col.fg; ctx.lineWidth = Math.max(1, h * 0.012);
    ctx.beginPath(); ctx.moveTo(x0 + w * 0.12, gy); ctx.lineTo(x0 + w * 0.88, gy); ctx.stroke();
    const air = p.h * h * 0.52;
    ctx.fillStyle = col.canvas; ctx.globalAlpha = alpha * (0.5 - p.h * 0.3);
    ctx.beginPath(); ctx.ellipse(gx, gy + 1, r * (1.3 - p.h * 0.5), r * 0.25, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = col.sig; ctx.strokeStyle = "#171714"; ctx.lineWidth = Math.max(1, h * 0.01);
    ctx.beginPath(); ctx.ellipse(gx, gy - air - r * p.sy, r * p.sx, r * p.sy, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 1;
  };
  const draw = () => {
    // the drum, seen from the front and above: an orthographic cylinder, open at the top
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const R = Math.min(W * 0.4, H * 0.8), cx = W / 2, ry = R * 0.3, top = H * 0.12 + ry, hh = H * 0.42;
    // inside: the far half of the frame strip, visible over the front rim
    c.fillStyle = col.canvas; c.strokeStyle = col.line; c.lineWidth = 1;
    c.beginPath(); c.ellipse(cx, top, R, ry, 0, 0, TAU); c.fill(); c.stroke();
    c.save(); c.beginPath(); c.ellipse(cx, top, R - 3, ry - 1, 0, 0, TAU); c.clip();
    const back = [];
    for (let k = 0; k < N; k++) { const a = wrap(k * SLIT + SLIT / 2 - th); if (Math.cos(a) < 0.25) back.push([a, k]); }
    back.sort((p1, p2) => Math.cos(p1[0]) - Math.cos(p2[0]));
    for (const [a, k] of back) {
      const sx = Math.sin(a), depth = -Math.cos(a);
      const fw = (2 * R * Math.sin(SLIT / 2)) * Math.max(0.12, Math.sqrt(1 - sx * sx)) * 0.92, fh = ry * 1.15;
      const x = cx + R * 0.97 * sx, y = top - ry * Math.max(0, depth) * 0.96 - fh * 0.15;
      c.fillStyle = col.elev; c.globalAlpha = 0.5 + 0.5 * Math.max(0, depth); c.fillRect(x - fw / 2, y, fw, fh); c.globalAlpha = 1;
      c.save(); c.beginPath(); c.rect(x - fw / 2, y, fw, fh); c.clip();
      drawPose(c, k, x - fh / 2, y, fh, fh, 0.35 + 0.65 * Math.max(0, depth));
      c.restore();
    }
    c.restore();
    // outer side wall
    const g = c.createLinearGradient(cx - R, 0, cx + R, 0);
    g.addColorStop(0, col.canvas); g.addColorStop(0.35, col.elev); g.addColorStop(0.55, col.surf); g.addColorStop(1, col.canvas);
    c.fillStyle = g;
    c.beginPath(); c.moveTo(cx - R, top); c.lineTo(cx - R, top + hh); c.ellipse(cx, top + hh, R, ry, 0, Math.PI, 0, true); c.lineTo(cx + R, top); c.ellipse(cx, top, R, ry, 0, 0, Math.PI, false); c.fill();
    c.strokeStyle = col.line; c.stroke();
    // rim highlight
    c.strokeStyle = col.fg; c.globalAlpha = 0.35; c.beginPath(); c.ellipse(cx, top, R, ry, 0, 0.1, Math.PI - 0.1); c.stroke(); c.globalAlpha = 1;
    // narrow slits on the front half; the one at the eye-line glows while it's open
    for (let k = 0; k < N; k++) {
      const a = wrap(k * SLIT - th), cz = Math.cos(a); if (cz <= 0.04) continue;
      const x = cx + R * Math.sin(a), w = Math.max(0.8, 5 * cz), y0 = top + ry * cz + 6, y1 = y0 + hh * 0.5;
      c.fillStyle = col.canvas; c.fillRect(x - w / 2, y0, w, y1 - y0);
      if (Math.abs(a) < APER) { c.fillStyle = col.sig; c.globalAlpha = 1 - Math.abs(a) / APER; c.fillRect(x - w / 2, y0, w, y1 - y0); c.globalAlpha = 1; }
    }
    // frame numbers band + stand
    c.fillStyle = col.fg; c.globalAlpha = 0.9;
    c.fillRect(cx - 3, top + hh + ry, 6, H * 0.12); c.globalAlpha = 1;
    c.beginPath(); c.ellipse(cx, H * 0.95, R * 0.38, 5, 0, 0, TAU); c.fillStyle = col.fg; c.fill();
    // the eye-line marker
    c.fillStyle = col.sig; c.beginPath(); c.moveTo(cx - 6, top + hh + ry + 10); c.lineTo(cx + 6, top + hh + ry + 10); c.lineTo(cx, top + hh + ry + 3); c.fill();

    // what you see through the slit
    v.setTransform(dpr, 0, 0, dpr, 0, 0);
    v.fillStyle = col.canvas; v.fillRect(0, 0, VW, VH);
    if (bright > 0.01) {
      const b = Math.sqrt(bright);                       // the eye's response is compressive
      v.fillStyle = col.elev; v.globalAlpha = b; v.fillRect(0, 0, VW, VH); v.globalAlpha = 1;
      drawPose(v, frameIdx, (VW - VH * 1.1) / 2, -VH * 0.04, VH * 1.1, VH * 1.1, b);
    }
  };

  /* ---------- shutter + persistence ---------- */
  const aperture = (t) => { const a = wrap(t - Math.round(t / SLIT) * SLIT); return Math.max(0, 1 - Math.abs(a) / APER); };
  const look = (t0, t1, dt) => {
    let s = 0; for (let i = 0; i <= 6; i++) s += aperture(t0 + ((t1 - t0) * i) / 6); s /= 7;
    const seen = clamp(s * 2.6, 0, 1);                       // a slit passing fills the eye
    bright = Math.max(seen, bright * Math.exp(-dt / PERSIST));
    if (s > 0.02) frameIdx = ((Math.round(t1 / SLIT) % N) + N) % N;
  };

  /* ---------- simulation ---------- */
  const work = () => prog.filter((p) => p > 0 && p < 1).length;
  const step = (h) => {
    if (running) {
      // the transfer: files share bandwidth, the big raw file dominates
      const n = Math.max(1, work());
      for (let i = 0; i < 3; i++) if (prog[i] < 1) prog[i] = Math.min(1, prog[i] + (h * 9) / (n * (SIZES[i] + 2)));
      if (prog.every((p) => p >= 1)) { running = false; done = true; finish(); }
    }
    if (!drag) {
      const tau = running ? TORQUE * (0.55 + 0.45 * Math.min(1, work() / 2)) : 0;
      let a = (tau - C * om - Math.sign(om) * FR) / I;
      if (!running && Math.abs(om) < FR * h) { om = 0; a = 0; }
      om += a * h;
      om = Math.min(om, 1.55 * TAU / 1);                     // governor: ≤ 18.6 frames/s, safely under the screen rate
      th += om * h;
    }
  };
  const readouts = () => {
    const p = Math.round(pct() * 100);
    if (p !== lastPct) {
      lastPct = p; pctEl.textContent = String(p).padStart(2, "0");
      prog.forEach((x, i) => { bars[i].style.transform = `scaleX(${x.toFixed(4)})`; });
      if (p > 0 && p < 100 && p % 25 === 0) say(`${p} percent uploaded.`);
    }
    const rps = Math.abs(om) / TAU;
    if (metaEl) metaEl.textContent = `${rps.toFixed(1)} rev/s · ${Math.round(rps * N)} fps`;
    if (!done) stateEl.textContent = running ? (rps * N < 10 ? "spinning up · you can see the gaps" : "up to speed · motion fused") : rps > 0.05 ? "coasting" : "idle · drum at rest";
    drumEl.setAttribute("aria-label", `Zoetrope drum: ${rps.toFixed(1)} turns per second, ${Math.round(pct() * 100)} percent uploaded`);
  };
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { if (live) live.textContent = t; }, 80); };
  const finish = () => {
    stateEl.textContent = "done · motor off, drum coasting";
    host.classList.add("is-done"); host.classList.remove("is-running");
    goBtn.textContent = "Uploaded ✓"; goBtn.disabled = true;
    say("Upload complete. Three files on the shared drive.");
    host.dispatchEvent(new CustomEvent("zl:done", { bubbles: true }));
  };

  const restful = () => !running && !drag && om === 0 && bright < 0.02;
  const tick = (t) => {
    raf = 0;
    let dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    const t0 = th, dt0 = dt;
    while (dt > 1e-6) { const hh = Math.min(dt, 1 / 240); step(hh); dt -= hh; }
    if (om === 0 && !drag) { bright = Math.max(aperture(th), bright * Math.exp(-dt0 / PERSIST)); frameIdx = ((Math.round(th / SLIT) % N) + N) % N; }
    else look(t0, th, dt0);
    draw(); readouts();
    if (!running && !drag && om === 0) { bright = aperture(th) > 0.02 ? aperture(th) : bright; draw(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (RM) return;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(tick);
  };

  /* ---------- reduced motion: no drum spin; frames step once a second, progress still real ---------- */
  const rmLoop = () => {
    rmT = setTimeout(() => {
      if (running) {
        for (let k = 0; k < 20; k++) step(0.05);
        frameIdx = (frameIdx + 1) % N; bright = 1; draw(); readouts();
      }
      if (running) rmLoop();
    }, 1000);
  };

  /* ---------- controls ---------- */
  on(goBtn, "click", () => {
    if (running || done) return;
    running = true; host.classList.add("is-running");
    goBtn.textContent = "Uploading…"; goBtn.disabled = true;
    say("Upload started.");
    if (RM) rmLoop(); else kick();
  });
  on(resetBtn, "click", () => {
    running = false; done = false; prog = [0, 0, 0]; lastPct = -1;
    clearTimeout(rmT);
    host.classList.remove("is-done", "is-running");
    goBtn.textContent = "Start upload"; goBtn.disabled = false;
    readouts(); draw(); say("Reset.");
    kick();
  });
  // flick the drum by hand
  on(drumEl, "pointerdown", (e) => {
    if (e.button > 0 || RM) return;
    try { drumEl.setPointerCapture(e.pointerId); } catch {}
    drag = { id: e.pointerId, x: e.clientX, t: performance.now(), v: 0 };
    host.classList.add("is-drag"); kick();
  });
  on(drumEl, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now(), dt = Math.max(1, now - drag.t) / 1000;
    const R = Math.min(W * 0.42, H * 0.9);
    const d = -(e.clientX - drag.x) / R; drag.x = e.clientX; drag.t = now;
    th += d; om = 0; drag.v = drag.v * 0.5 + (d / dt) * 0.5;
    kick();
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    om = performance.now() - drag.t < 90 ? clamp(drag.v, -9.7, 9.7) : 0;
    try { drumEl.releasePointerCapture(drag.id); } catch {}
    drag = null; host.classList.remove("is-drag"); kick();
  };
  on(drumEl, "pointerup", end); on(drumEl, "pointercancel", end); on(drumEl, "lostpointercapture", end);

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(resize); ro.observe(cv); ro.observe(vv);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !restful()) kick(); });
  io.observe(host);
  const mo = new MutationObserver(() => { readColors(); draw(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
  on(document, "visibilitychange", () => { if (!document.hidden && !restful()) kick(); });
  readColors(); bright = 1; resize(); readouts();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect(); mo.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT); clearTimeout(rmT);
    bars.forEach((b) => (b.style.transform = ""));
    host.classList.remove("is-done", "is-running", "is-drag");
    drag = null;
  };
}
