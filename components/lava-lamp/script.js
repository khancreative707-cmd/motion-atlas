import { clamp, reduced } from "../../js/core.js";

// Lava-lamp Progress — progress is heat. Wax blobs obey buoyancy (rises when hotter than the lamp's threshold, sinks
// as it cools), drawn as a metaball field (sum of r²/d²) on a tiny canvas that is scaled up by the browser. The wax
// pool at the bottom grows into blobs as heat rises; at 100% the whole column glows lime. Honest to the value, calm to look at.

const GW = 120, GH = 36;                 // field resolution, upscaled by CSS (cheap on a Samsung A20)
const N = 7, STEP = 1 / 60;

export default function mount(root) {
  const host = root.querySelector(".ma-lava-lamp");
  if (!host) return () => {};
  const cv = host.querySelector("[data-ll-canvas]"), glass = host.querySelector("[data-ll-glass]");
  const dial = host.querySelector("[data-ll-dial]"), fill = host.querySelector("[data-ll-fill]"), knob = host.querySelector("[data-ll-knob]");
  const pctEl = host.querySelector("[data-ll-pct]"), stateEl = host.querySelector("[data-ll-state]"), readout = host.querySelector("[data-ll-readout]");
  const live = host.querySelector("[data-ll-live]"), run = host.querySelector("[data-ll-run]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  cv.width = GW; cv.height = GH;
  const g = cv.getContext("2d");
  const img = g.createImageData(GW, GH), px = img.data;

  // lime wax colours, read from the --ma-signal token would need parsing; the lamp is deliberately a fixed lime/ink piece
  const WAX = [208, 255, 65];
  // blob state in field units: x 0..GW, y 0..GH (y grows downward)
  const b = Array.from({ length: N }, (_, i) => ({ x: GW * (0.12 + 0.76 * (i + 0.5) / N), y: GH - 4, vx: 0, vy: 0, r: 5 + (i % 3) * 1.4, ph: Math.random() * 6.28, T: 0 }));
  let heat = 0, target = 0, raf = 0, last = 0, acc = 0, visible = true, t = 0, running = false, drag = false, lastSay = -1;

  const word = (p) => (p >= 100 ? "done" : p > 75 ? "molten" : p > 45 ? "rising" : p > 15 ? "warming" : "cold wax");
  const setTarget = (p, announce = true) => {
    target = clamp(p, 0, 100);
    if (announce && Math.floor(target / 25) !== lastSay) { lastSay = Math.floor(target / 25); live.textContent = `${Math.round(target)} percent, ${word(target)}`; }
    kick();
  };

  const field = () => {
    const hk = heat / 100;
    const pool = 0.5 + hk * 0.9;                       // the pool at the bottom swells as it warms
    let i = 0;
    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++, i += 4) {
        let s = 0;
        for (let k = 0; k < N; k++) { const q = b[k], dx = x - q.x, dy = (y - q.y) * 1.25; s += (q.r * q.r) / (dx * dx + dy * dy + 1); }
        const dyp = (y - (GH + 6)) / 6.5;               // wax pool: a wide gaussian at the floor
        s += pool * Math.exp(-dyp * dyp) * 1.1 + pool * 0.45 * Math.exp(-((y - GH - 1) * (y - GH - 1)) / 30);
        const a = clamp((s - 0.85) * 3.2, 0, 1);      // smooth threshold
        px[i] = WAX[0] * (0.55 + 0.45 * hk); px[i + 1] = WAX[1] * (0.55 + 0.45 * hk); px[i + 2] = WAX[2] * (0.6 + 0.4 * hk); px[i + 3] = a * 255;
      }
    }
    g.putImageData(img, 0, 0);
  };

  const physics = (dt) => {
    t += dt;
    heat += (target - heat) * (1 - Math.exp(-dt * (target > heat ? 2.4 : 0.9)));   // hot fast, cool slowly: wax has thermal lag
    if (Math.abs(target - heat) < 0.02) heat = target;
    const hk = heat / 100, thresh = 0.18;
    for (const q of b) {
      // each blob has its own temperature: it soaks up heat near the bulb (floor) and loses it near the glass top,
      // so it rises, cools, sinks and is reheated: a real cycle instead of everything sticking to the ceiling
      const nearFloor = q.y > GH * 0.72, nearTop = q.y < GH * 0.3;
      q.T += ((nearFloor ? hk : nearTop ? hk * 0.15 : q.T) - q.T) * (1 - Math.exp(-dt * (nearFloor ? 1.4 : 0.9)));
      const buoy = (q.T - 0.5) * 38 * (hk > 0.12 ? 1 : 0) - (hk <= 0.12 ? 14 : 0) + Math.sin(q.ph + t * 0.4) * 2;
      q.vy += -buoy * 0.012 * dt * 60;
      q.vy *= 0.97; q.vx += Math.sin(t * 0.7 + q.ph) * 0.02; q.vx *= 0.96;
      q.x += q.vx * dt * 60; q.y += q.vy * dt * 60;
      if (q.y > GH - 3) { q.y = GH - 3; q.vy *= -0.2; }
      if (q.y < 6) { q.y = 6; q.vy = Math.abs(q.vy) * 0.2; }
      q.x = clamp(q.x, 6, GW - 6);
    }
    // blobs repel each other a little so they don't merge into one lump
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const dx = b[i].x - b[j].x, dy = b[i].y - b[j].y, d2 = dx * dx + dy * dy + 0.5;
      if (d2 < 120) { const f = 0.012 / Math.sqrt(d2); b[i].vx += dx * f; b[j].vx -= dx * f; }
    }
    host.classList.toggle("is-hot", heat > 12);
    host.classList.toggle("is-done", heat >= 99.5);
  };

  const ui = () => {
    const p = Math.round(heat);
    pctEl.textContent = p + "%"; stateEl.textContent = word(heat);
    readout.textContent = `heat ${p}%`;
    fill.style.width = heat + "%"; knob.style.left = heat + "%";
    dial.setAttribute("aria-valuenow", String(p)); dial.setAttribute("aria-valuetext", `${p} percent, ${word(heat)}`);
  };

  const tick = (now) => {
    raf = 0; ticking = true;
    if (!visible) { ticking = false; return; }
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; acc += dt;
    let n = 0;
    while (acc >= STEP && n++ < 4) { physics(STEP); acc -= STEP; }
    if (acc > STEP) acc = 0;
    if (running) { setTarget(target + dt * 9, true); if (target >= 100) { running = false; run.textContent = "Restart"; } }
    field(); ui();
    // sleep when the lamp is cold and the wax has settled: no idle frames burning an old phone's battery
    const moving = b.some((q) => Math.abs(q.vy) > 0.03 || Math.abs(q.vx) > 0.03);
    ticking = false;
    if (!raf && (running || heat > 0.5 || target !== heat || moving)) raf = requestAnimationFrame(tick);   // setTarget() may have kicked already: never double-schedule
  };
  let ticking = false;
  const kick = () => { if (!raf && visible && !ticking) { last = 0; raf = requestAnimationFrame(tick); } };   // inside a tick the loop reschedules itself and must keep its clock

  /* reduced motion: no loop at all — a static field per value */
  const still = () => { field(); ui(); };

  /* ---------- input ---------- */
  const setFromX = (cx) => { const r = dial.getBoundingClientRect(); running = false; run.textContent = target >= 100 ? "Restart" : "Start"; setTarget(((cx - r.left) / r.width) * 100); if (RM) { heat = target; physics(0); still(); } };
  on(dial, "pointerdown", (e) => { drag = true; dial.setPointerCapture?.(e.pointerId); setFromX(e.clientX); });
  on(dial, "pointermove", (e) => { if (drag) setFromX(e.clientX); });
  const up = () => { drag = false; }; on(dial, "pointerup", up); on(dial, "pointercancel", up);
  on(dial, "keydown", (e) => {
    const k = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 20, PageDown: -20 }[e.key];
    let v = null;
    if (k !== undefined) v = target + k; else if (e.key === "Home") v = 0; else if (e.key === "End") v = 100; else return;
    e.preventDefault(); running = false; setTarget(v); if (RM) { heat = target; physics(0); still(); }
  });
  on(run, "click", () => {
    if (target >= 100) { heat = 0; target = 0; lastSay = -1; }
    running = true; run.textContent = "Running"; live.textContent = "Warming up."; 
    if (RM) { heat = target = 100; physics(0); still(); running = false; run.textContent = "Restart"; live.textContent = "100 percent, done"; } else kick();
  });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !RM) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !RM) kick(); });

  for (let i = 0; i < 40; i++) physics(STEP);
  still();
  if (!RM) kick();
  return () => {
    offs.forEach((f) => f());
    io.disconnect(); cancelAnimationFrame(raf); raf = 0; running = false;
    host.classList.remove("is-hot", "is-done");
  };
}
