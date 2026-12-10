import { clamp, reduced } from "../../js/core.js";

// Drawer Pull Details — each drawer has extension x ∈ [0,1] and velocity v (units of full travel per second).
//  · hand: a damped spring that pulls past the stop (open) or pushes toward the carcass (close), released at the
//    stop / at the soft-close zone, like a real hand letting go;
//  · runners: Coulomb + viscous friction; rubber end stop at x = 1 (restitution .18);
//  · soft-close (x < ZONE): overdamped spring + hydraulic damper draws it shut slowly whatever the entry speed;
//  · anti-tip interlock: while one drawer is outside the zone, the others are locked (a pull only rattles them);
//  · contents: offset o on a loose spring driven by −acceleration, so they slide and settle after the drawer.

const DRAWERS = [
  { id: "materials", label: "Materials", body: "Solid European oak, oiled not lacquered. Dovetailed boxes, beech runners, brass pulls that will tarnish honestly.", chips: ["fsc oak", "hardwax oil", "brass"] },
  { id: "dimensions", label: "Dimensions", body: "120 × 48 × 86 cm. Drawers are 41 cm deep and take a folded duvet, or a lot of cables you're keeping just in case.", chips: ["120 w", "48 d", "86 h", "54 kg"] },
  { id: "delivery", label: "Delivery", body: "Built to order in six weeks, delivered by two people who carry it upstairs and take the packaging away with them.", chips: ["6 weeks", "white glove", "eu only"] },
  { id: "care", label: "Aftercare", body: "Wipe with a damp cloth, re-oil once a year. 30 days to change your mind; ten years on the joinery either way.", chips: ["30-day returns", "10-yr joinery"] },
];
const ZONE = 0.2;
let uid = 0;

export default function mount(root) {
  const host = root.querySelector(".ma-drawer-pull-details");
  if (!host) return () => {};
  const list = host.querySelector("[data-dp-drawers]"), live = host.querySelector("[data-dp-live]"), metaEl = host.querySelector("[data-dp-meta]");
  const RM = reduced(), id = `dp${++uid}${Math.random().toString(36).slice(2, 6)}`;
  const offs = []; const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  const D = DRAWERS.map((d, i) => {
    const el = document.createElement("div"); el.className = "dp-drawer";
    el.innerHTML = `<button type="button" class="dp-front" id="${id}-f${i}" aria-expanded="false" aria-controls="${id}-r${i}">
        <span class="dp-n">0${i + 1}</span><span class="dp-label">${d.label}</span><span class="dp-pull" aria-hidden="true"></span></button>
      <div class="dp-region" id="${id}-r${i}" role="region" aria-labelledby="${id}-f${i}" hidden><div class="dp-box"><div class="dp-in">
        <p class="dp-body">${d.body}</p><div class="dp-chips">${d.chips.map((c) => `<span class="dp-chip">${c}</span>`).join("")}</div></div></div></div>`;
    list.appendChild(el);
    return { el, front: el.firstElementChild, region: el.lastElementChild, inner: el.querySelector(".dp-in"), x: 0, v: 0, hand: 0, o: 0, ov: 0, prevV: 0, h: 0, open: false, drag: null };
  });
  let raf = 0, last = 0, visible = true, pending = -1;

  const measure = () => D.forEach((d) => { const hid = d.region.hidden; if (hid) d.region.hidden = false; d.h = d.region.firstElementChild.offsetHeight || d.h; if (hid) d.region.hidden = true; });
  const blocker = (i) => D.findIndex((d, j) => j !== i && d.x > ZONE * 0.9);

  const render = (d) => {
    const show = d.x > 0.001;
    if (d.region.hidden === show) d.region.hidden = !show;
    d.region.style.height = (d.x * d.h).toFixed(1) + "px";
    d.el.style.setProperty("--x", d.x.toFixed(4));
    d.inner.style.transform = `translate3d(0,${(d.o - (1 - d.x) * 18).toFixed(2)}px,0)`;
  };
  const setState = (i, open) => {
    const d = D[i]; if (d.open === open) return; d.open = open;
    d.el.classList.toggle("is-open", open); d.front.setAttribute("aria-expanded", String(open));
    live.textContent = `${DRAWERS[i].label} ${open ? "open" : "closed"}.`;
    const o = D.findIndex((q) => q.open); metaEl.textContent = o < 0 ? "all drawers shut" : `drawer 0${o + 1} · out`;
    host.dispatchEvent(new CustomEvent("dp:toggle", { bubbles: true, detail: { index: i, id: DRAWERS[i].id, open } }));
  };

  const step = (d, i, h) => {
    let a;
    const locked = blocker(i) >= 0;
    if (d.drag) a = 500 * (d.drag.x - d.x) - 2 * Math.sqrt(500) * 0.9 * d.v;
    else if (d.hand > 0) a = 70 * (1.12 - d.x) - 2 * Math.sqrt(70) * 0.75 * d.v;
    else if (d.hand < 0) a = 70 * (-0.05 - d.x) - 2 * Math.sqrt(70) * 0.75 * d.v;
    else if (d.x < ZONE) a = -60 * d.x - 18 * d.v;               // soft-close: ζ ≈ 1.2 + hydraulic damper
    else a = -0.9 * d.v - (Math.abs(d.v) > 0.01 ? Math.sign(d.v) * 1.3 : 0);
    d.v += a * h;
    if (!d.drag && !d.hand && d.x >= ZONE && Math.abs(d.v) < 1.3 * h * 1.5) d.v = 0;
    d.x += d.v * h;
    if (locked && d.x > 0.035) { d.x = 0.035; if (d.v > 0) d.v = -d.v * 0.5; }
    if (d.x >= 1) { d.x = 1; if (d.v > 0) { d.v = -d.v * 0.18; } if (d.hand > 0) d.hand = 0; }
    if (d.x < ZONE && d.hand < 0) d.hand = 0;                    // let go at the damper
    if (d.x < 0) { d.x = 0; if (d.v < 0) d.v = 0; }
    const acc = (d.v - d.prevV) / h; d.prevV = d.v;
    d.ov += (-260 * d.o - 2 * Math.sqrt(260) * 0.32 * d.ov - clamp(acc, -400, 400) * 0.05 * (d.h / 100)) * h; d.o += d.ov * h;
    d.o = clamp(d.o, -10, 10);
  };

  const tick = (now) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016); last = now;
    let busy = false;
    D.forEach((d, i) => {
      for (let k = 0; k < 4; k++) step(d, i, dt / 4);
      if (d.x > 0.985 && !d.open) setState(i, true);
      if (d.x < 0.01 && d.open && !d.drag) setState(i, false);
      if (d.drag || d.hand || Math.abs(d.v) > 0.002 || (d.x > 0.0005 && d.x < ZONE) || Math.abs(d.o) > 0.05 || Math.abs(d.ov) > 0.5) busy = true;
      else if (d.x < ZONE) { d.x = 0; d.v = 0; }
      render(d);
    });
    if (pending >= 0 && blocker(pending) < 0) { D[pending].hand = 1; pending = -1; busy = true; }
    if (busy) raf = requestAnimationFrame(tick); else last = 0;
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); };

  const toggle = (i) => {
    const d = D[i], opening = !(d.open || d.x > 0.5 || d.hand > 0);
    measure();
    if (RM) {
      D.forEach((q, j) => { const t = j === i && opening ? 1 : 0; q.x = t; q.v = 0; q.hand = 0; q.o = q.ov = 0; render(q); setState(j, !!t); });
      return;
    }
    if (!opening) { d.hand = -1; pending = pending === i ? -1 : pending; wake(); return; }
    const b = blocker(i);
    if (b >= 0) { D.forEach((q, j) => { if (j !== i && (q.x > 0 || q.hand > 0)) q.hand = -1; }); pending = i; live.textContent = `Closing ${DRAWERS[b].label.toLowerCase()} first, one drawer at a time.`; }
    else d.hand = 1;
    wake();
  };

  D.forEach((d, i) => {
    on(d.front, "click", (e) => { if (d.dragged) { d.dragged = false; e.preventDefault(); return; } toggle(i); });
    on(d.front, "keydown", (e) => {
      const n = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: D.length - 1 }[e.key];
      if (n === undefined) return; e.preventDefault(); D[(n + D.length) % D.length].front.focus();
    });
    on(d.front, "pointerdown", (e) => {
      if (e.button > 0 || RM) return; measure();
      d.drag = { id: e.pointerId, y0: e.clientY, x0: d.x, x: d.x, moved: false }; d.hand = 0;
      try { d.front.setPointerCapture(e.pointerId); } catch (_) {}
    });
    on(d.front, "pointermove", (e) => {
      if (!d.drag || d.drag.id !== e.pointerId) return; const dy = e.clientY - d.drag.y0;
      if (!d.drag.moved && Math.abs(dy) < 6) return;
      if (!d.drag.moved && blocker(i) >= 0) live.textContent = "Locked: one drawer at a time, so the chest can't tip.";
      d.drag.moved = true; d.drag.x = clamp(d.drag.x0 + dy / Math.max(80, d.h), -0.05, 1.08); wake();
    });
    const up = (e) => { if (!d.drag || d.drag.id !== e.pointerId) return; d.dragged = d.drag.moved; d.drag = null; wake(); };
    on(d.front, "pointerup", up); on(d.front, "pointercancel", up);
  });

  const ro = new ResizeObserver(() => { measure(); D.forEach(render); }); D.forEach((d) => ro.observe(d.region.firstElementChild));
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) wake(); });
  measure(); D[0].x = 1; D[0].open = true; D[0].el.classList.add("is-open"); D[0].front.setAttribute("aria-expanded", "true"); metaEl.textContent = "drawer 01 · out"; D.forEach(render);
  return () => { offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); raf = 0; list.innerHTML = ""; };
}
