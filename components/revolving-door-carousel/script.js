import { clamp, reduced } from "../../js/core.js";

// Revolving Door Carousel — plan view of a four-wing door. θ (rad, unbounded) and ω.
// Drag: an angular spring from the grabbed wing point to the finger, scaled by lever arm (r/R).
// Free: viscous bearing + quadratic governor brake + Coulomb friction + positioner τ = −k·sin 4θ (rest every 90°).
// Keys/buttons: door motor, an underdamped spring to the next quarter. Compartment q faces you when θ ≈ −q·π/2.

const img = (n) => new URL(`../../assets/img/${n}-sm.webp`, import.meta.url).href;
const WAYS = [
  { id: "lobby", title: "The <em>lobby</em>", plain: "The lobby", img: img("concrete"), line: "concrete, a long desk and one very patient concierge.", meta: "ground · open 24 h" },
  { id: "bar", title: "The <em>bar</em>", plain: "The bar", img: img("night"), line: "rain on the glass, neon in the puddles, a negroni that means it.", meta: "street side · from 18:00" },
  { id: "gallery", title: "The <em>gallery</em>", plain: "The gallery", img: img("sculpture"), line: "one vase, one spotlight, and a plinth with opinions.", meta: "mezzanine · free entry" },
  { id: "roof", title: "The <em>roof</em>", plain: "The roof", img: img("stars"), line: "the milky way, a ridge line, and blankets on request.", meta: "level 9 · after dark" },
];
const Q = Math.PI / 2, R = 150, D2R = Math.PI / 180;
let uid = 0;

export default function mount(root) {
  const host = root.querySelector(".ma-revolving-door-carousel");
  if (!host) return () => {};
  const $ = (s) => host.querySelector(s);
  const plan = $("[data-rd-plan]"), svg = $("[data-rd-svg]"), copy = $("[data-rd-copy]"), titleEl = $("[data-rd-title]"), lineEl = $("[data-rd-line]");
  const rmeta = $("[data-rd-roommeta]"), countEl = $("[data-rd-count]"), metaEl = $("[data-rd-meta]"), live = $("[data-rd-live]");
  const RM = reduced(), id = `rd${++uid}${Math.random().toString(36).slice(2, 6)}`;
  const offs = []; const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  // ---- build the plan
  const pt = (a, r) => `${(Math.cos(a * D2R) * r).toFixed(2)},${(Math.sin(a * D2R) * r).toFixed(2)}`;
  const arc = (a0, a1, r) => `M${pt(a0, r)} A${r} ${r} 0 0 1 ${pt(a1, r)}`;
  const head = (a, r) => { const t = pt(a, r), dx = Math.sin(a * D2R), dy = -Math.cos(a * D2R), h = (c, sn) => `l${(-(dx * c - dy * sn) * 7).toFixed(2)},${(-(dx * sn + dy * c) * 7).toFixed(2)}`; return `M${t} ${h(0.87, 0.5)} M${t} ${h(0.87, -0.5)}`; };
  const wedge = `M0,0 L${pt(45, R)} A${R} ${R} 0 0 1 ${pt(135, R)} Z`;
  let s = `<defs><clipPath id="${id}-w"><path d="${wedge}"/></clipPath></defs>
    <circle class="rd-floor" r="${R + 4}"/><circle class="rd-ring" r="176"/>
    <rect class="rd-mat" x="-46" y="171" width="92" height="7" rx="3.5"/>
    <text class="rd-label" y="196">in</text><text class="rd-label" y="-184">out</text>
    <path class="rd-arrow" d="${arc(-128, -102, 176)}"/><path class="rd-arrow" d="${head(-128, 176)}" />
    <g data-rd-door>`;
  WAYS.forEach((w, q) => {
    s += `<g transform="rotate(${q * 90})"><g clip-path="url(#${id}-w)"><image href="${w.img}" x="-112" y="-2" width="224" height="156" preserveAspectRatio="xMidYMid slice"/>
      <path class="rd-shade" d="${wedge}" data-rd-shade="${q}" opacity="0"/></g></g>`;
  });
  for (let k = 0; k < 4; k++) {
    const a = 45 + k * 90;
    s += `<g transform="rotate(${a})"><line class="rd-wing" x1="10" y1="0" x2="${R - 2}" y2="0"/><line class="rd-glass" x1="16" y1="-2.6" x2="${R - 6}" y2="-2.6"/>
      <line class="rd-bar" x1="96" y1="6" x2="126" y2="6"/><line class="rd-bar" x1="96" y1="-6" x2="126" y2="-6"/></g>`;
  }
  s += `<circle class="rd-post" r="11"/></g>
    <path class="rd-wall" d="${arc(-42, 42, R + 9)}"/><path class="rd-wall" d="${arc(138, 222, R + 9)}"/>
    <path class="rd-wall-hi" d="${arc(-42, 42, R + 4)}"/><path class="rd-wall-hi" d="${arc(138, 222, R + 4)}"/>`;
  svg.innerHTML = s;
  const door = svg.querySelector("[data-rd-door]"), shades = [...svg.querySelectorAll("[data-rd-shade]")];

  // ---- state
  let th = 0, om = 0, mode = "rest", target = 0, raf = 0, last = 0, visible = true, drag = null, active = -1, shown = -1;
  const idxOf = (t) => ((Math.round(-t / Q) % 4) + 4) % 4;

  const render = () => {
    door.setAttribute("transform", `rotate(${(th / D2R).toFixed(3)})`);
    for (let q = 0; q < 4; q++) {
      const f = Math.cos(q * Q + th); // 1 when compartment q faces the entrance
      shades[q].setAttribute("opacity", (0.66 * Math.pow(1 - Math.max(0, f), 1.3)).toFixed(3));
    }
    metaEl.textContent = `${Math.abs(om * 60 / (2 * Math.PI)).toFixed(1)} rpm`;
    const n = idxOf(th); if (n !== shown) { shown = n; countEl.textContent = `0${n + 1} / 04`; }
  };
  const show = (n, quiet) => {
    const w = WAYS[n]; titleEl.innerHTML = w.title; lineEl.textContent = w.line; rmeta.textContent = w.meta;
    if (!RM) { copy.classList.remove("is-in"); void copy.offsetWidth; copy.classList.add("is-in"); }
    if (!quiet) { live.textContent = `${w.plain} is facing you. ${w.meta}.`; host.dispatchEvent(new CustomEvent("rd:change", { bubbles: true, detail: { index: n, id: w.id, title: w.plain } })); }
  };
  const park = () => { const n = idxOf(th); if (n !== active) { active = n; show(n); } };

  const step = (h) => {
    let a;
    if (drag) {
      const err = drag.phi - drag.g - th, k = 320 * drag.lever;
      a = k * err - 2 * Math.sqrt(k) * 0.7 * om;
    } else if (mode === "motor") {
      a = 38 * (target - th) - 2 * Math.sqrt(38) * 0.52 * om;
    } else {
      a = -0.35 * om - 0.2 * om * Math.abs(om) - (Math.abs(om) > 0.02 ? Math.sign(om) * 0.45 : 0) - 3.2 * Math.sin(4 * th);
    }
    om += a * h; om = clamp(om, -14, 14); th += om * h;
  };
  const tick = (now) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016); last = now;
    for (let k = 0; k < 4; k++) step(dt / 4);
    if (!drag && mode === "free" && Math.abs(om) < 0.09) { mode = "motor"; target = Math.round(th / Q) * Q; }
    render();
    if (!drag && mode === "motor" && Math.abs(target - th) < 0.0015 && Math.abs(om) < 0.01) { th = target; om = 0; mode = "rest"; render(); park(); last = 0; return; }
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); };

  const push = (d) => {
    const base = mode === "motor" ? target : Math.round(th / Q) * Q;
    target = base - d * Q;
    if (RM) { th = target; om = 0; mode = "rest"; render(); park(); plan.animate?.([{ opacity: .4 }, { opacity: 1 }], { duration: 240 }); return; }
    mode = "motor"; wake();
  };

  // ---- pointer
  const local = (e) => { const r = plan.getBoundingClientRect(); const sc = 400 / r.width; return { x: (e.clientX - r.left) * sc - 200, y: (e.clientY - r.top) * sc - 200 }; };
  on(plan, "pointerdown", (e) => {
    if (e.button > 0) return; const p = local(e), r = Math.hypot(p.x, p.y); if (r > R + 14) return;
    const a = Math.atan2(p.y, p.x);
    drag = { id: e.pointerId, raw: a, phi: a, g: a - th, lever: 0.2 + 0.8 * clamp(r / R, 0, 1) };
    plan.classList.add("is-grab"); try { plan.setPointerCapture(e.pointerId); } catch (_) {}
    if (RM) return; mode = "free"; wake();
  });
  on(plan, "pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return; const p = local(e), a = Math.atan2(p.y, p.x);
    let d = a - drag.raw; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    drag.raw = a; drag.phi += d; drag.lever = 0.2 + 0.8 * clamp(Math.hypot(p.x, p.y) / R, 0, 1);
    if (RM) { th = drag.phi - drag.g; render(); return; }
    wake();
  });
  const up = (e) => {
    if (!drag || drag.id !== e.pointerId) return; drag = null; plan.classList.remove("is-grab");
    if (RM) { th = Math.round(th / Q) * Q; render(); park(); return; }
    mode = "free"; wake();
  };
  on(plan, "pointerup", up); on(plan, "pointercancel", up);
  on(plan, "keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); push(1); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); push(-1); }
  });
  on($("[data-rd-prev]"), "click", () => push(-1));
  on($("[data-rd-next]"), "click", () => push(1));
  on($("[data-rd-go]"), "click", () => { live.textContent = `Stepping into ${WAYS[active].plain.toLowerCase()}.`; host.dispatchEvent(new CustomEvent("rd:enter", { bubbles: true, detail: { index: active, id: WAYS[active].id } })); });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && mode !== "rest") wake(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && mode !== "rest") wake(); });
  render(); active = 0; show(0, true);
  return () => { offs.forEach((f) => f()); io.disconnect(); cancelAnimationFrame(raf); raf = 0; svg.innerHTML = ""; };
}
