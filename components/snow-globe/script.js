import { clamp, reduced } from "../../js/core.js";

// Snow Globe Gallery — shake the globe to reshuffle a gallery. The globe follows your hand on a stiff spring, and in
// its frame every flake feels the opposite of the glass's acceleration (−A), net gravity after buoyancy, and Stokes drag
// toward the local fluid velocity. The fluid itself is a decaying rigid swirl ω (spun up by sideways shakes) plus a
// sloshing current that lags the glass. Flakes fall at terminal velocity with a flutter, come to rest on the curved
// floor and build a pile (a height map in bins), and a hard enough shake lifts the pile back up. When most of the
// snow is in the air the postcard inside changes — you only see the swap through a blizzard.

const PLACES = [
  ["forest", "Misty pines"], ["dunes", "Black dunes"], ["ocean", "Dusk swell"], ["stars", "Ridge at night"], ["concrete", "Blue hour, brutalist"],
];
const BINS = 48;

export default function mount(root) {
  const host = root.querySelector(".ma-snow-globe");
  if (!host) return () => {};
  const globe = host.querySelector("[data-sg-globe]"), glass = host.querySelector(".sg-glass"), cv = host.querySelector("[data-sg-canvas]");
  const imgA = host.querySelector("[data-sg-a]"), imgB = host.querySelector("[data-sg-b]"), shakeBtn = host.querySelector("[data-sg-shake]");
  const nEl = host.querySelector("[data-sg-n]"), nameEl = host.querySelector("[data-sg-name]"), placeEl = host.querySelector(".sg-place"), eyebrow = host.querySelector(".sg-eyebrow");
  const readout = host.querySelector("[data-sg-readout]"), live = host.querySelector("[data-sg-live]");
  const g = cv.getContext("2d");
  const RM = reduced();
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const N = small ? 130 : 240;
  const url = (k) => new URL(`../../assets/img/${k}-sm.webp`, import.meta.url).href;
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let S = 300, Rg = 150, dpr = 1, idx = 0, front = imgA, armed = false, raf = 0, last = 0, visible = true, t = 0;
  imgA.src = url(PLACES[0][0]); imgB.style.opacity = "0";
  const flakes = Array.from({ length: N }, (_, i) => ({ x: 0, y: 0, vx: 0, vy: 0, z: 0.4 + Math.random() * 0.6, ph: Math.random() * 6.28, rest: true, bin: 0 }));
  const pile = new Float32Array(BINS);
  const G = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, ax: 0, ay: 0 };
  let omega = 0; const slosh = { x: 0, y: 0 };
  let script = null;   // keyboard/button shake: a short scripted hand motion

  const floorY = (x) => Math.sqrt(Math.max(0, Rg * Rg - x * x)) * 0.96 - 4;
  const binOf = (x) => clamp(Math.floor(((x + Rg) / (2 * Rg)) * BINS), 0, BINS - 1);
  const settleAll = () => {
    pile.fill(0);
    flakes.forEach((f) => { f.x = (Math.random() * 2 - 1) * Rg * 0.8; f.bin = binOf(f.x); pile[f.bin] += 1; f.rest = true; f.vx = f.vy = 0; });
    flakes.forEach((f) => { f.y = floorY(f.x) - Math.random() * pile[f.bin] * 0.9; });
  };
  const resize = () => {
    const r = glass.getBoundingClientRect(); const old = Rg; S = r.width; Rg = S / 2; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(S * dpr); cv.height = Math.round(S * dpr);
    if (old !== Rg) { const k = Rg / old; flakes.forEach((f) => { f.x *= k; f.y *= k; }); }
    if (!inited) { settleAll(); inited = true; }
    draw();
  };
  let inited = false;

  /* ---------- physics ---------- */
  const physics = (dt) => {
    t += dt;
    if (script) {
      script.t += dt; const k = script.t / 0.9;
      G.tx = Math.sin(k * Math.PI * 6) * 34 * (1 - k) * script.dx; G.ty = Math.sin(k * Math.PI * 6 + 0.6) * 22 * (1 - k);
      if (k >= 1) { script = null; G.tx = G.ty = 0; }
    }
    // the glass on a stiff spring to the hand; its acceleration drives the fluid
    const ax = (G.tx - G.x) * 260 - G.vx * 18, ay = (G.ty - G.y) * 260 - G.vy * 18;
    G.vx += ax * dt; G.vy += ay * dt; G.x += G.vx * dt; G.y += G.vy * dt; G.ax = ax; G.ay = ay;
    omega += (-ax * 0.0009 - omega * 0.6) * dt * 2;
    slosh.x += (-ax * 0.06 - slosh.x * 2.2) * dt; slosh.y += (-ay * 0.06 - slosh.y * 2.2) * dt;
    const amag = Math.hypot(ax, ay);
    let air = 0;
    const scale = Rg / 150;
    for (const f of flakes) {
      if (f.rest) {
        if (amag > 1400 + Math.random() * 3000) { f.rest = false; pile[f.bin] = Math.max(0, pile[f.bin] - 1); f.vy = -Math.random() * 60 * scale; f.vx = (Math.random() - 0.5) * 40 * scale; }
        else continue;
      }
      air++;
      const ux = -omega * f.y + slosh.x * scale, uy = omega * f.x + slosh.y * scale;
      const drag = 3.6 * (1.2 - f.z * 0.4);
      f.vx += (-ax * 0.55 + (ux - f.vx) * drag + Math.sin(t * 2.3 + f.ph) * 14 * scale) * dt;
      f.vy += (-ay * 0.55 + (uy - f.vy) * drag + 120 * scale * (0.7 + f.z * 0.5)) * dt;
      f.x += f.vx * dt; f.y += f.vy * dt;
      const r = Math.hypot(f.x, f.y), lim = Rg - 5;
      if (r > lim) { const nx = f.x / r, ny = f.y / r; f.x = nx * lim; f.y = ny * lim; const vn = f.vx * nx + f.vy * ny; if (vn > 0) { f.vx -= vn * nx * 1.3; f.vy -= vn * ny * 1.3; } }
      // land on the floor / pile when slow enough
      const b = binOf(f.x), fy = floorY(f.x) - pile[b] * 0.9 * scale;
      if (f.y >= fy && Math.hypot(f.vx, f.vy) < 110 * scale) { f.y = fy; f.rest = true; f.bin = b; pile[b] += 1; air--; }
    }
    // pile avalanches: neighbouring bins never differ by more than a few flakes
    for (let i = 0; i < BINS - 1; i++) { const d = pile[i] - pile[i + 1]; if (Math.abs(d) > 3) { const m = Math.sign(d) * 0.5; pile[i] -= m; pile[i + 1] += m; } }
    const frac = air / N;
    if (frac > 0.5 && !armed && !swapPending) { armed = true; swap(); }   // one swap per blizzard
    if (frac < 0.1) armed = false;
    return frac;
  };
  let swapPending = false;
  const swap = () => {
    swapPending = true;
    let n = idx; while (n === idx) n = Math.floor(Math.random() * PLACES.length);
    idx = n;
    const back = front === imgA ? imgB : imgA;
    back.src = url(PLACES[idx][0]);
    const show = () => { back.style.opacity = "1"; front.style.opacity = "0"; front = back; };
    if (back.complete) show(); else back.onload = () => { back.onload = null; show(); };
    placeEl.classList.add("is-swap");
    setTimeout(() => {
      if (dead) return;
      nEl.textContent = String(idx + 1).padStart(3, "0"); nameEl.textContent = PLACES[idx][1];
      eyebrow.textContent = `Postcards · 5 places · ${String(idx + 1).padStart(3, "0")} / 005`;
      globe.setAttribute("aria-label", `Snow globe showing ${PLACES[idx][1]}. Press Space to shake it to a new postcard.`);
      placeEl.classList.remove("is-swap"); live.textContent = `Now showing ${PLACES[idx][1]}.`; swapPending = false;
    }, RM ? 0 : 380);
  };

  /* ---------- draw ---------- */
  const draw = (frac = 0) => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, S, S);
    // snow pile as a soft drift on the floor
    g.fillStyle = "rgba(246,246,242,.92)"; g.beginPath(); g.moveTo(-Rg + Rg, S);
    for (let i = 0; i <= BINS; i++) { const x = -Rg + (i / BINS) * 2 * Rg, b = pile[Math.min(BINS - 1, i)]; g.lineTo(Rg + x, Rg + floorY(x) - b * 0.9 * (Rg / 150) + 3); }
    g.lineTo(S, S); g.closePath(); g.fill();
    for (const f of flakes) {
      if (f.rest) continue;
      const r = (0.8 + f.z * 1.9) * (Rg / 150);
      g.fillStyle = `rgba(255,255,255,${(0.55 + f.z * 0.4).toFixed(2)})`;
      g.beginPath(); g.arc(Rg + f.x, Rg + f.y, r, 0, 6.283); g.fill();
    }
    host.style.setProperty("--sg-blur", (frac * 3.5).toFixed(2) + "px");
    globe.style.transform = `translate(${G.x.toFixed(1)}px, ${G.y.toFixed(1)}px) rotate(${(G.x * 0.08).toFixed(2)}deg)`;
    readout.textContent = frac > 0.45 ? "snow · blizzard" : frac > 0.02 ? `snow · falling · ${Math.round(frac * 100)}%` : "snow · settled";
  };

  /* ---------- loop ---------- */
  const tick = (now) => {
    raf = 0; if (!visible || document.hidden) return;
    const dt = Math.min(0.04, (now - (last || now)) / 1000); last = now;
    let fr = 0; const n = Math.max(1, Math.ceil(dt / (1 / 120))); for (let i = 0; i < n; i++) fr = physics(dt / n);
    draw(fr);
    const moving = fr > 0 || drag || script || Math.hypot(G.x, G.y, G.vx * 0.05, G.vy * 0.05) > 0.3;
    if (moving) raf = requestAnimationFrame(tick); else { G.x = G.y = 0; draw(0); last = 0; }
  };
  const kick = () => { if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  /* ---------- input ---------- */
  let drag = null;
  const shake = (dx = 1) => {
    if (RM) { swap(); settleAll(); draw(0); return; }
    script = { t: 0, dx }; kick();
  };
  on(globe, "pointerdown", (e) => {
    if (RM) return;
    e.preventDefault(); globe.focus({ preventScroll: true }); try { globe.setPointerCapture(e.pointerId); } catch (_) {}
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; globe.classList.add("is-drag"); kick();
  });
  on(globe, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, m = Math.hypot(dx, dy), lim = 46, k = m > lim ? lim / m : 1;
    G.tx = dx * k; G.ty = dy * k;   // the hand can only move the glass so far: it is heavy
  });
  const up = (e) => { if (!drag || e.pointerId !== drag.id) return; drag = null; globe.classList.remove("is-drag"); G.tx = G.ty = 0; kick(); };
  on(globe, "pointerup", up); on(globe, "pointercancel", up);
  on(globe, "keydown", (e) => {
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); shake(1); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); if (RM) return; G.vx += (e.key === "ArrowRight" ? 1 : -1) * 420; kick(); }
  });
  on(shakeBtn, "click", () => shake(Math.random() < 0.5 ? -1 : 1));

  const ro = new ResizeObserver(resize); ro.observe(glass);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(glass);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  let dead = false;
  resize();
  if (!RM) { flakes.forEach((f, i) => { if (i % 3 === 0) { f.rest = false; pile[f.bin] = Math.max(0, pile[f.bin] - 1); f.y = -Rg * Math.random() * 0.8; f.x = (Math.random() * 2 - 1) * Rg * 0.6; } }); kick(); }

  return () => { dead = true; offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); stop(); globe.style.transform = ""; host.style.removeProperty("--sg-blur"); imgA.onload = imgB.onload = null; };
}
