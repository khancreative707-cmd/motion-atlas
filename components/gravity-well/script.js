// Gravity Well — "Hold to Orbit".
// Press and hold: a point mass grows under your finger and bends the paper's grid. Items whose slots fall inside the
// growing capture radius lift off with a tangential kick (v ≈ √(GM/r)), then integrate softened 1/r² gravity, mild drag,
// a hard core and short-range body–body repulsion (n-body-lite). Release: each item keeps its velocity and rides an
// under-damped spring back to its slot (ζ ≈ 0.6 → a slingshot with a small overshoot). Shuffle mode re-deals the
// orbiting items into each other's slots on release, FLIP-style, so the physics *is* the transition.
import { clamp, reduced, loopWhileVisible } from "../../js/core.js";

const G = 6.2e6, SOFT2 = 34 * 34, HOLD_DELAY_TOUCH = 170;

export default function mount(root) {
  const host = root.querySelector(".ma-gravity-well");
  const field = root.querySelector(".gw-field");
  const grid = root.querySelector(".gw-grid");
  const canvas = root.querySelector(".gw-canvas");
  const wellEl = root.querySelector(".gw-well");
  if (!host || !field || !grid || !canvas || !wellEl) return () => {};
  const ctx = canvas.getContext("2d");
  const rings = [...wellEl.querySelectorAll(".gw-ring")];
  const massEl = root.querySelector("[data-gw-mass]");
  const readout = root.querySelector("[data-gw-readout]");
  const live = root.querySelector("[data-gw-live]");
  const still = reduced();

  let W = 0, H = 0, dpr = 1, mode = "home";
  const bodies = [...grid.querySelectorAll(".gw-item")].map((el) => ({ el, sx: 0, sy: 0, ox: 0, oy: 0, vx: 0, vy: 0, rot: 0, r: 20, orbit: false, trail: [], hidden: false }));
  const well = { x: 0, y: 0, tx: 0, ty: 0, M: 0, holding: false, t: 0, alpha: 0 };
  let ink = "#f2f1ea", dirty = 3, lastText = "", pressTimer = 0, pressStart = null, suppressClick = false, pointerId = null;

  const readColors = () => { ink = getComputedStyle(host).getPropertyValue("--ma-fg").trim() || "#f2f1ea"; dirty = 2; if (still) drawCanvas(); };
  const say = (t) => { if (readout && t !== lastText) { readout.textContent = lastText = t; } };

  // ---------- layout (transform-free, via offset chain) ----------
  const measure = () => {
    W = field.clientWidth; H = field.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
    for (const b of bodies) {
      const li = b.el.parentElement;
      b.hidden = !li.offsetWidth;
      const sx = grid.offsetLeft + li.offsetLeft + b.el.offsetLeft + b.el.offsetWidth / 2;
      const sy = grid.offsetTop + li.offsetTop + b.el.offsetTop + b.el.offsetHeight / 2;
      // keep the on-screen position when slots move (FLIP): fold the slot delta into the offset
      if (b.sx || b.sy) { b.ox += b.sx - sx; b.oy += b.sy - sy; }
      b.sx = sx; b.sy = sy; b.r = Math.max(b.el.offsetWidth, b.el.offsetHeight) * 0.42; b.hw = b.el.offsetWidth / 2 + 6; b.hh = b.el.offsetHeight / 2 + 6;
    }
    dirty = 3;
    if (still) { applyAll(); drawCanvas(); }
  };

  const apply = (b) => {
    const moved = Math.abs(b.ox) > 0.05 || Math.abs(b.oy) > 0.05 || Math.abs(b.rot) > 0.05 || b.orbit;
    b.el.style.transform = moved ? `translate3d(${b.ox.toFixed(2)}px, ${b.oy.toFixed(2)}px, 0) rotate(${b.rot.toFixed(2)}deg) scale(${b.orbit ? 1.06 : 1})` : "";
  };
  const applyAll = () => bodies.forEach(apply);

  // ---------- hold / release ----------
  const begin = (x, y) => {
    well.holding = true; well.t = 0; well.M = 0.6;
    well.x = well.tx = x; well.y = well.ty = y;
    field.toggleAttribute("data-holding", true); host.toggleAttribute("data-active", true);
    suppressClick = false; dirty = 3;
    if (still) {
      // calm version: nearby items are only *marked* and lean a few px toward the press
      const R = Math.min(200, W * 0.35);
      for (const b of bodies) {
        const dx = x - b.sx, dy = y - b.sy, d = Math.hypot(dx, dy);
        if (b.hidden || d > R) continue;
        b.el.toggleAttribute("data-pulled", true); b.orbit = true;
        b.el.style.transform = `translate(${(dx / (d || 1)) * 6}px, ${(dy / (d || 1)) * 6}px)`;
      }
      say(`${bodies.filter((b) => b.orbit).length} pulled`);
    }
  };

  const release = () => {
    if (!well.holding) return;
    well.holding = false;
    field.removeAttribute("data-holding"); host.removeAttribute("data-active");
    if (well.t > 0.18) suppressClick = true;
    const flying = bodies.filter((b) => b.orbit);
    if (mode === "shuffle" && flying.length > 1) shuffle(flying);
    for (const b of flying) { b.orbit = false; b.el.removeAttribute("data-orbit"); b.el.removeAttribute("data-pulled"); }
    for (const b of bodies) b.el.parentElement.removeAttribute("data-vacant");
    if (still) { bodies.forEach((b) => { b.ox = b.oy = b.rot = 0; b.el.style.transform = ""; }); say("hold anywhere"); }
    else say(flying.length ? `${flying.length} slingshotting home` : "hold anywhere");
    if (live && flying.length) live.textContent = mode === "shuffle" ? `${flying.length} items reshuffled` : `${flying.length} items returned`;
    dirty = 3;
  };

  // re-deal the orbiting items into each other's slots, then remeasure; offsets preserve where they are on screen
  const shuffle = (flying) => {
    const lis = flying.map((b) => b.el.parentElement);
    const order = flying.slice();
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    if (order.every((b, i) => b === flying[i])) order.push(order.shift()); // always visibly change
    // data-gw-external (set by a framework wrapper such as react.jsx): don't move nodes the framework owns —
    // announce the new order and let the owner re-render, then it fires gw:remeasure and we FLIP from there.
    if (host.hasAttribute("data-gw-external")) {
      const all = [...grid.querySelectorAll(".gw-item")];
      const perm = all.map((el) => all.indexOf(el));
      flying.forEach((b, i) => { perm[all.indexOf(b.el)] = all.indexOf(order[i].el); });
      host.dispatchEvent(new CustomEvent("gw:shuffle", { bubbles: true, detail: { order: perm } }));
      return;
    }
    const active = document.activeElement;
    order.forEach((b, i) => lis[i].append(b.el));
    if (active && root.contains(active) && active !== document.activeElement) active.focus({ preventScroll: true });
    // body list order follows the DOM so keyboard order and physics agree
    bodies.sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1));
    measure();
  };

  // ---------- physics ----------
  const step = (dt) => {
    let motion = 0;
    if (well.holding) {
      well.t += dt;
      well.M = 0.6 + 1.7 * clamp(well.t / 1.4, 0, 1);
      const k = 1 - Math.exp(-dt * 12);
      well.x += (well.tx - well.x) * k; well.y += (well.ty - well.y) * k;
      // capture radius grows while you hold: the well reaches further the longer you wait
      const R = (60 + 150 * clamp(well.t / 1.3, 0, 1)) * clamp(W / 760, 0.7, 1);
      for (const b of bodies) {
        if (b.orbit || b.hidden) continue;
        const px = b.sx + b.ox, py = b.sy + b.oy, dx = px - well.x, dy = py - well.y, d = Math.hypot(dx, dy);
        if (d > R) continue;
        b.orbit = true; b.el.toggleAttribute("data-orbit", true); b.el.parentElement.toggleAttribute("data-vacant", true);
        const rr = Math.max(d, 50), vc = Math.sqrt((G * well.M) / rr) * 0.92;
        // tangential kick (counter-clockwise) + a little lift, so they fall *into orbit* instead of into the core
        b.vx += (-dy / (d || 1)) * vc + (dx / (d || 1)) * 40; b.vy += (dx / (d || 1)) * vc - 40;
      }
    }
    well.alpha += ((well.holding ? 1 : 0) - well.alpha) * (1 - Math.exp(-dt * (well.holding ? 8 : 4)));
    const n = 2, h = dt / n;
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i]; if (b.hidden) continue;
        let ax = 0, ay = 0;
        if (b.orbit) {
          const px = b.sx + b.ox, py = b.sy + b.oy, dx = well.x - px, dy = well.y - py, d2 = dx * dx + dy * dy, d = Math.sqrt(d2) || 1;
          const a = (G * well.M) / (d2 + SOFT2);
          ax += (dx / d) * a; ay += (dy / d) * a;
          const core = 34 + b.r * 0.6; // hard-ish core: nothing sits on the singularity
          if (d < core) { const push = (core - d) * 900; ax -= (dx / d) * push; ay -= (dy / d) * push; }
          for (let j = 0; j < bodies.length; j++) { // short-range repulsion between flyers
            const o = bodies[j]; if (j === i || !o.orbit) continue;
            const qx = px - (o.sx + o.ox), qy = py - (o.sy + o.oy), q2 = qx * qx + qy * qy, min = (b.r + o.r) * 0.95;
            if (q2 < min * min && q2 > 0.01) { const q = Math.sqrt(q2), f = (min - q) * 640; ax += (qx / q) * f; ay += (qy / q) * f; }
          }
          // stay on the paper
          if (px < b.hw) ax += (b.hw - px) * 140; else if (px > W - b.hw) ax -= (px - W + b.hw) * 140;
          if (py < b.hh) ay += (b.hh - py) * 140; else if (py > H - b.hh) ay -= (py - H + b.hh) * 140;
          const drag = Math.exp(-h * 0.55); b.vx *= drag; b.vy *= drag;
        } else {
          // spring home, ζ ≈ 0.6: a slingshot with one small overshoot
          ax = -150 * b.ox - 14.5 * b.vx; ay = -150 * b.oy - 14.5 * b.vy;
        }
        b.vx += ax * h; b.vy += ay * h;
        const vmax = 1400, sp = Math.hypot(b.vx, b.vy); if (sp > vmax) { b.vx *= vmax / sp; b.vy *= vmax / sp; }
        b.ox += b.vx * h; b.oy += b.vy * h;
      }
    }
    for (const b of bodies) {
      if (b.hidden) continue;
      const targetRot = clamp(b.vx * 0.018, -14, 14);
      b.rot += (targetRot - b.rot) * (1 - Math.exp(-dt * 10));
      if (!b.orbit && Math.abs(b.ox) + Math.abs(b.oy) < 0.08 && Math.abs(b.vx) + Math.abs(b.vy) < 0.5 && Math.abs(b.rot) < 0.05) { b.ox = b.oy = b.vx = b.vy = b.rot = 0; }
      if (b.orbit) { b.trail.push(b.sx + b.ox, b.sy + b.oy); if (b.trail.length > 36) b.trail.splice(0, 2); }
      else if (b.trail.length) b.trail.splice(0, 4);
      motion += Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.ox) + Math.abs(b.oy) + b.trail.length;
      apply(b);
    }
    if (motion > 0.5 || well.holding || well.alpha > 0.01) dirty = 2;
    const flying = bodies.filter((b) => b.orbit).length;
    if (well.holding) {
      say(`${flying} in orbit · m ${well.M.toFixed(1)}`);
      if (massEl) massEl.textContent = `m ${well.M.toFixed(1)} · ${flying}`;
    } else if (motion < 0.5) say("hold anywhere");
  };

  // ---------- canvas: a grid that bends toward the mass, plus orbit trails ----------
  function drawCanvas() {
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "source-over";
    const S = 40, a = well.alpha, M = well.M;
    const warp = (x, y) => {
      if (a < 0.002) return [x, y];
      const dx = well.x - x, dy = well.y - y, d = Math.hypot(dx, dy) || 1;
      const pull = Math.min(d * 0.6, (a * M * 5200) / (d + 70)); // embedding-diagram funnel
      return [x + (dx / d) * pull, y + (dy / d) * pull];
    };
    ctx.beginPath();
    const ox = (W % S) / 2, oy = (H % S) / 2;
    for (let x = ox; x <= W; x += S) { for (let y = -S; y <= H + S; y += 14) { const [px, py] = warp(x, y); y === -S ? ctx.moveTo(px, py) : ctx.lineTo(px, py); } }
    for (let y = oy; y <= H; y += S) { for (let x = -S; x <= W + S; x += 14) { const [px, py] = warp(x, y); x === -S ? ctx.moveTo(px, py) : ctx.lineTo(px, py); } }
    ctx.strokeStyle = ink; ctx.globalAlpha = 0.07 + 0.05 * a; ctx.lineWidth = 1; ctx.stroke();
    // vignette the grid like the scene kit does
    ctx.globalCompositeOperation = "destination-in"; ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.15, W / 2, H * 0.5, Math.max(W, H) * 0.62);
    g.addColorStop(0, "#000"); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "source-over";
    // trails
    ctx.lineWidth = 1; ctx.lineCap = "round"; ctx.strokeStyle = ink;
    for (const b of bodies) {
      const t = b.trail, L = t.length / 2; if (L < 2) continue;
      for (let i = 1; i < L; i++) {
        ctx.globalAlpha = (i / L) * 0.45;
        ctx.beginPath(); ctx.moveTo(t[i * 2 - 2], t[i * 2 - 1]); ctx.lineTo(t[i * 2], t[i * 2 + 1]); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  const drawWell = () => {
    wellEl.style.transform = `translate3d(${well.x.toFixed(1)}px, ${well.y.toFixed(1)}px, 0)`;
    const s = 0.35 + 0.42 * clamp((well.M - 0.6) / 1.7, 0, 1);
    rings.forEach((r, i) => { r.style.transform = `rotate(${(well.t * (i === 1 ? 24 : -10)).toFixed(1)}deg) scale(${(s * (1 + 0.04 * Math.sin(well.t * 3 + i))).toFixed(3)})`; });
  };

  // ---------- input ----------
  const local = (e) => { const r = field.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onDown = (e) => {
    if (e.button > 0 || pointerId !== null) return;
    pointerId = e.pointerId;
    const [x, y] = local(e);
    if (e.pointerType === "mouse") { e.preventDefault(); begin(x, y); field.setPointerCapture?.(e.pointerId); }
    else {
      pressStart = [e.clientX, e.clientY];
      clearTimeout(pressTimer);
      pressTimer = setTimeout(() => { pressTimer = 0; begin(x, y); try { field.setPointerCapture(e.pointerId); } catch (_) { /* pointer gone */ } }, HOLD_DELAY_TOUCH);
    }
  };
  const onMove = (e) => {
    if (e.pointerId !== pointerId) return;
    if (pressTimer && pressStart && Math.hypot(e.clientX - pressStart[0], e.clientY - pressStart[1]) > 10) { clearTimeout(pressTimer); pressTimer = 0; }
    if (well.holding && !still) { const [x, y] = local(e); well.tx = x; well.ty = y; }
  };
  const onUp = (e) => {
    if (e.pointerId !== pointerId) return;
    pointerId = null; clearTimeout(pressTimer); pressTimer = 0; release();
  };
  const onTouchMove = (e) => { if (well.holding) e.preventDefault(); }; // hold owns the finger; before that, the page scrolls
  const onClickCapture = (e) => { if (suppressClick) { e.preventDefault(); e.stopPropagation(); suppressClick = false; } };
  const onContext = (e) => { if (well.holding || pressTimer) e.preventDefault(); };
  const onKeyDown = (e) => {
    if (e.key !== " " || e.repeat && well.holding) { if (e.key === " " && well.holding) e.preventDefault(); return; }
    e.preventDefault();
    if (well.holding) return;
    let x = W / 2, y = H / 2;
    const it = e.target.closest?.(".gw-item");
    if (it) { const b = bodies.find((q) => q.el === it); if (b) { x = b.sx; y = b.sy; } }
    begin(x, y);
  };
  const onKeyUp = (e) => { if (e.key === " " && well.holding && pointerId === null) { e.preventDefault(); release(); suppressClick = true; } };
  const onSeg = (e) => {
    const b = e.target.closest("[data-gw-mode]"); if (!b) return;
    mode = b.dataset.gwMode;
    root.querySelectorAll("[data-gw-mode]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  };
  const onBlur = () => { if (pointerId === null) release(); };

  field.addEventListener("pointerdown", onDown);
  field.addEventListener("pointermove", onMove);
  field.addEventListener("pointerup", onUp);
  field.addEventListener("pointercancel", onUp);
  field.addEventListener("lostpointercapture", onUp);
  field.addEventListener("touchmove", onTouchMove, { passive: false });
  field.addEventListener("click", onClickCapture, true);
  field.addEventListener("contextmenu", onContext);
  field.addEventListener("keydown", onKeyDown);
  field.addEventListener("keyup", onKeyUp);
  field.addEventListener("focusout", onBlur);
  root.addEventListener("click", onSeg);

  const mo = new MutationObserver(readColors);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  readColors();
  let raf = 0, alive = true;
  const remeasure = () => { bodies.sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1)); measure(); };
  host.addEventListener("gw:remeasure", remeasure);
  const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); });
  ro.observe(field);
  measure();
  document.fonts?.ready?.then(() => { if (alive) measure(); });

  let stop = () => {};
  if (!still) {
    let last = 0;
    stop = loopWhileVisible(host, (t) => {
      const dt = Math.min(0.033, last ? t - last : 0.016); last = t;
      step(dt);
      if (well.holding || well.alpha > 0.01) drawWell();
      if (dirty > 0) { dirty--; drawCanvas(); }
    });
  } else drawCanvas();

  return () => {
    alive = false; stop(); ro.disconnect(); mo.disconnect(); cancelAnimationFrame(raf); clearTimeout(pressTimer);
    field.removeEventListener("pointerdown", onDown); field.removeEventListener("pointermove", onMove);
    field.removeEventListener("pointerup", onUp); field.removeEventListener("pointercancel", onUp); field.removeEventListener("lostpointercapture", onUp);
    field.removeEventListener("touchmove", onTouchMove); field.removeEventListener("click", onClickCapture, true);
    field.removeEventListener("contextmenu", onContext); field.removeEventListener("keydown", onKeyDown); field.removeEventListener("keyup", onKeyUp);
    field.removeEventListener("focusout", onBlur); root.removeEventListener("click", onSeg); host.removeEventListener("gw:remeasure", remeasure);
    field.removeAttribute("data-holding"); host.removeAttribute("data-active");
    bodies.forEach((b) => { b.el.style.transform = ""; b.el.removeAttribute("data-orbit"); b.el.removeAttribute("data-pulled"); b.el.parentElement?.removeAttribute("data-vacant"); });
  };
}
