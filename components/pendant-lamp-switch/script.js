import { clamp, reduced } from "../../js/core.js";

// Pendant Lamp Switch — world 600 × H (420, or 640 on narrow stages).
// Flex: verlet rope of NF segments from the ceiling rose; its last node is the shade (inverse mass 0.15 → heavy).
// Pull chain: lighter verlet rope pinned to a point on the shade (follows the shade's angle); last node = bead.
// Pulling the bead past the chain length + SLACK clicks the switch once per pull and drags the shade by the excess.
// Shade angle = direction of the last flex segment. Light cone / desk pool follow the angle. Filament: fast warm, slow fade.

const NF = 9, SF = 19, NC = 7, SC = 9, SLACK = 16, G = 1300;

export default function mount(root) {
  const host = root.querySelector(".ma-pendant-lamp-switch");
  if (!host) return () => {};
  const $ = (s) => host.querySelector(s);
  const roomEl = $("[data-pl-room]"), svg = $("[data-pl-svg]"), sw = $("[data-pl-switch]"), swT = $("[data-pl-switch-t]"), metaEl = $("[data-pl-meta]"), live = $("[data-pl-live]");
  const RM = reduced(), uid = "pl" + Math.random().toString(36).slice(2, 7);
  const offs = []; const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 600, H = 420, AX = 390;
  svg.innerHTML = `<defs>
      <linearGradient id="${uid}-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe2a6" stop-opacity=".55"/><stop offset="1" stop-color="#ffe2a6" stop-opacity="0"/></linearGradient>
      <radialGradient id="${uid}-p"><stop offset="0" stop-color="#fff1cc" stop-opacity=".9"/><stop offset="1" stop-color="#fff1cc" stop-opacity="0"/></radialGradient>
      <radialGradient id="${uid}-h"><stop offset="0" stop-color="#ffdf9a" stop-opacity=".8"/><stop offset="1" stop-color="#ffdf9a" stop-opacity="0"/></radialGradient></defs>
    <rect class="pl-desk" data-pl-desk x="0" width="600" height="80"/>
    <ellipse data-pl-pool rx="150" ry="22" fill="url(#${uid}-p)"/>
    <path data-pl-cone fill="url(#${uid}-c)"/>
    <rect class="pl-rose" data-pl-rose y="0" width="40" height="7" rx="2"/>
    <path class="pl-flex" data-pl-flex/><path class="pl-chain" data-pl-chain/>
    <g data-pl-shade><circle data-pl-halo r="70" fill="url(#${uid}-h)"/>
      <path class="pl-shade-in" data-pl-mouth d="M -38 34 Q 0 44 38 34 Q 0 30 -38 34 Z"/>
      <circle class="pl-bulb" data-pl-bulb cy="30" r="9"/>
      <path class="pl-shade" d="M -6 0 L 6 0 L 9 6 Q 36 14 40 34 Q 0 26 -40 34 Q -36 14 -9 6 Z"/></g>
    <circle class="pl-bead" data-pl-bead r="6"/><circle class="pl-hit" data-pl-beadhit r="22"/>
    <circle class="pl-hit" data-pl-shadehit r="42"/>`;
  const q = (s) => svg.querySelector(s);
  const flexP = q("[data-pl-flex]"), chainP = q("[data-pl-chain]"), shadeG = q("[data-pl-shade]"), bead = q("[data-pl-bead]"), beadHit = q("[data-pl-beadhit]"), shadeHit = q("[data-pl-shadehit]");
  const cone = q("[data-pl-cone]"), pool = q("[data-pl-pool]"), halo = q("[data-pl-halo]"), mouth = q("[data-pl-mouth]"), bulb = q("[data-pl-bulb]"), desk = q("[data-pl-desk]"), rose = q("[data-pl-rose]");

  const F = Array.from({ length: NF + 1 }, (_, i) => ({ x: AX, y: i * SF, px: AX, py: i * SF }));
  const C = Array.from({ length: NC + 1 }, (_, i) => ({ x: AX + 28, y: NF * SF + 30 + i * SC, px: AX + 28, py: NF * SF + 30 + i * SC }));
  let isOn = false, t = 0, ang = 0, raf = 0, last = 0, visible = true, beadDrag = null, shadeDrag = null, clicked = false, quiet = 0, scripted = 0;

  const layout = () => {
    const r = roomEl.getBoundingClientRect(); const narrow = r.width < 520;
    H = narrow ? 820 : 420; AX = narrow ? 300 : 390; svg.setAttribute("viewBox", `0 0 600 ${H}`);
    desk.setAttribute("y", H - 56); rose.setAttribute("x", AX - 20);
    F.forEach((p, i) => { p.x = p.px = AX; p.y = p.py = i * SF; });
    const s = shadeAnchor(); C.forEach((p, i) => { p.x = p.px = s.x; p.y = p.py = s.y + i * SC; });
    render();
  };
  const shadeAnchor = () => { const L = F[NF], ca = Math.cos(ang), sa = Math.sin(ang), lx = 26, ly = 30; return { x: L.x + lx * ca - ly * sa, y: L.y + lx * sa + ly * ca }; };

  const render = () => {
    flexP.setAttribute("d", "M" + F.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L"));
    const L = F[NF]; ang = Math.atan2(-(L.x - F[NF - 3].x), L.y - F[NF - 3].y);
    shadeG.setAttribute("transform", `translate(${L.x.toFixed(2)},${L.y.toFixed(2)}) rotate(${((ang * 180) / Math.PI).toFixed(2)})`);
    chainP.setAttribute("d", "M" + C.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L"));
    const b = C[NC]; bead.setAttribute("cx", b.x.toFixed(2)); bead.setAttribute("cy", b.y.toFixed(2)); beadHit.setAttribute("cx", b.x.toFixed(2)); beadHit.setAttribute("cy", b.y.toFixed(2));
    shadeHit.setAttribute("cx", L.x.toFixed(2)); shadeHit.setAttribute("cy", (L.y + 18).toFixed(2));
    // light: cone from the mouth along the shade axis, pool where it meets the desk
    const ca = Math.cos(ang), sa = Math.sin(ang), mx = L.x - 30 * sa, my = L.y + 32 * ca, len = H, spread = 0.52;
    const p1 = [L.x - 36 * ca - 32 * sa, L.y - 36 * sa + 32 * ca], p2 = [L.x + 36 * ca - 32 * sa, L.y + 36 * sa + 32 * ca];
    const e1 = [mx + Math.sin(-ang - spread) * len, my + Math.cos(-ang - spread) * len], e2 = [mx + Math.sin(-ang + spread) * len, my + Math.cos(-ang + spread) * len];
    cone.setAttribute("d", `M${p1[0].toFixed(1)},${p1[1].toFixed(1)} L${p2[0].toFixed(1)},${p2[1].toFixed(1)} L${e2[0].toFixed(1)},${e2[1].toFixed(1)} L${e1[0].toFixed(1)},${e1[1].toFixed(1)} Z`);
    cone.setAttribute("transform", ""); cone.setAttribute("opacity", (t * 0.85).toFixed(3));
    const dy = H - 50 - my;
    pool.setAttribute("cx", clamp(mx - Math.tan(ang) * dy, -100, 700).toFixed(1)); pool.setAttribute("cy", (H - 50).toFixed(1)); pool.setAttribute("opacity", (t * 0.7).toFixed(3));
    halo.setAttribute("opacity", (t * 0.9).toFixed(3)); mouth.setAttribute("opacity", (0.25 + t * 0.75).toFixed(3)); bulb.setAttribute("opacity", (0.3 + t * 0.7).toFixed(3));
    const f = clamp((t - 0.25) / 0.25, 0, 1);
    host.style.setProperty("--pl-t", t.toFixed(4)); roomEl.style.setProperty("--pl-f", (f * f * (3 - 2 * f)).toFixed(4));
  };

  const click = (src) => {
    isOn = !isOn; sw.setAttribute("aria-checked", String(isOn));
    swT.textContent = isOn ? "Lamp on · light" : "Lamp off · dark"; metaEl.textContent = isOn ? "lamp on · light" : "lamp off · dark";
    live.textContent = isOn ? "Click. Lamp on, light theme." : "Click. Lamp off, dark theme.";
    host.dispatchEvent(new CustomEvent("pl:change", { bubbles: true, detail: { on: isOn, theme: isOn ? "light" : "dark", source: src } }));
    if (RM) { t = isOn ? 1 : 0; render(); }
  };

  let lastInput = 0;
  const step = (h) => {
    const h2 = h * h, idle = performance.now() - lastInput, cool = idle > 2600 ? Math.max(0.9, 1 - (idle - 2600) / 20000) : 1;
    for (let i = 1; i <= NF; i++) { const p = F[i], vx = (p.x - p.px) * 0.993 * cool, vy = (p.y - p.py) * 0.993 * cool; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + G * h2; }
    for (let i = 1; i <= NC; i++) { const p = C[i], vx = (p.x - p.px) * 0.978 * cool, vy = (p.y - p.py) * 0.978 * cool; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + G * h2; }
    const L = F[NF];
    if (shadeDrag) { L.x += (shadeDrag.x - L.x) * 0.3; L.y += (Math.min(shadeDrag.y, NF * SF + 6) - L.y) * 0.3; }
    let target = null;
    if (beadDrag) target = beadDrag; else if (scripted > 0) { const s = shadeAnchor(); target = { x: s.x, y: s.y + NC * SC + SLACK + 10 }; }
    for (let it = 0; it < 20; it++) {
      F[0].x = AX; F[0].y = 0;
      for (let i = 0; i < NF; i++) {
        const a = F[i], b = F[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, df = (d - SF) / d;
        const wa = i === 0 ? 0 : 1, wb = i + 1 === NF ? 0.3 : 1, s = wa + wb; a.x += dx * df * wa / s; a.y += dy * df * wa / s; b.x -= dx * df * wb / s; b.y -= dy * df * wb / s;
      }
      const s0 = shadeAnchor(); C[0].x = s0.x; C[0].y = s0.y;
      if (target) {
        const dx = target.x - s0.x, dy = target.y - s0.y, d = Math.hypot(dx, dy) || 1e-6, maxL = NC * SC + SLACK, ex = d - maxL;
        const bx = ex > 0 ? s0.x + dx / d * maxL : target.x, by = ex > 0 ? s0.y + dy / d * maxL : target.y;
        C[NC].x = bx; C[NC].y = by;
        if (ex > 0 && it === 0) { L.x += dx / d * Math.min(ex, 30) * 0.12; L.y += dy / d * Math.min(ex, 30) * 0.12; }
        if (d > NC * SC + SLACK * 0.75 && !clicked) { clicked = true; click(beadDrag ? "pull" : "switch"); }
      }
      for (let i = 0; i < NC; i++) {
        const a = C[i], b = C[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6;
        const df = (d - SC) / d, wa = i === 0 ? 0 : 1, wb = i + 1 === NC && target ? 0 : 1, s = wa + wb || 1;
        a.x += dx * df * wa / s; a.y += dy * df * wa / s; b.x -= dx * df * wb / s; b.y -= dy * df * wb / s;
      }
    }
    const tt = isOn ? 1 : 0; t += (tt - t) * (1 - Math.exp(-h / (tt > t ? 0.07 : 0.4)));
  };
  const tick = (now) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016); last = now;
    for (let k = 0; k < 3; k++) step(dt / 3);
    if (scripted > 0) { scripted -= dt; if (scripted <= 0) clicked = false; }
    render();
    let kin = 0; for (const p of F) kin = Math.max(kin, Math.abs(p.x - p.px) + Math.abs(p.y - p.py)); for (let i = 1; i <= NC; i++) kin = Math.max(kin, Math.abs(C[i].x - C[i].px) + Math.abs(C[i].y - C[i].py));
    const busy = beadDrag || shadeDrag || scripted > 0 || kin > 0.01 || Math.abs((isOn ? 1 : 0) - t) > 0.002;
    quiet = busy ? 0 : quiet + 1;  
    if (quiet > 24) { t = isOn ? 1 : 0; render(); last = 0; quiet = 0; return; }
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { lastInput = performance.now(); if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); };

  const toggle = () => { if (RM) { click("switch"); return; } clicked = false; scripted = 0.16; wake(); };
  on(sw, "click", toggle);

  const world = (e) => { const r = roomEl.getBoundingClientRect(), k = 600 / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }; };
  on(beadHit, "pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); beadDrag = { id: e.pointerId, ...world(e), y0: e.clientY, t0: performance.now() }; clicked = false; try { beadHit.setPointerCapture(e.pointerId); } catch (_) {} if (!RM) wake(); });
  on(beadHit, "pointermove", (e) => { if (!beadDrag || beadDrag.id !== e.pointerId) return; Object.assign(beadDrag, world(e)); wake(); });
  const bup = (e) => {
    if (!beadDrag || beadDrag.id !== e.pointerId) return; const tap = Math.abs(e.clientY - beadDrag.y0) < 4 && performance.now() - beadDrag.t0 < 300; beadDrag = null;
    if (RM) { if (tap || clicked) { if (!clicked) click("pull"); } clicked = false; return; }
    if (tap && !clicked) toggle(); else clicked = false; wake();
  };
  on(beadHit, "pointerup", bup); on(beadHit, "pointercancel", bup);
  on(shadeHit, "pointerdown", (e) => { if (e.button > 0 || RM) return; e.preventDefault(); shadeDrag = { id: e.pointerId, ...world(e) }; try { shadeHit.setPointerCapture(e.pointerId); } catch (_) {} wake(); });
  on(shadeHit, "pointermove", (e) => { if (!shadeDrag || shadeDrag.id !== e.pointerId) return; Object.assign(shadeDrag, world(e)); wake(); });
  const sup = (e) => { if (shadeDrag && shadeDrag.id === e.pointerId) { shadeDrag = null; wake(); } };
  on(shadeHit, "pointerup", sup); on(shadeHit, "pointercancel", sup);

  const ro = new ResizeObserver(() => { layout(); if (!RM) { F[NF].px -= 3; wake(); } }); ro.observe(roomEl);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) wake(); });
  layout();
  return () => { offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); raf = 0; svg.innerHTML = ""; host.style.removeProperty("--pl-t"); };
}
