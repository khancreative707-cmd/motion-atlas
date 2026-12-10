import { clamp, reduced } from "../../js/core.js";

// Jellyfish Nav — a menu that swims by jet propulsion.
// Bell: each pulse is a fast contraction (30% of the cycle) and a slow refill; the bell radius follows that cycle and the
// thrust along the dome axis is proportional to the contraction rate (−dR/dt), against strong quadratic+linear water drag,
// so it moves in surges and glides. The axis turns toward its target through a damped angular spring. Tentacles: verlet
// chains anchored on the rim, heavily damped (water) with slight negative buoyancy, so they stream behind every surge.
// The four oral arms carry the labels; in "hold" (pointer near, menu focused) it stops thrusting, rights itself, and the
// arm tips are spring-pulled to a fan below the bell so the buttons stay still. Idle 9 s → it rests and the loop sleeps.

const ITEMS = [
  { id: "home", label: "Home", title: "A studio <em>under the surface.</em>", blurb: "We make quiet, careful things for loud companies." },
  { id: "work", label: "Work", title: "Selected <em>work, 2019–26.</em>", blurb: "Twelve projects we would happily do again, and one we still think about." },
  { id: "journal", label: "Journal", title: "Notes from <em>the deep end.</em>", blurb: "Essays on motion, materials and the occasional jellyfish." },
  { id: "contact", label: "Contact", title: "Drift <em>our way.</em>", blurb: "hello@atlas.studio · we answer within a tide or two." },
];
const PULSE = 1.3, REST = 9;

export default function mount(root) {
  const host = root.querySelector(".ma-jellyfish-nav");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const water = q("[data-jn-water]"), cv = q("[data-jn-canvas]"), itemsEl = q("[data-jn-items]");
  const eyebrow = q("[data-jn-eyebrow]"), title = q("[data-jn-title]"), blurb = q("[data-jn-blurb]"), readout = q("[data-jn-readout]"), live = q("[data-jn-live]");
  const ctx = cv.getContext("2d");
  if (!ctx) return () => {};
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 0, H = 0, dpr = 1, s = 1, R0 = 40, fg = "#f2f1ea";
  let px = 0, py = 0, vx = 0, vy = 0, phi = -Math.PI / 2, om = 0, cyc = 0, Rb = 40, Rprev = 40, clock = 0;
  let pointer = null, focusIn = false, lastAct = 0, sel = 0, mode = "swim";
  let raf = 0, last = 0, visible = true, dead = false;
  const chains = []; // {anchor:[ax,ay] fn, x,y,px,py Float32Array, n, seg, arm}

  // ---------- items ----------
  const btns = ITEMS.map((it, i) => {
    const li = document.createElement("li"), b = document.createElement("button");
    b.type = "button"; b.className = "jn-item"; b.textContent = it.label;
    const go = () => select(i); b.addEventListener("click", go); offs.push(() => b.removeEventListener("click", go));
    li.appendChild(b); itemsEl.appendChild(li); return b;
  });

  const build = () => {
    chains.length = 0;
    const mk = (n, seg, arm, slot) => {
      const c = { n, seg, arm, slot, x: new Float32Array(n), y: new Float32Array(n), ox: new Float32Array(n), oy: new Float32Array(n) };
      const [ax, ay] = anchorOf(c);
      for (let i = 0; i < n; i++) { c.x[i] = c.ox[i] = ax; c.y[i] = c.oy[i] = ay + i * seg; }
      chains.push(c);
    };
    const nm = W < 520 ? 7 : 10;
    for (let k = 0; k < nm; k++) mk(13, 9 * s, false, -1 + 2 * k / (nm - 1));
    ITEMS.forEach((_, i) => mk(9, 12 * s, true, (i - (ITEMS.length - 1) / 2) / ITEMS.length));
  };
  function anchorOf(c) {
    const ax = Math.cos(phi), ay = Math.sin(phi), nx = -ay, ny = ax;
    if (c.arm) { const back = Rb * 0.15; return [px - ax * back + nx * c.slot * Rb * 0.7, py - ay * back + ny * c.slot * Rb * 0.7]; }
    const t = c.slot, back = Rb * (0.3 + 0.15 * (1 - t * t));
    return [px - ax * back + nx * t * Rb * 0.98, py - ay * back + ny * t * Rb * 0.98];
  }
  const fanTarget = (i) => {
    const n = ITEMS.length, spread = Math.min(W * 0.92, 84 * s * n), x0 = clamp(px, spread / 2 + 10, W - spread / 2 - 10);
    const t = (i + 0.5) / n - 0.5;
    return [x0 + t * spread, py + R0 * 0.9 + (82 + (i % 2) * 34) * s];
  };

  // ---------- physics ----------
  const step = (dt) => {
    dt = Math.max(dt, 1 / 240);
    clock += dt;
    const idle = (performance.now() - lastAct) / 1000;
    const hold = focusIn || (pointer && near(pointer));
    mode = RM ? "rest" : hold ? "hold" : idle > REST ? "rest" : "swim";
    // pulse
    const period = mode === "swim" ? PULSE : mode === "hold" ? 2.1 : 3.2;
    const amp = mode === "swim" ? 0.26 : mode === "hold" ? 0.12 : 0.04;
    cyc = (cyc + dt / period) % 1;
    const c = cyc < 0.3 ? Math.sin((cyc / 0.3) * Math.PI / 2) : Math.cos(((cyc - 0.3) / 0.7) * Math.PI / 2);
    Rprev = Rb; Rb = R0 * (1 - amp * c);
    const contract = Math.max(0, (Rprev - Rb) / dt);
    // steering
    let tx, ty;
    if (mode === "hold") { tx = px; ty = py - 100; }
    else if (mode === "rest") { tx = px; ty = py - 100; }
    else if (pointer) { const dx = pointer.x - px, dy = pointer.y - py, d = Math.hypot(dx, dy) || 1; tx = pointer.x - dx / d * 150 * s; ty = pointer.y - dy / d * 150 * s; }
    else { tx = W * (0.55 + 0.3 * Math.sin(clock * 0.13)); ty = H * (0.26 + 0.1 * Math.sin(clock * 0.21 + 1)); }
    // jellyfish swim up-and-across and sink to go down: clamp heading to the upper cone, and coast when the goal is below
    let want = mode === "swim" ? Math.atan2(ty - py, tx - px) : -Math.PI / 2, below = false;
    if (mode === "swim") { const rel = Math.atan2(Math.sin(want + Math.PI / 2), Math.cos(want + Math.PI / 2)); if (Math.abs(rel) > 1.15) below = true; want = -Math.PI / 2 + clamp(rel, -1.15, 1.15) * (below ? 0.5 : 1); }
    const dang = Math.atan2(Math.sin(want - phi), Math.cos(want - phi));
    const upBias = Math.atan2(Math.sin(-Math.PI / 2 - phi), Math.cos(-Math.PI / 2 - phi)) * 0.6;
    om += ((mode === "swim" ? dang * 2.2 + upBias : dang * 4) - om * 2.8) * dt; phi += om * dt;
    // thrust + drag + buoyancy
    const thrust = mode === "swim" ? contract * (below ? 1.2 : 7) * s : mode === "hold" ? contract * 1.2 * s : 0;
    vx += Math.cos(phi) * thrust * dt; vy += Math.sin(phi) * thrust * dt;
    const sp = Math.hypot(vx, vy), drag = 1.4 + sp * 0.012;
    vx -= vx * drag * dt; vy -= vy * drag * dt;
    vy += (mode === "rest" ? 6 : 3) * dt;
    if (mode === "hold") { vx *= Math.exp(-dt * 3); vy *= Math.exp(-dt * 3); }
    // walls
    const m = R0 * 1.3; if (px < m) vx += (m - px) * 4 * dt; if (px > W - m) vx -= (px - W + m) * 4 * dt; if (py < m) vy += (m - py) * 4 * dt;
    const floor = H * (mode === "rest" ? 0.36 : 0.42); if (py > floor) vy -= (py - floor) * 3 * dt;
    px += vx * dt; py += vy * dt;
    // chains
    const g = 22 * dt * dt;
    let e = 0;
    chains.forEach((c, ci) => {
      const [ax, ay] = anchorOf(c);
      c.x[0] = ax; c.y[0] = ay;
      for (let i = 1; i < c.n; i++) {
        const dx = (c.x[i] - c.ox[i]) * 0.9, dy = (c.y[i] - c.oy[i]) * 0.9;
        c.ox[i] = c.x[i]; c.oy[i] = c.y[i];
        c.x[i] += dx + Math.sin(clock * 1.7 - i * 0.7 + ci) * 0.05 * i / c.n; c.y[i] += dy + g * 60;
        e += Math.abs(dx) + Math.abs(dy);
      }
      if (c.arm) {
        const ii = chains.filter((k) => k.arm).indexOf(c), j = c.n - 1;
        let fx, fy, k;
        if (mode !== "swim") { [fx, fy] = fanTarget(ii); k = 1 - Math.exp(-dt * 7); }
        else { // trailing fan: spread across the wake, so the labels stay legible while it swims
          const axx = Math.cos(phi), ayy = Math.sin(phi), t = ii - (ITEMS.length - 1) / 2, back = R0 * 0.8 + (92 + Math.abs(t) * 26) * s;
          if (W < 520) { // narrow: a trailing ladder of labels hanging in its wake
            fx = px - axx * R0 * 0.5 + (ii % 2 ? 34 : -34) * s; fy = py + R0 * 0.6 + (50 + ii * 40) * s;
          } else { const lat = 92 * s; fx = px - axx * back - ayy * t * lat; fy = py - ayy * back + axx * t * lat + (ii % 2) * 14 * s; } k = 1 - Math.exp(-dt * 2.2);
        }
        c.x[j] += (fx - c.x[j]) * k; c.y[j] += (fy - c.y[j]) * k; c.tx = fx; c.ty = fy;
      }
      for (let it = 0; it < 6; it++) for (let i = 0; i < c.n - 1; i++) {
        const dx = c.x[i + 1] - c.x[i], dy = c.y[i + 1] - c.y[i], d = Math.hypot(dx, dy) || 1e-6;
        const rest = c.arm ? Math.max(c.seg, Math.hypot(c.tx - ax, c.ty - ay) / (c.n - 1)) : c.seg;
        const f = (d - rest) / d;
        if (i === 0) { c.x[1] -= dx * f; c.y[1] -= dy * f; } else { c.x[i] += dx * f * 0.5; c.y[i] += dy * f * 0.5; c.x[i + 1] -= dx * f * 0.5; c.y[i + 1] -= dy * f * 0.5; }
      }
    });
    return mode !== "rest" || Math.hypot(vx, vy) > 0.5 || Math.abs(om) > 0.01 || e > 0.6;
  };
  function near(p) {
    if (Math.hypot(p.x - px, p.y - py) < R0 * 2.6) return true;
    return chains.some((c) => c.arm && Math.hypot(p.x - c.x[c.n - 1], p.y - c.y[c.n - 1]) < 70 * s);
  }

  // ---------- draw ----------
  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = fg; ctx.lineCap = "round"; ctx.lineJoin = "round";
    // tentacles
    for (const c of chains) {
      ctx.globalAlpha = c.arm ? 0.6 : 0.32; ctx.lineWidth = c.arm ? 2.2 * s : 0.9;
      ctx.beginPath(); ctx.moveTo(c.x[0], c.y[0]);
      for (let i = 1; i < c.n - 1; i++) { const mx = (c.x[i] + c.x[i + 1]) / 2, my = (c.y[i] + c.y[i + 1]) / 2; ctx.quadraticCurveTo(c.x[i], c.y[i], mx, my); }
      ctx.lineTo(c.x[c.n - 1], c.y[c.n - 1]); ctx.stroke();
      if (c.arm) { // frilly arm edge
        ctx.globalAlpha = 0.25; ctx.lineWidth = 5 * s; ctx.beginPath(); ctx.moveTo(c.x[0], c.y[0]); for (let i = 1; i < c.n - 2; i++) ctx.lineTo(c.x[i] + Math.sin(i * 2.1 + clock * 2) * 1.6, c.y[i]); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // bell
    ctx.save(); ctx.translate(px, py); ctx.rotate(phi + Math.PI / 2);
    const w = Rb, h = R0 * 0.95 * (1 + (R0 - Rb) / R0 * 0.8);
    const gr = ctx.createRadialGradient(0, -h * 0.3, 2, 0, -h * 0.2, w * 1.3);
    gr.addColorStop(0, "rgba(255,255,255,.22)"); gr.addColorStop(0.6, "rgba(255,255,255,.08)"); gr.addColorStop(1, "rgba(255,255,255,.02)");
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(-w, h * 0.12);
    ctx.bezierCurveTo(-w, -h * 0.95, w, -h * 0.95, w, h * 0.12);
    // scalloped margin
    const lob = 8; for (let k = lob; k > 0; k--) { const x1 = -w + (2 * w) * (k / lob), x0 = -w + (2 * w) * ((k - 1) / lob); ctx.quadraticCurveTo((x0 + x1) / 2, h * 0.3, x0, h * 0.12); }
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.85; ctx.lineWidth = 1.2; ctx.stroke();
    // gonads: four lime crescents
    ctx.globalAlpha = 0.95; ctx.strokeStyle = "#d0ff41"; ctx.lineWidth = 2.2 * s;
    for (let k = 0; k < 4; k++) { const a = -Math.PI / 2 + (k - 1.5) * 0.5; ctx.beginPath(); ctx.arc(Math.cos(a) * w * 0.28, -h * 0.22 + Math.sin(a) * h * 0.12, w * 0.15, 0, Math.PI * 1.4); ctx.stroke(); }
    ctx.globalAlpha = 0.5; ctx.strokeStyle = fg; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(0, -h * 0.5, w * 0.55, h * 0.25, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.restore(); ctx.globalAlpha = 1;
    // labels at arm tips
    const arms = chains.filter((c) => c.arm);
    arms.forEach((c, i) => { const x = clamp(c.x[c.n - 1], 34, W - 34), y = clamp(c.y[c.n - 1], 12, H - 40); btns[i].style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 2px)`; });
    readout.textContent = mode === "swim" ? "swimming" : mode === "hold" ? "holding still" : "resting";
  };

  const tick = (now) => {
    raf = 0;
    if (!visible || dead) return;
    const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now;
    const more = step(dt); draw();
    if (more) raf = requestAnimationFrame(tick);
  };
  function kick() { if (!raf && visible && !RM && !dead && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } }

  // ---------- selection ----------
  function select(i, quiet) {
    sel = i; const it = ITEMS[i];
    btns.forEach((b, k) => (k === i ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
    eyebrow.textContent = `${String(i + 1).padStart(2, "0")} · ${it.label}`; title.innerHTML = it.title; blurb.textContent = it.blurb;
    if (!quiet) { host.classList.remove("is-swap"); void host.offsetWidth; host.classList.add("is-swap"); live.textContent = `${it.label}. ${it.blurb}`; }
    lastAct = performance.now(); kick();
  }

  // ---------- input ----------
  const local = (e) => { const r = water.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  on(water, "pointermove", (e) => { pointer = local(e); lastAct = performance.now(); kick(); });
  on(water, "pointerdown", (e) => { pointer = local(e); lastAct = performance.now(); kick(); });
  on(water, "pointerleave", () => { pointer = null; lastAct = performance.now(); kick(); });
  on(itemsEl, "focusin", () => { focusIn = true; lastAct = performance.now(); kick(); });
  on(itemsEl, "focusout", (e) => { if (!itemsEl.contains(e.relatedTarget)) { focusIn = false; lastAct = performance.now(); kick(); } });
  on(itemsEl, "keydown", (e) => {
    const i = btns.indexOf(document.activeElement); if (i < 0) return;
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d === undefined) return;
    e.preventDefault(); btns[(i + d + btns.length) % btns.length].focus();
  });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(); });
  const settle = () => { // run the sim headless into its rest pose (reduced motion / first paint)
    for (let i = 0; i < 240; i++) step(1 / 60);
  };
  const resize = () => {
    const r = water.getBoundingClientRect(); if (r.width < 2) return;
    const first = !W;
    const sx = W ? r.width / W : 1, sy = H ? r.height / H : 1;
    W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    s = clamp(W / 760, 0.72, 1.05); R0 = 44 * s; Rb = R0;
    fg = getComputedStyle(water).color || fg;
    if (first) { px = W * (W < 520 ? 0.5 : 0.62); py = H * 0.3; } else { px *= sx; py *= sy; }
    build();
    if (RM) { focusIn = true; settle(); focusIn = false; mode = "rest"; } else for (let i = 0; i < 60; i++) step(1 / 60);
    draw(); kick();
  };
  let roT = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(roT); roT = requestAnimationFrame(resize); });
  ro.observe(water);

  select(0, true); lastAct = performance.now();
  resize();
  return () => { dead = true; offs.forEach((f) => f()); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(roT); raf = 0; };
}
