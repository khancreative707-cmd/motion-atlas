import { clamp, reduced } from "../../js/core.js";

// Geneva Pager — a carousel driven by a real external Geneva drive (Maltese cross). The crank turns continuously;
// its pin enters a slot only for (π − 2π/n) of every turn and drags the wheel exactly one slot (2π/n), then the
// locking disc rides in the wheel's concave flank and holds it dead still for the rest of the turn. Kinematics are
// exact: with centre distance C and pin radius a = C·sin(π/n), the wheel angle during engagement is
// φ = atan2(a·sin θ, a·cos θ − C) − π, which gives the mechanism's own soft start and peak mid-index.
// The crank is a flywheel: I(Θ)·Θ'' = τ − ½·I'(Θ)·Θ'² with I = I_crank + I_wheel·(dψ/dΘ)², so it feels heavy
// while the pin is in a slot and free in the dwell; viscous + Coulomb friction; a stop pin at the first/last page.
// If it is left mid-index, the wheel springs on to the nearer slot (that's where the pin's load pushes it).

const NS = "http://www.w3.org/2000/svg";
const N = 5;                                     // slots = pages
const C = 130, a = C * Math.sin(Math.PI / N);    // centre distance, pin radius
const BETA = Math.PI / 2 - Math.PI / N;          // half the engagement arc (driver)
const D = { x: 104, y: 160 }, G = { x: D.x + C, y: 160 };
const RG = 108, W = 7.2, RIN = C - a - 4, RC = 50, RL = 47, RR = 111, PIN = 6;
const PAGES = [
  { img: "dunes", t: "Dunes", d: "Wind does the editing." },
  { img: "forest", t: "Forest", d: "Fog, pines, no notifications." },
  { img: "ocean", t: "Ocean", d: "Dusk from four hundred feet." },
  { img: "night", t: "Night", d: "Rain makes every street neon." },
  { img: "stars", t: "Stars", d: "The longest exposure we own." },
];
const TAU = Math.PI * 2, STEP = TAU / N;
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
const dir = (t, r = 1) => [Math.cos(t) * r, Math.sin(t) * r];

// continuous page from total crank angle Θ (rest of page k at Θ = 2πk, pin pointing away from the wheel)
const pageOf = (Th) => {
  const k = Math.floor(Th / TAU), th = Th - TAU * k - Math.PI;
  if (th <= -BETA) return k;
  if (th >= BETA) return k + 1;
  const phi = wrap(Math.atan2(a * Math.sin(th), a * Math.cos(th) - C) - Math.PI);
  return k + (Math.PI / N - phi) / STEP;
};

function wheelPath() {
  const pts = [];
  const add = (p) => pts.push(p[0].toFixed(2) + " " + p[1].toFixed(2));
  const rr = Math.sqrt(RG * RG - W * W), half = Math.asin(W / RG);
  const delta = Math.acos((RG * RG + C * C - RC * RC) / (2 * RG * C));
  for (let k = 0; k < N; k++) {
    const s = k * STEP, m = s + STEP / 2;
    const ax = dir(s), px = dir(s + Math.PI / 2);
    const wall = (r, side) => [ax[0] * r + px[0] * W * side, ax[1] * r + px[1] * W * side];
    add(wall(rr, -1)); add(wall(RIN, -1));
    for (let i = 1; i < 12; i++) { const t = s - Math.PI / 2 - (i / 12) * Math.PI; add([ax[0] * RIN + Math.cos(t) * W, ax[1] * RIN + Math.sin(t) * W]); }
    add(wall(RIN, 1)); add(wall(rr, 1));
    for (let i = 0; i <= 6; i++) add(dir(s + half + (i / 6) * (m - delta - s - half), RG));
    const Q = dir(m, C), a0 = Math.atan2(RG * Math.sin(m - delta) - Q[1], RG * Math.cos(m - delta) - Q[0]), a1 = Math.atan2(RG * Math.sin(m + delta) - Q[1], RG * Math.cos(m + delta) - Q[0]);
    const da = wrap(a1 - a0);                                    // the inner arc spans ~107°, always the short way
    for (let i = 1; i < 16; i++) { const t = a0 + (i / 16) * da; add([Q[0] + Math.cos(t) * RC, Q[1] + Math.sin(t) * RC]); }
    for (let i = 0; i <= 6; i++) add(dir(m + delta + (i / 6) * (s + STEP - half - m - delta), RG));
  }
  return "M" + pts.join(" L") + " Z";
}
function lockPath() {                                            // locking disc minus the relief cut, pin side at +x
  const x = (RL * RL - RR * RR + C * C) / (2 * C), y = Math.sqrt(RL * RL - x * x);
  const t0 = Math.atan2(y, x), pts = [];
  for (let i = 0; i <= 36; i++) { const t = t0 + (i / 36) * (TAU - 2 * t0); pts.push([Math.cos(t) * RL, Math.sin(t) * RL]); }
  const r0 = Math.atan2(-y, x - C), r1 = Math.atan2(y, x - C);
  let da = r1 - r0; if (da < 0) da += TAU; da = da - TAU;        // the short arc through (C − RR, 0)
  if (Math.abs(da) > Math.PI) da += TAU;
  for (let i = 1; i < 14; i++) { const t = r0 + (i / 14) * da; pts.push([C + Math.cos(t) * RR, Math.sin(t) * RR]); }
  return "M" + pts.map((p) => p[0].toFixed(2) + " " + p[1].toFixed(2)).join(" L") + " Z";
}

export default function mount(root) {
  const host = root.querySelector(".ma-geneva-pager");
  if (!host) return () => {};
  const layer = host.querySelector("[data-gp-layer]");
  const svg = host.querySelector(".gp-svg");
  const hit = host.querySelector("[data-gp-hit]");
  const strip = host.querySelector("[data-gp-strip]");
  const ticks = host.querySelector("[data-gp-ticks]");
  const countEl = host.querySelector("[data-gp-count]");
  const textEl = host.querySelector("[data-gp-text]");
  const metaEl = host.querySelector("[data-gp-meta]");
  const live = host.querySelector("[data-gp-live]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };

  /* ---------- drawing ---------- */
  mk("circle", { cx: G.x, cy: G.y, r: RG + 5, class: "gp-ring" }, layer);
  const IX = -Math.PI / N;                                       // the reading window: an arm bisector in every dwell
  mk("path", { d: `M0 0 l9 -6 v12 z`, class: "gp-index", transform: `translate(${(G.x + Math.cos(IX) * (RG + 4)).toFixed(2)} ${(G.y + Math.sin(IX) * (RG + 4)).toFixed(2)}) rotate(${(IX * 180 / Math.PI).toFixed(2)})` }, layer);
  const wheel = mk("g", {}, layer);
  mk("path", { d: wheelPath(), class: "gp-wheel" }, wheel);
  mk("circle", { r: 22, class: "gp-wheel-hub" }, wheel);
  const nums = [];
  for (let j = 0; j < N; j++) {                                  // page numerals on the arms, upright when they reach the index
    const m = j * STEP + STEP / 2, p = dir(m, 80);
    const tx = mk("text", { x: p[0].toFixed(2), y: p[1].toFixed(2), class: "gp-num", transform: `rotate(${((m - IX) * 180 / Math.PI).toFixed(2)} ${p[0].toFixed(2)} ${p[1].toFixed(2)})` }, wheel);
    tx.textContent = String(((j - 1 + N) % N) + 1).padStart(2, "0");
    nums.push(tx);
  }
  mk("circle", { r: 4, class: "gp-axle" }, wheel);
  const crank = mk("g", {}, layer);
  mk("path", { d: lockPath(), class: "gp-lock" }, crank);
  mk("path", { d: `M0 -10 L${a - 4} -7.5 Q${a + 12} 0 ${a - 4} 7.5 L0 10 Z`, class: "gp-arm" }, crank);
  mk("circle", { r: 13, class: "gp-hub" }, crank);
  mk("circle", { cx: a, cy: 0, r: PIN + 3.5, class: "gp-pin-ring" }, crank);
  mk("circle", { cx: a, cy: 0, r: PIN, class: "gp-pin" }, crank);
  mk("circle", { r: 4, class: "gp-axle" }, crank);
  const halo = mk("circle", { cx: a, cy: 0, r: PIN + 3, class: "gp-halo" }, crank);

  const imgs = PAGES.map((p) => {
    const f = document.createElement("div"); f.className = "gp-slide";
    const im = document.createElement("img");
    im.src = new URL(`../../assets/img/${p.img}-sm.webp`, import.meta.url).href;
    im.alt = p.t; im.width = 480; im.height = 360; im.decoding = "async"; im.loading = "lazy"; im.draggable = false;
    f.append(im); strip.append(f); return f;
  });
  const tickEls = PAGES.map(() => { const i = document.createElement("i"); ticks.append(i); return i; });

  /* ---------- state ---------- */
  const TH_MIN = -(Math.PI - BETA) + 0.08, TH_MAX = TAU * (N - 1) + (Math.PI - BETA) - 0.08;
  let Th = 0, om = 0, aim = null, drag = null, raf = 0, last = 0, visible = true, touched = false, shown = -1, liveT = 0, bump = 0;

  const dPdTh = (x) => (pageOf(x + 1e-3) - pageOf(x - 1e-3)) / 2e-3;
  const inertia = (x) => 1 + 9 * (dPdTh(x) * STEP) ** 2;        // crank + reflected wheel/strip inertia
  const engaged = (x) => { const k = Math.floor(x / TAU), th = x - TAU * k - Math.PI; return Math.abs(th) < BETA; };

  const render = () => {
    const P = pageOf(Th);
    crank.setAttribute("transform", `translate(${D.x} ${D.y}) rotate(${(((Th - Math.PI) * 180) / Math.PI).toFixed(3)})`);
    const psi = Math.PI + Math.PI / N - P * STEP;               // the slot bisector faces the crank in every dwell
    wheel.setAttribute("transform", `translate(${G.x} ${G.y}) rotate(${((psi * 180) / Math.PI).toFixed(3)})`);
    strip.style.transform = `translate3d(${(-P * 100 / N).toFixed(4)}%,0,0)`;
    const sp = Math.abs(om * dPdTh(Th));                         // page speed → a little shutter-blur on the strip
    strip.style.filter = !RM && sp > 0.6 ? `blur(${Math.min(2.2, (sp - 0.6) * 0.9).toFixed(2)}px)` : "";
    const cur = clamp(Math.round(P), 0, N - 1);
    tickEls.forEach((t, i) => t.style.setProperty("--f", String(clamp(1 - Math.abs(P - i), 0, 1).toFixed(3))));
    const eng = engaged(Th);
    host.classList.toggle("is-indexing", eng);
    if (metaEl) metaEl.textContent = eng ? "indexing · pin in slot" : "dwell · locked";
    if (cur !== shown) {
      shown = cur;
      countEl.textContent = `${String(cur + 1).padStart(2, "0")} / ${String(N).padStart(2, "0")}`;
      textEl.querySelector(".gp-ptitle").textContent = PAGES[cur].t;
      textEl.querySelector(".gp-pdesc").textContent = PAGES[cur].d;
      imgs.forEach((f, i) => f.setAttribute("aria-hidden", String(i !== cur)));
      nums.forEach((t, j) => t.classList.toggle("is-on", ((j - 1 + N) % N) === cur));
      if (!RM) { textEl.classList.remove("is-in"); void textEl.offsetWidth; textEl.classList.add("is-in"); }
      hit.setAttribute("aria-valuenow", String(cur + 1));
      hit.setAttribute("aria-valuetext", `Page ${cur + 1} of ${N}, ${PAGES[cur].t}`);
      clearTimeout(liveT);
      liveT = setTimeout(() => { if (live) live.textContent = `Page ${cur + 1} of ${N}: ${PAGES[cur].t}.`; }, 350);
      host.dispatchEvent(new CustomEvent("gp:change", { bubbles: true, detail: { page: cur } }));
    }
    halo.setAttribute("opacity", bump > 0 ? bump.toFixed(3) : "0");
  };

  /* ---------- simulation ---------- */
  const step = (h) => {
    if (!drag) {
      const I = inertia(Th), dI = (inertia(Th + 1e-3) - inertia(Th - 1e-3)) / 2e-3;
      let tau;
      if (aim !== null) {
        tau = I * (34 * (aim - Th) - 2 * Math.sqrt(34) * om);   // the "turn" button is a motor with a critically damped servo
      } else {
        tau = -2.2 * om - Math.sign(om) * 0.6;
        if (engaged(Th) && Math.abs(om) < 2.2) {                 // left mid-index: the wheel's load rolls it to the nearer slot
          const k = Math.floor(Th / TAU), P = pageOf(Th) - k;
          const tgt = TAU * k + Math.PI + (P < 0.5 ? -BETA - 0.18 : BETA + 0.18);
          tau += 26 * (tgt - Th) - 4 * om;
        }
      }
      let acc = (tau - 0.5 * dI * om * om) / I;
      if (aim === null && Math.abs(om) < 0.02 && !engaged(Th) && Math.abs(acc) < 0.8) { om = 0; acc = 0; }
      om += acc * h; Th += om * h;
      if (Th < TH_MIN) { Th = TH_MIN; if (om < -0.5) bump = 1; om = -om * 0.3; if (aim !== null) aim = Math.max(aim, TH_MIN); }
      if (Th > TH_MAX) { Th = TH_MAX; if (om > 0.5) bump = 1; om = -om * 0.3; if (aim !== null) aim = Math.min(aim, TH_MAX); }
    }
    bump = Math.max(0, bump - h * 2.5);
  };
  const restful = () => !drag && Math.abs(om) < 0.01 && !engaged(Th) && (aim === null || Math.abs(aim - Th) < 0.002) && bump <= 0;
  const tick = (t) => {
    raf = 0;
    let dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    while (dt > 1e-6) { const h = Math.min(dt, 1 / 240); step(h); dt -= h; }
    if (restful()) { if (aim !== null) { Th = aim; aim = null; } om = 0; render(); return; }
    render();
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (RM) { if (aim !== null) { Th = aim; aim = null; } om = 0; render(); return; }
    if (raf || !visible || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(tick);
  };

  /* ---------- go to a page (buttons, keys, ticks) ---------- */
  const go = (delta, abs) => {
    touch();
    const base = aim !== null ? Math.round(aim / TAU) : clamp(Math.round(pageOf(Th)), 0, N - 1);
    const to = clamp(abs !== undefined ? abs : base + delta, 0, N - 1);
    if (to === base && aim === null && !engaged(Th)) { if (!RM) { bump = 1; om += delta * 1.2; kick(); } return; }
    aim = TAU * to; drag = null;
    kick();
  };
  on(host.querySelector("[data-gp-next]"), "click", () => go(1));
  on(host.querySelector("[data-gp-prev]"), "click", () => go(-1));
  on(hit, "keydown", (e) => {
    const k = e.key;
    if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown") go(1);
    else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") go(-1);
    else if (k === "Home") go(0, 0);
    else if (k === "End") go(0, N - 1);
    else return;
    e.preventDefault();
  });

  /* ---------- crank by hand ---------- */
  const touch = () => { if (!touched) { touched = true; host.classList.add("is-touched"); } };
  const angAt = (e) => { const m = svg.getScreenCTM(); if (!m) return null; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return Math.atan2(p.y - D.y, p.x - D.x); };
  on(hit, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); touch();
    hit.focus({ preventScroll: true });
    try { hit.setPointerCapture(e.pointerId); } catch {}
    const A0 = angAt(e); if (A0 === null) return;
    aim = null; om = 0;
    drag = { id: e.pointerId, a: A0, t: performance.now(), v: 0 };
    host.classList.add("is-drag");
    kick();
  });
  on(hit, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const A1 = angAt(e); if (A1 === null) return;
    const now = performance.now(), dt = Math.max(1, now - drag.t) / 1000;
    let d = wrap(A1 - drag.a); drag.a = A1; drag.t = now;
    // the hand feels the wheel: while the pin is in a slot, the reflected inertia makes the crank lag the finger a little
    d /= Math.sqrt(inertia(Th));
    const prev = Th;
    Th = clamp(Th + d, TH_MIN, TH_MAX);
    if (Th !== prev + d && Math.abs(d) > 0.02 && bump < 0.2) bump = 1;
    drag.v = drag.v * 0.6 + ((Th - prev) / dt) * 0.4;
    if (RM) render(); else kick();
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    om = performance.now() - drag.t < 90 ? clamp(drag.v, -30, 30) : 0;
    try { hit.releasePointerCapture(drag.id); } catch {}
    drag = null; host.classList.remove("is-drag");
    if (RM) {                                                     // reduced motion: finish the index you started, no coasting
      if (engaged(Th)) { const k = Math.floor(Th / TAU), P = pageOf(Th) - k; Th = TAU * k + Math.PI + (P < 0.5 ? -BETA - 0.18 : BETA + 0.18); }
      om = 0; render(); return;
    }
    kick();
  };
  on(hit, "pointerup", end); on(hit, "pointercancel", end); on(hit, "lostpointercapture", end);

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !restful()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !restful()) kick(); });

  render(); textEl.classList.remove("is-in");

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    layer.replaceChildren(); strip.replaceChildren(); ticks.replaceChildren();
    strip.style.transform = ""; strip.style.filter = "";
    host.classList.remove("is-drag", "is-touched", "is-indexing");
    drag = null;
  };
}
