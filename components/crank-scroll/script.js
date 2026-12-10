import { clamp, reduced } from "../../js/core.js";

// Crank Scroll — a reading panel wound like a paper roll. A crank turns the take-up spool; paper speed is ω·r,
// and the spool's radius grows with the paper on it (conserved area: r² = r₀² + k·s). Solving ds = r·dφ gives an
// Archimedean spiral, r(φ) = r₀ + kφ/2, so s(φ) = (r(φ)² − r₀²)/k: the same crank turn scrolls more text the
// further you read, and the supply spool visibly thins as the take-up fattens. The crank is a flywheel
// (viscous + Coulomb friction) with hard stops at the start and the paper's end tab. Wheel, touch-drag on the
// paper and keys all drive the same crank angle, so the mechanism is always the truth.

const NS = "http://www.w3.org/2000/svg";
const R0 = 14;                                   // take-up radius when empty, in px of paper per radian
const RFULL = 40;                                // take-up radius with the whole roll on it
const VIS = 1.15;                                // px → svg units for the end view
const TU = { x: 85, y: 92 }, SU = { x: 85, y: 246 }, ARM = 58;

export default function mount(root) {
  const host = root.querySelector(".ma-crank-scroll");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const layer = q("[data-cs-layer]"), svg = q(".cs-svg"), crank = q("[data-cs-crank]");
  const win = q("[data-cs-window]"), paper = q("[data-cs-paper]");
  const pctEl = q("[data-cs-pct]"), secEl = q("[data-cs-sec]"), metaEl = q("[data-cs-meta]"), live = q("[data-cs-live]");
  const img = q("[data-cs-img]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };
  if (img) img.src = new URL("../../assets/img/concrete-sm.webp", import.meta.url).href;

  /* ---------- end-view drawing ---------- */
  mk("line", { x1: TU.x, y1: TU.y, x2: SU.x, y2: SU.y, class: "cs-frame" }, layer);
  const paperL = mk("path", { class: "cs-web" }, layer);
  const supply = mk("g", {}, layer), take = mk("g", {}, layer);
  const supplyDisc = mk("circle", { cx: SU.x, cy: SU.y, class: "cs-roll" }, supply);
  const supplyRings = mk("g", { class: "cs-rings" }, supply);
  mk("circle", { cx: SU.x, cy: SU.y, r: R0 * VIS - 2, class: "cs-core" }, supply);
  mk("circle", { cx: SU.x, cy: SU.y, r: 3, class: "cs-axle" }, supply);
  mk("line", { x1: SU.x, y1: SU.y - 5, x2: SU.x, y2: SU.y - R0 * VIS + 3, class: "cs-mark" }, supply);
  const takeDisc = mk("circle", { cx: TU.x, cy: TU.y, class: "cs-roll is-read" }, take);
  const takeRings = mk("g", { class: "cs-rings" }, take);
  mk("circle", { cx: TU.x, cy: TU.y, r: R0 * VIS - 2, class: "cs-core" }, take);
  mk("line", { x1: TU.x, y1: TU.y + 6, x2: TU.x, y2: TU.y + R0 * VIS - 3, class: "cs-mark" }, take);
  const lblU = mk("text", { x: SU.x, y: SU.y + 70, class: "cs-lbl" }, layer); lblU.textContent = "unread";
  const lblR = mk("text", { x: TU.x, y: TU.y - 66, class: "cs-lbl" }, layer); lblR.textContent = "read";
  const arm = mk("g", {}, layer);
  mk("path", { d: `M-5 0 L-3.4 ${-ARM} Q0 ${-ARM - 4} 3.4 ${-ARM} L5 0 Z`, class: "cs-arm" }, arm);
  mk("circle", { r: 9, class: "cs-hub" }, arm);
  mk("circle", { cx: 0, cy: -ARM, r: 10, class: "cs-knob" }, arm);
  mk("circle", { cx: 0, cy: -ARM, r: 3.2, class: "cs-knob-dot" }, arm);
  mk("circle", { r: 3, class: "cs-axle is-front" }, arm);
  const halo = mk("circle", { cx: 0, cy: -ARM, r: 10, class: "cs-halo" }, arm);

  /* ---------- state ---------- */
  let L = 1000, K = 1, PHMAX = 1, ph = 0, om = 0, aim = null, drag = null, raf = 0, last = 0, visible = true, touched = false;
  let heads = [], secShown = -1, liveT = 0, ringR = { t: -1, s: -1 }, endHit = 0;
  const rOf = (p) => R0 + (K * p) / 2;
  const sOf = (p) => (rOf(p) ** 2 - R0 * R0) / K;
  const phOf = (s) => (2 * (Math.sqrt(R0 * R0 + K * clamp(s, 0, L)) - R0)) / K;

  const measure = () => {
    const keep = L > 0 ? sOf(ph) / L : 0;
    L = Math.max(1, paper.scrollHeight - win.clientHeight);
    K = (RFULL * RFULL - R0 * R0) / L;
    PHMAX = phOf(L);
    ph = phOf(keep * L);
    heads = [...paper.querySelectorAll("[data-cs-h]")].map((h) => ({ y: h.offsetTop, t: h.textContent }));
  };

  const rings = (g, cx, cy, r, key) => {
    const rr = Math.round(r * 2) / 2;
    if (ringR[key] === rr) return;
    ringR[key] = rr;
    g.replaceChildren();
    for (let x = R0 * VIS + 4; x < rr - 1.5; x += 4) mk("circle", { cx, cy, r: x.toFixed(1) }, g);
  };

  const render = () => {
    const s = sOf(ph), rt = rOf(ph) * VIS, rs = Math.sqrt(R0 * R0 + K * (L - s)) * VIS;
    paper.style.transform = `translate3d(0,${(-s).toFixed(2)}px,0)`;
    takeDisc.setAttribute("r", rt.toFixed(2)); supplyDisc.setAttribute("r", rs.toFixed(2));
    rings(takeRings, TU.x, TU.y, rt, "t"); rings(supplyRings, SU.x, SU.y, rs, "s");
    take.setAttribute("transform", `rotate(${((ph * 180) / Math.PI).toFixed(2)} ${TU.x} ${TU.y})`);
    // the supply spool turns at the same paper speed over its own (shrinking) radius
    const sphi = (2 * (Math.sqrt(R0 * R0 + K * L) - Math.sqrt(R0 * R0 + K * (L - s)))) / K;
    supply.setAttribute("transform", `rotate(${((sphi * 180) / Math.PI).toFixed(2)} ${SU.x} ${SU.y})`);
    paperL.setAttribute("d", `M${(SU.x + rs).toFixed(2)} ${SU.y} L${(TU.x + rt).toFixed(2)} ${TU.y}`);
    arm.setAttribute("transform", `translate(${TU.x} ${TU.y}) rotate(${((ph * 180) / Math.PI).toFixed(2)})`);
    halo.setAttribute("opacity", endHit > 0 ? endHit.toFixed(3) : "0");
    const pct = Math.round((s / L) * 100);
    pctEl.textContent = String(pct).padStart(2, "0");
    crank.setAttribute("aria-valuenow", String(pct)); crank.setAttribute("aria-valuetext", `${pct}% read`);
    if (metaEl) metaEl.textContent = `1 turn = ${Math.round(2 * Math.PI * rOf(ph))} px`;
    let si = 0; for (let i = 0; i < heads.length; i++) if (heads[i].y <= s + 60) si = i;
    if (s >= L - 2) si = heads.length - 1;
    if (si !== secShown && heads.length) {
      secShown = si;
      secEl.textContent = `${si + 1} of ${heads.length} · ${heads[si].t.toLowerCase()}`;
      clearTimeout(liveT); liveT = setTimeout(() => { if (live) live.textContent = `Section ${si + 1} of ${heads.length}: ${heads[si].t}.`; }, 500);
    }
    host.classList.toggle("is-end", s >= L - 2);
  };

  /* ---------- simulation ---------- */
  const step = (h) => {
    if (drag) return;
    if (aim !== null) { aim = clamp(aim, 0, PHMAX); om += (120 * (aim - ph) - 22 * om) * h; }
    else { const fr = 2.4 * om + Math.sign(om) * 0.9; om = Math.abs(om) < Math.abs(fr * h) ? 0 : om - fr * h; }
    ph += om * h;
    if (ph < 0) { ph = 0; if (om < -1.5) endHit = 1; om = -om * 0.25; }
    if (ph > PHMAX) { ph = PHMAX; if (om > 1.5) endHit = 1; om = -om * 0.25; }
    endHit = Math.max(0, endHit - h * 2.2);
  };
  const restful = () => !drag && Math.abs(om) < 0.004 && (aim === null || Math.abs(aim - ph) < 5e-4) && endHit <= 0;
  const tick = (t) => {
    raf = 0;
    let dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    while (dt > 1e-6) { const hh = Math.min(dt, 1 / 240); step(hh); dt -= hh; }
    if (restful()) { if (aim !== null) { ph = clamp(aim, 0, PHMAX); aim = null; } om = 0; render(); return; }
    render();
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (RM) { if (aim !== null) { ph = clamp(aim, 0, PHMAX); aim = null; } om = 0; render(); return; }
    if (raf || !visible || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(tick);
  };
  const touch = () => { if (!touched) { touched = true; host.classList.add("is-touched"); } };
  const scrollBy = (px) => { touch(); const s = sOf(aim ?? ph); aim = phOf(s + px); kick(); };

  /* ---------- crank by hand ---------- */
  const ang = (e) => { const m = svg.getScreenCTM(); if (!m) return null; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return Math.atan2(p.x - TU.x, -(p.y - TU.y)); };
  on(crank, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); touch();
    try { crank.setPointerCapture(e.pointerId); } catch {}
    const a = ang(e); if (a === null) return;
    aim = null; om = 0; drag = { id: e.pointerId, el: crank, a, t: performance.now(), v: 0 };
    host.classList.add("is-drag"); kick();
  });
  const moveCrank = (e) => {
    if (!drag || e.pointerId !== drag.id || drag.el !== crank) return;
    const a = ang(e); if (a === null) return;
    const now = performance.now(), dt = Math.max(1, now - drag.t) / 1000; drag.t = now;
    const d = Math.atan2(Math.sin(a - drag.a), Math.cos(a - drag.a)); drag.a = a;
    const prev = ph; ph = clamp(ph + d, 0, PHMAX);
    if (ph !== prev + d && Math.abs(d) > 0.03 && endHit < 0.2) endHit = 1;
    drag.v = drag.v * 0.55 + ((ph - prev) / dt) * 0.45;
    if (RM) render(); else kick();
  };
  on(crank, "pointermove", moveCrank);

  // drag the paper itself (touch or mouse): the paper pulls the crank round
  on(win, "pointerdown", (e) => {
    if (e.button > 0 || e.pointerType === "mouse") return;      // mice use the wheel
    touch();
    try { win.setPointerCapture(e.pointerId); } catch {}
    aim = null; om = 0; drag = { id: e.pointerId, el: win, y: e.clientY, t: performance.now(), v: 0 };
    kick();
  });
  on(win, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id || drag.el !== win) return;
    const now = performance.now(), dt = Math.max(1, now - drag.t) / 1000; drag.t = now;
    const dy = drag.y - e.clientY; drag.y = e.clientY;
    const prev = ph; ph = phOf(sOf(ph) + dy);
    drag.v = drag.v * 0.55 + ((ph - prev) / dt) * 0.45;
    if (RM) render(); else kick();
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    om = performance.now() - drag.t < 90 ? clamp(drag.v, -25, 25) : 0;
    try { drag.el.releasePointerCapture(drag.id); } catch {}
    drag = null; host.classList.remove("is-drag");
    if (RM) { om = 0; render(); return; }
    kick();
  };
  for (const el of [crank, win]) { on(el, "pointerup", end); on(el, "pointercancel", end); on(el, "lostpointercapture", end); }

  on(win, "wheel", (e) => {
    const s = sOf(ph);
    if ((e.deltaY < 0 && s <= 0.5) || (e.deltaY > 0 && s >= L - 0.5)) return;   // let the page scroll past the ends
    e.preventDefault();
    scrollBy(e.deltaY * (e.deltaMode === 1 ? 32 : 1));
  }, { passive: false });
  const keys = (e) => {
    const k = e.key, page = win.clientHeight * 0.85;
    if (k === "ArrowDown" || k === "ArrowRight") scrollBy(48);
    else if (k === "ArrowUp" || k === "ArrowLeft") scrollBy(-48);
    else if (k === "PageDown" || k === " ") scrollBy(page);
    else if (k === "PageUp") scrollBy(-page);
    else if (k === "Home") { touch(); aim = 0; kick(); }
    else if (k === "End") { touch(); aim = PHMAX; kick(); }
    else return;
    e.preventDefault();
  };
  on(win, "keydown", keys); on(crank, "keydown", keys);

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(() => { measure(); render(); });
  ro.observe(win); ro.observe(paper);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !restful()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !restful()) kick(); });
  measure(); render();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    layer.replaceChildren();
    paper.style.transform = "";
    if (img) img.removeAttribute("src");
    host.classList.remove("is-drag", "is-touched", "is-end");
    drag = null;
  };
}
