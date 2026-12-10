import { clamp, reduced } from "../../js/core.js";

// Phototropic Vine Progress — progress grown as a stem that steers toward the light.
// The stem is laid down 3 px at a time at the tip. Each step the heading θ turns toward the light by phototropism
// (k_p·Δθ_light), upward by gravitropism (k_g·Δθ_up), plus circumnutation (a slow sinusoid in the tip's own clock), and
// the total turn is capped at KAPPA·ds — a growing tip cannot make a hairpin. Laid-down points never move again
// (lignified), so the path is the history of the light. Leaves are placed at alternating nodes; each leaf's scale is an
// underdamped spring toward its age-dependent size, so it unfurls with a small overshoot. Every third node gets a
// tendril, a coil whose winding grows with age. Unchecking prunes the stem back from the tip.

const KAPPA = 0.03, NODE = 30, DS = 3;

export default function mount(root) {
  const host = root.querySelector(".ma-plant-progress");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const pot = q("[data-pp-pot]"), cv = q("[data-pp-canvas]"), list = q("[data-pp-list]"), bar = q("[data-pp-bar]"), fill = q("[data-pp-fill]");
  const countEl = q("[data-pp-count]"), readout = q("[data-pp-readout]"), live = q("[data-pp-live]");
  const ctx = cv.getContext("2d");
  if (!ctx) return () => {};
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const boxes = [...list.querySelectorAll("input[type=checkbox]")];
  const STEPS = boxes.length;

  let W = 0, H = 0, dpr = 1, fg = "#f2f1ea", bg = "#131311", sx = 0, sy = 0, Lmax = 600;
  let pts = [], th = -Math.PI / 2, tipClock = 0, target = 0, grown = 0;
  let leaves = [], flower = { s: 0, v: 0, on: false };
  let light = { x: 0, y: 0 }, lightT = { x: 0, y: 0 }, pointerIn = false;
  let raf = 0, last = 0, visible = true, dead = false;

  const windowLight = () => ({ x: W - 43, y: 51 });
  const reset = () => {
    pts = [{ x: sx, y: sy }]; th = -Math.PI / 2; tipClock = 0; grown = 0; leaves = []; flower = { s: 0, v: 0, on: false };
  };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const growOne = () => {
    const p = pts[pts.length - 1];
    // keep the light inside the pot, and away from walls when the tip is near them
    let lx = light.x, ly = light.y;
    const toL = Math.atan2(ly - p.y, lx - p.x), dl = Math.hypot(lx - p.x, ly - p.y);
    tipClock += DS;
    let turn = wrap(toL - th) * (dl > 20 ? 0.09 : 0.01) + wrap(-Math.PI / 2 - th) * 0.02 + Math.sin(tipClock * 0.045) * 0.022;
    const m = 26; if (p.x < m) turn += wrap(0 - th) * 0.08; if (p.x > W - m) turn += wrap(Math.PI - th) * 0.08; if (p.y < m) turn += wrap(Math.PI / 2 - th) * 0.08;
    th += clamp(turn, -KAPPA * DS, KAPPA * DS);
    const np = { x: clamp(p.x + Math.cos(th) * DS, 6, W - 6), y: clamp(p.y + Math.sin(th) * DS, 6, H - 6), th };
    pts.push(np); grown += DS;
    const n = Math.floor(grown / NODE);
    if (grown % NODE < DS && n > 0) {
      const side = n % 2 ? 1 : -1;
      leaves.push({ i: pts.length - 1, side, s: RM ? 1 : 0, v: 0, tendril: n % 3 === 2, born: grown, wob: Math.random() * 0.3 });
    }
  };
  const prune = () => {
    if (pts.length <= 1) return;
    pts.pop(); grown -= DS; th = pts[pts.length - 1].th ?? -Math.PI / 2; tipClock -= DS;
    while (leaves.length && leaves[leaves.length - 1].i >= pts.length) leaves.pop();
  };

  const step = (dt) => {
    light.x += (lightT.x - light.x) * (1 - Math.exp(-dt * 5)); light.y += (lightT.y - light.y) * (1 - Math.exp(-dt * 5));
    const goal = target * Lmax;
    const rate = 170 * dt; let moved = false;
    if (grown < goal - DS / 2) { let n = Math.max(1, Math.round(Math.min(rate, goal - grown) / DS)); while (n-- > 0 && grown < goal - DS / 2) growOne(); moved = true; }
    else if (grown > goal + DS / 2) { let n = Math.max(1, Math.round(Math.min(rate * 1.6, grown - goal) / DS)); while (n-- > 0 && grown > goal + DS / 2) prune(); moved = true; }
    let e = 0;
    for (const lf of leaves) {
      const age = grown - lf.born, want = lf.tendril ? clamp(age / 90, 0, 1) : clamp(0.35 + age / 120, 0, 1);
      lf.v += ((want - lf.s) * 90 - lf.v * 7) * dt; lf.s += lf.v * dt; e += Math.abs(lf.v) + Math.abs(want - lf.s);
    }
    flower.on = target >= 1 && grown >= goal - DS;
    const fw = flower.on ? 1 : 0; flower.v += ((fw - flower.s) * 70 - flower.v * 6) * dt; flower.s += flower.v * dt; e += Math.abs(flower.v) + Math.abs(fw - flower.s);
    return moved || e > 0.01;
  };

  // ---------- draw ----------
  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    // light cone from source
    const g = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, Math.max(W, H) * 0.8);
    g.addColorStop(0, "rgba(208,255,65,.13)"); g.addColorStop(0.35, "rgba(208,255,65,.04)"); g.addColorStop(1, "rgba(208,255,65,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#d0ff41"; ctx.globalAlpha = pointerIn ? 0.9 : 0; ctx.beginPath(); ctx.arc(light.x, light.y, 5, 0, 6.2832); ctx.fill(); ctx.globalAlpha = 1;
    // stem: tapered, thicker where older
    const n = pts.length;
    ctx.strokeStyle = fg; ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (let i = 1; i < n; i++) {
      const age = (n - i) * DS;
      ctx.lineWidth = 1.2 + Math.min(4.2, age / 90);
      ctx.beginPath(); ctx.moveTo(pts[i - 1].x, pts[i - 1].y); ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
    }
    // leaves / tendrils
    for (const lf of leaves) {
      const p = pts[lf.i]; if (!p) continue;
      const a = (p.th ?? -Math.PI / 2) + lf.side * (0.95 + lf.wob);
      if (lf.tendril) tendril(p.x, p.y, a, lf.s, lf.side); else leaf(p.x, p.y, a, Math.max(0, lf.s));
    }
    // bud / flower at tip
    const tip = pts[n - 1];
    if (n > 1) { ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(tip.x, tip.y, 2.4, 0, 6.2832); ctx.fill(); }
    if (flower.s > 0.02) flowerAt(tip.x, tip.y, flower.s, tip.th ?? -Math.PI / 2);
    // pot
    const pw = Math.min(110, W * 0.36), ph = 58, px = sx - pw / 2, py = sy;
    ctx.fillStyle = fg; ctx.globalAlpha = 0.92;
    ctx.beginPath(); ctx.moveTo(px - 6, py); ctx.lineTo(px + pw + 6, py); ctx.lineTo(px + pw + 6, py + 12); ctx.lineTo(px - 6, py + 12); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(px, py + 12); ctx.lineTo(px + pw, py + 12); ctx.lineTo(px + pw - 12, py + ph); ctx.lineTo(px + 12, py + ph); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = bg; ctx.font = "500 10px 'Geist Mono', ui-monospace, monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(`${Math.round(target * STEPS)}/${STEPS}`, sx, py + 34);
  };
  const leaf = (x, y, a, s) => {
    const L = 26 * s, Wd = 9 * s; if (L < 0.5) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = fg; ctx.globalAlpha = 0.88;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(L * 0.3, -Wd, L * 0.75, -Wd * 0.9, L, 0); ctx.bezierCurveTo(L * 0.75, Wd * 0.9, L * 0.3, Wd, 0, 0); ctx.fill();
    ctx.globalAlpha = 0.7; ctx.strokeStyle = bg; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(1, 0); ctx.lineTo(L * 0.86, 0);
    for (let k = 1; k <= 3; k++) { const t = k / 4.2 * L; ctx.moveTo(t, 0); ctx.lineTo(t + L * 0.12, -Wd * 0.5); ctx.moveTo(t, 0); ctx.lineTo(t + L * 0.12, Wd * 0.5); }
    ctx.stroke(); ctx.restore(); ctx.globalAlpha = 1;
  };
  const tendril = (x, y, a, s, side) => {
    if (s < 0.02) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.strokeStyle = fg; ctx.lineWidth = 1; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.moveTo(0, 0);
    const turns = 1.6 * s, len = 16 + 10 * s; let px = 0, py = 0, ang = 0;
    for (let t = 0; t <= 1.0001; t += 0.04) { const kk = t * t * turns * 6.2832; ang = kk * side; const d = len * 0.04 * (1 - t * 0.6); px += Math.cos(ang) * d; py += Math.sin(ang) * d; ctx.lineTo(px, py); }
    ctx.stroke(); ctx.restore(); ctx.globalAlpha = 1;
  };
  const flowerAt = (x, y, s, a) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2); ctx.scale(s, s);
    ctx.fillStyle = "#d0ff41"; ctx.strokeStyle = "#171714"; ctx.lineWidth = 1;
    for (let k = 0; k < 5; k++) { ctx.save(); ctx.rotate(k * 1.2566); ctx.beginPath(); ctx.ellipse(0, -9, 5.5, 9, 0, 0, 6.2832); ctx.fill(); ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = "#171714"; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 6.2832); ctx.fill(); ctx.restore();
  };

  // ---------- loop ----------
  const tick = (now) => {
    raf = 0;
    if (!visible || dead) return;
    const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now;
    const more = step(dt); draw(); status();
    const lightMoving = Math.hypot(lightT.x - light.x, lightT.y - light.y) > 0.5;
    if (more || lightMoving) raf = requestAnimationFrame(tick);
  };
  function kick() { if (!raf && visible && !dead && !document.hidden) { if (RM) { instant(); return; } last = 0; raf = requestAnimationFrame(tick); } }
  const instant = () => { light = { ...lightT }; let guard = 4000; const goal = target * Lmax; while (Math.abs(grown - goal) > DS / 2 && guard--) { if (grown < goal) growOne(); else prune(); } leaves.forEach((l) => (l.s = l.tendril ? 1 : 1)); flower.s = target >= 1 ? 1 : 0; draw(); status(); };

  let lastStatus = "";
  const status = () => {
    const nl = leaves.filter((l) => !l.tendril).length;
    const s = `${Math.round(grown / 10)} cm · ${nl} leaves`; if (s !== lastStatus) { readout.textContent = s; lastStatus = s; }
  };
  const update = (announce) => {
    const done = boxes.filter((b) => b.checked).length; target = done / STEPS;
    countEl.textContent = `${done} of ${STEPS}`; bar.setAttribute("aria-valuenow", String(done)); fill.style.transform = `scaleX(${Math.max(0.0001, target)})`;
    if (announce) live.textContent = done === STEPS ? `All ${STEPS} done. It flowered.` : `${done} of ${STEPS} done${announce === "up" ? " · new growth toward the light" : " · pruned back"}.`;
    kick();
  };
  boxes.forEach((b) => on(b, "change", () => update(b.checked ? "up" : "down")));

  const local = (e) => { const r = pot.getBoundingClientRect(); return { x: clamp(e.clientX - r.left, 8, W - 8), y: clamp(e.clientY - r.top, 8, H - 8) }; };
  on(pot, "pointermove", (e) => { if (e.pointerType === "mouse" || e.buttons) { pointerIn = true; lightT = local(e); kick(); } });
  on(pot, "pointerdown", (e) => { pointerIn = true; lightT = local(e); kick(); });
  on(pot, "pointerleave", () => { pointerIn = false; lightT = windowLight(); kick(); });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(); });
  const resize = () => {
    const r = pot.getBoundingClientRect(); if (r.width < 2) return;
    const changed = Math.abs(r.width - W) > 1 || Math.abs(r.height - H) > 1;
    W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    fg = getComputedStyle(pot).color || fg; bg = getComputedStyle(host).getPropertyValue("--ma-canvas").trim() || bg;
    if (changed) {
      sx = W * 0.42; sy = H - 70; Lmax = Math.max(260, (sy - 30) * 1.45);
      if (!pointerIn) { lightT = windowLight(); light = { ...lightT }; }
      // regrow deterministically along the window light at the new size
      const keep = grown; reset(); const save = light; light = windowLight(); while (grown < keep - DS / 2 && grown < Lmax) growOne(); light = save;
      leaves.forEach((l) => (l.s = 1)); flower.s = target >= 1 && grown >= target * Lmax - DS ? 1 : 0;
    }
    draw(); status(); kick();
  };
  let roT = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(roT); roT = requestAnimationFrame(resize); });
  ro.observe(pot);

  resize(); update(false);
  return () => { dead = true; offs.forEach((f) => f()); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(roT); raf = 0; };
}
