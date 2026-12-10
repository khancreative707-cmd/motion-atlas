import { clamp, reduced } from "../../js/core.js";

// Cam Progress — an order tracker driven by a camshaft. Five cams share one shaft; each has a dwell–rise–dwell
// profile (cycloidal rise, y = h·(u − sin 2πu / 2π), zero velocity and acceleration at both ends) phased 60° after
// the one before, so turning the shaft lifts the steps one by one. Each follower is a mass on a return spring
// riding its cam with a unilateral contact (y ≥ cam): when the cam's deceleration over the nose exceeds what the
// spring can supply, the follower leaves the surface ("valve float"), flies, and lands with a bounce, which is what
// happens if you fling the shaft. The shaft is a flywheel on a servo when you press a button, free when you drag it.

const NS = "http://www.w3.org/2000/svg";
const N = 5, RB = 20, LIFT = 17, RISE = 40, CY = 262;
const XS = Array.from({ length: N }, (_, k) => 100 + k * 86);
const STEPS = ["Placed", "Packed", "Shipped", "Out for delivery", "Delivered"];
const KS = 200, PRE = 4, CF = 5;                          // follower return spring, preload, damping
const D = Math.PI / 180;
const start = (k) => 20 + 60 * k;                         // shaft angle (deg) where cam k starts its rise
const target = (n) => (n <= 0 ? 0 : 10 + 60 * n);        // shaft angle that shows n steps done
const liftAt = (k, sDeg) => {
  const s = ((sDeg % 360) + 360) % 360, a = start(k);
  let u;
  if (s < a) u = 0; else if (s < a + RISE) u = (s - a) / RISE; else if (s < 340) u = 1; else u = 1 - (s - 340) / 20;
  return LIFT * (u - Math.sin(2 * Math.PI * u) / (2 * Math.PI));
};

export default function mount(root) {
  const host = root.querySelector(".ma-cam-progress");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const layer = q("[data-cp-layer]"), svg = q(".cp-svg"), hit = q("[data-cp-hit]");
  const rows = [...host.querySelectorAll("[data-cp-steps] li")];
  const metaEl = q("[data-cp-meta]"), live = q("[data-cp-live]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };

  /* ---------- drawing ---------- */
  mk("line", { x1: 40, y1: CY, x2: 468, y2: CY, class: "cp-shaft" }, layer);
  mk("text", { x: 470, y: CY + 52, class: "cp-axis is-r" }, layer).textContent = "camshaft · 60° per step";
  const cams = XS.map((x, k) => {
    // guide bushing + follower
    mk("rect", { x: x - 9, y: 112, width: 18, height: 22, rx: 3, class: "cp-guide" }, layer);
    const fol = mk("g", {}, layer);
    mk("line", { x1: x, y1: 68, x2: x, y2: CY - RB - 8, class: "cp-rod" }, fol);
    mk("circle", { cx: x, cy: CY - RB - 8, r: 7, class: "cp-roller" }, fol);
    mk("circle", { cx: x, cy: CY - RB - 8, r: 2, class: "cp-roller-dot" }, fol);
    const flag = mk("g", { class: "cp-flag" }, fol);
    mk("rect", { x: x - 38, y: 44, width: 76, height: 24, rx: 12, class: "cp-flag-bg" }, flag);
    const ft = mk("text", { x, y: 56, class: "cp-flag-t" }, flag); ft.textContent = ["placed", "packed", "shipped", "out", "delivered"][k];
    const spring = mk("path", { class: "cp-spring" }, layer);
    const cam = mk("g", {}, layer);
    let d = "";
    for (let i = 0; i <= 180; i++) {
      const s = i * 2, a = -Math.PI / 2 - s * D, r = RB + liftAt(k, s);
      d += (i ? " L" : "M") + (Math.cos(a) * r).toFixed(2) + " " + (Math.sin(a) * r).toFixed(2);
    }
    mk("path", { d: d + " Z", class: "cp-cam" }, cam);
    mk("circle", { r: 8, class: "cp-hub" }, cam);
    mk("line", { x1: 0, y1: 0, x2: 0, y2: -RB + 6, class: "cp-key" }, cam);
    const float = mk("circle", { cx: x, cy: CY - RB - 8, r: 11, class: "cp-float" }, layer);
    return { x, k, fol, cam, spring, float, y: 0, vy: 0, air: 0, glow: 0 };
  });
  // the drive handwheel at the left end
  const wheel = mk("g", {}, layer);
  mk("circle", { r: 20, class: "cp-wheel" }, wheel);
  for (let i = 0; i < 4; i++) mk("line", { x1: 0, y1: 0, x2: Math.cos(i * Math.PI / 2) * 17, y2: Math.sin(i * Math.PI / 2) * 17, class: "cp-spoke" }, wheel);
  mk("circle", { cx: 0, cy: -14, r: 5, class: "cp-knob" }, wheel);

  /* ---------- state ---------- */
  let th = target(1), om = 0, aim = null, drag = null, raf = 0, last = 0, visible = true, shownN = -1, liveT = 0, touched = false;
  cams.forEach((c) => { c.y = liftAt(c.k, th); });
  const doneCount = () => cams.filter((c) => liftAt(c.k, th) > LIFT * 0.6).length;

  const render = () => {
    for (const c of cams) {
      c.cam.setAttribute("transform", `translate(${c.x} ${CY}) rotate(${th.toFixed(3)})`);
      c.fol.setAttribute("transform", `translate(0 ${(-c.y).toFixed(3)})`);
      // return spring between the guide and a collar on the rod
      const top = 134, collar = CY - RB - 22 - c.y, n = 6, h = (collar - top) / n;
      let sp = `M${c.x} ${top}`;
      for (let i = 1; i <= n; i++) sp += ` L${c.x + (i % 2 ? 9 : -9)} ${(top + h * (i - 0.5)).toFixed(2)}`;
      sp += ` L${c.x} ${collar.toFixed(2)}`;
      c.spring.setAttribute("d", sp);
      c.float.setAttribute("opacity", c.glow > 0 ? (c.glow * 0.9).toFixed(3) : "0");
      c.float.setAttribute("transform", `translate(0 ${(-c.y).toFixed(3)})`);
      c.fol.classList.toggle("is-up", c.y > LIFT * 0.6);
    }
    wheel.setAttribute("transform", `translate(40 ${CY}) rotate(${th.toFixed(3)})`);
    if (metaEl) metaEl.textContent = `shaft ${String(Math.round(((th % 360) + 360) % 360)).padStart(3, "0")}°`;
    const n = doneCount();
    if (n !== shownN) {
      shownN = n;
      rows.forEach((r, i) => { r.classList.toggle("is-done", i < n); r.classList.toggle("is-now", i === n - 1); });
      hit.setAttribute("aria-valuenow", String(n));
      hit.setAttribute("aria-valuetext", n ? `Step ${n} of ${N}: ${STEPS[n - 1]}` : "Not started");
      clearTimeout(liveT); liveT = setTimeout(() => { if (live) live.textContent = n ? `${STEPS[n - 1]}.` : "Not started."; }, 300);
      host.dispatchEvent(new CustomEvent("cp:change", { bubbles: true, detail: { step: n } }));
    }
  };

  /* ---------- simulation ---------- */
  const step = (h) => {
    if (!drag) {
      if (aim !== null) om += (60 * (aim - th) - 2 * Math.sqrt(60) * om) * h;
      else { const fr = 2 * om + Math.sign(om) * 40; om = Math.abs(om) < Math.abs(fr * h) ? 0 : om - fr * h; }
      th += om * h;
      if (th < 0) { th = 0; om = Math.abs(om) * 0.2; }
      if (th > 330) { th = 330; om = -Math.abs(om) * 0.2; }
    }
    for (const c of cams) {
      const s = liftAt(c.k, th);
      // free flight under the return spring, then a unilateral contact with the cam
      c.vy += (-KS * (c.y + PRE) - CF * c.vy) * h; c.y += c.vy * h;
      if (c.y <= s) {
        const camV = (liftAt(c.k, th + om * 1e-3) - s) / 1e-3;
        if (c.air > 0.04 && c.vy < camV - 25) { c.vy = camV + (camV - c.vy) * 0.3; c.glow = Math.max(c.glow, 0.5); } else c.vy = Math.max(c.vy, camV);
        c.y = s; c.air = 0;
      } else if (c.y > s + 0.6) { c.air += h; if (c.air > 0.03) c.glow = 1; }
      c.glow = Math.max(0, c.glow - h * 2.5);
    }
  };
  const restful = () => !drag && Math.abs(om) < 0.05 && (aim === null || Math.abs(aim - th) < 0.02) && cams.every((c) => Math.abs(c.y - liftAt(c.k, th)) < 0.02 && Math.abs(c.vy) < 0.5 && c.glow <= 0);
  const tick = (t) => {
    raf = 0;
    let dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    while (dt > 1e-6) { const hh = Math.min(dt, 1 / 480); step(hh); dt -= hh; }
    if (restful()) { if (aim !== null) { th = aim; aim = null; } om = 0; cams.forEach((c) => { c.y = liftAt(c.k, th); c.vy = 0; }); render(); return; }
    render();
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (RM && !drag) { if (aim !== null) { th = aim; aim = null; } om = 0; cams.forEach((c) => { c.y = liftAt(c.k, th); c.vy = 0; c.glow = 0; }); render(); return; }
    if (raf || !visible || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(tick);
  };

  /* ---------- controls ---------- */
  const touch = () => { if (!touched) { touched = true; host.classList.add("is-touched"); } };
  const go = (n) => { touch(); aim = target(clamp(n, 0, N)); kick(); };
  const cur = () => { const a = aim ?? th; let best = 0; for (let n = 0; n <= N; n++) if (Math.abs(target(n) - a) < Math.abs(target(best) - a)) best = n; return best; };
  on(q("[data-cp-next]"), "click", () => go(cur() + 1));
  on(q("[data-cp-back]"), "click", () => go(cur() - 1));
  on(q("[data-cp-all]"), "click", () => go(N));
  on(hit, "keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") go(cur() + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") go(cur() - 1);
    else if (e.key === "Home") go(0); else if (e.key === "End") go(N);
    else return;
    e.preventDefault();
  });
  // drag horizontally anywhere on the machine: the shaft turns like a rolling pin under your finger
  const scale = () => { const m = svg.getScreenCTM(); return m ? m.a : 1; };
  on(hit, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); touch();
    try { hit.setPointerCapture(e.pointerId); } catch {}
    aim = null; om = 0; drag = { id: e.pointerId, x: e.clientX, t: performance.now(), v: 0 };
    host.classList.add("is-drag"); kick();
  });
  on(hit, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now(), dt = Math.max(1, now - drag.t) / 1000; drag.t = now;
    const d = ((e.clientX - drag.x) / scale()) / (RB * D) * 0.5; drag.x = e.clientX;
    const prev = th; th = clamp(th + d, 0, 330); om = (th - prev) / dt;
    drag.v = drag.v * 0.5 + om * 0.5;
    if (RM) { cams.forEach((c) => { c.y = liftAt(c.k, th); }); render(); } else kick();
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    om = performance.now() - drag.t < 90 ? clamp(drag.v, -1500, 1500) : 0;
    try { hit.releasePointerCapture(drag.id); } catch {}
    drag = null; host.classList.remove("is-drag");
    if (RM) { th = target(cur()); render(); return; }
    // let it coast, then settle on the nearest step like a detent
    aim = null; kick();
    settleT = setTimeout(function chk() { if (!drag && aim === null) { if (Math.abs(om) < 30) { aim = target(cur()); kick(); } else settleT = setTimeout(chk, 120); } }, 120);
  };
  let settleT = 0;
  on(hit, "pointerup", end); on(hit, "pointercancel", end); on(hit, "lostpointercapture", end);

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !restful()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !restful()) kick(); });
  render();
  let introT = 0;
  if (!RM) introT = setTimeout(() => { if (!touched) { aim = target(2); kick(); } }, 1000);

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT); clearTimeout(introT); clearTimeout(settleT);
    layer.replaceChildren();
    rows.forEach((r) => r.classList.remove("is-done", "is-now"));
    host.classList.remove("is-drag", "is-touched");
    drag = null;
  };
}
