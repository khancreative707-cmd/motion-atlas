import { clamp, reduced } from "../../js/core.js";

// Turnstile Gate — onboarding steps behind a tripod turnstile, seen from above. The three arms sit on an indexing
// cam: a detent torque τ = −K·sin(3φ) makes every 120° a rest and every 60° a hill, and a ratchet pawl stops the
// rotor going backwards past the rest it left. A solenoid lock holds the rotor at its rest (a hard stop 6° in) until
// the current step's task is done. Push the arm (drag it round the hub, or press Enter for a shove): locked, it
// thunks into the stop and springs back; unlocked, it has to be pushed over the 60° hill, then the cam pulls it
// into the next rest, carrying one person (you) through: one person per 120°, no tailgating.

const NS = "http://www.w3.org/2000/svg";
const HUB = { x: 130, y: 168 }, ARM = 122, D = Math.PI / 180;
const K = 900, C = 7;                              // detent strength (deg/s² scale) and pivot damping
const TASKS = [
  { q: "Name the workspace", v: "studio-khan" },
  { q: "Invite one teammate", v: "ayaan@studio.in" },
  { q: "Pick a home view", v: "board" },
];

export default function mount(root) {
  const host = root.querySelector(".ma-turnstile-gate");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const layer = q("[data-tg-layer]"), svg = q(".tg-svg"), hit = q("[data-tg-hit]");
  const rows = [...host.querySelectorAll("[data-tg-steps] li")];
  const qEl = q("[data-tg-q]"), vEl = q("[data-tg-v]"), doneBtn = q("[data-tg-done]"), task = q("[data-tg-task]");
  const metaEl = q("[data-tg-meta]"), live = q("[data-tg-live]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };

  /* ---------- drawing (top view) ---------- */
  mk("rect", { x: 150, y: 20, width: 190, height: 290, rx: 6, class: "tg-lane" }, layer);
  for (let y = 40; y < 300; y += 26) mk("line", { x1: 160, y1: y, x2: 330, y2: y, class: "tg-tread" }, layer);
  mk("text", { x: 245, y: 36, class: "tg-lbl" }, layer).textContent = "next step";
  mk("text", { x: 245, y: 302, class: "tg-lbl" }, layer).textContent = "you are here";
  mk("rect", { x: 342, y: 40, width: 46, height: 250, rx: 12, class: "tg-cab" }, layer);
  const trail = mk("g", {}, layer);
  const person = mk("g", {}, layer);
  mk("circle", { r: 22, class: "tg-shoulders" }, person);
  mk("circle", { r: 11, class: "tg-headdot" }, person);
  mk("path", { d: "M-5 -26 L0 -33 L5 -26", class: "tg-arrow" }, person);
  mk("rect", { x: 56, y: 92, width: 92, height: 152, rx: 16, class: "tg-cab" }, layer);
  const rotor = mk("g", {}, layer);
  for (let i = 0; i < 3; i++) {
    const a = i * 120;
    const arm = mk("g", { transform: `rotate(${a})` }, rotor);
    mk("rect", { x: 14, y: -5, width: ARM - 14, height: 10, rx: 5, class: "tg-arm" }, arm);
    mk("circle", { cx: ARM - 4, cy: 0, r: 7, class: "tg-tip" }, arm);
  }
  mk("circle", { r: 24, class: "tg-hub" }, rotor);
  mk("circle", { r: 4, class: "tg-hub-dot" }, rotor);
  const lockPin = mk("rect", { x: 76, y: 104, width: 34, height: 12, rx: 6, class: "tg-lock" }, layer);
  const lockT = mk("text", { x: 93, y: 134, class: "tg-lbl is-lock" }, layer);
  const counter = mk("text", { x: 365, y: 176, class: "tg-count" }, layer);
  mk("text", { x: 365, y: 196, class: "tg-lbl" }, layer).textContent = "passed";
  const bang = mk("circle", { cx: HUB.x, cy: HUB.y, r: 30, class: "tg-bang" }, layer);

  /* ---------- state ---------- */
  let f = 0, v = 0, idx = 0, unlocked = false, drag = null, raf = 0, last = 0, visible = true, thunk = 0, liveT = 0, touched = false, passed = 0;
  const rest = () => idx * 120;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { if (live) live.textContent = t; }, 80); };

  const render = () => {
    const sh = thunk > 0 ? Math.sin(performance.now() / 14) * thunk * 2 : 0;
    rotor.setAttribute("transform", `translate(${HUB.x + sh} ${HUB.y}) rotate(${(-f).toFixed(3)})`);
    // the person is carried by the arm sweeping the lane: progress through this 120°
    const p = clamp((f - rest()) / 120, 0, 1), e = p * p * (3 - 2 * p);
    person.setAttribute("transform", `translate(245 ${(250 - e * 175).toFixed(2)})`);
    person.setAttribute("opacity", (1 - Math.max(0, e - 0.85) * 4).toFixed(3));
    bang.setAttribute("opacity", thunk > 0 ? (thunk * 0.8).toFixed(3) : "0");
    lockPin.classList.toggle("is-open", unlocked || idx >= TASKS.length);
    lockT.textContent = unlocked || idx >= TASKS.length ? "free" : "locked";
    counter.textContent = String(passed).padStart(3, "0");
    if (metaEl) metaEl.textContent = `counter ${String(passed).padStart(3, "0")} · ${unlocked || idx >= TASKS.length ? "free" : "locked"}`;
  };
  const paintSteps = () => {
    rows.forEach((r, i) => { r.classList.toggle("is-done", i < idx); r.classList.toggle("is-on", i === idx); if (i === idx) r.setAttribute("aria-current", "step"); else r.removeAttribute("aria-current"); });
    if (idx < TASKS.length) {
      qEl.textContent = TASKS[idx].q; vEl.textContent = TASKS[idx].v;
      doneBtn.disabled = unlocked; doneBtn.textContent = unlocked ? "Unlocked ✓ · push" : "Done · unlock";
      task.hidden = false;
    } else task.hidden = true;
    host.classList.toggle("is-unlocked", unlocked);
    hit.setAttribute("aria-label", idx >= TASKS.length ? "Turnstile: you're through" : unlocked ? `Turnstile: unlocked, push to go to step ${idx + 2}` : `Turnstile: locked until "${TASKS[idx].q}" is done`);
  };
  const arrive = () => {
    idx++; passed++; unlocked = false;
    // a ghost of you stays on the far side of each gate you've passed
    mk("circle", { cx: 245 - 26 + passed * 13, cy: 64, r: 6, class: "tg-ghost" }, trail);
    paintSteps();
    say(idx >= TASKS.length ? "Through the gate. Setup complete." : `Step ${idx + 1}: ${TASKS[idx].q}. Locked until it's done.`);
    host.dispatchEvent(new CustomEvent("tg:pass", { bubbles: true, detail: { step: idx } }));
  };

  /* ---------- simulation ---------- */
  const free = () => unlocked || idx >= TASKS.length;
  const step = (h) => {
    if (!drag) {
      const a = -K * Math.sin(3 * (f - rest()) * D) - C * v;
      v += a * h; f += v * h;
    }
    // ratchet: never back past the rest it left
    if (f < rest()) { f = rest(); if (v < -30) thunk = Math.max(thunk, Math.min(0.6, -v / 400)); v = Math.max(0, -v * 0.2); }
    // solenoid: a hard stop 6° in while locked
    if (!free() && f > rest() + 6) { f = rest() + 6; if (v > 30) { thunk = Math.min(1, v / 300); say(`Locked. Finish "${TASKS[idx].q}" first.`); } v = -Math.abs(v) * 0.35; }
    if (f >= rest() + 118 && idx < TASKS.length) arrive();
    thunk = Math.max(0, thunk - h * 3);
  };
  const restful = () => !drag && Math.abs(v) < 0.5 && Math.abs(f - rest()) < 0.05 && thunk <= 0;
  const tick = (t) => {
    raf = 0;
    let dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    while (dt > 1e-6) { const hh = Math.min(dt, 1 / 240); step(hh); dt -= hh; }
    render();
    if (restful()) { f = rest(); v = 0; render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (raf || !visible || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(tick);
  };

  /* ---------- controls ---------- */
  const touch = () => { if (!touched) { touched = true; host.classList.add("is-touched"); } };
  const shove = () => {
    touch();
    if (RM) {
      if (free() && idx < TASKS.length) { f = rest() + 120; arrive(); f = rest(); }
      else if (!free()) say(`Locked. Finish "${TASKS[idx].q}" first.`);
      render(); return;
    }
    if (idx >= TASKS.length) { v = 160; kick(); return; }
    v = free() ? 760 : 220; kick();
  };
  on(doneBtn, "click", () => {
    if (idx >= TASKS.length || unlocked) return;
    unlocked = true; paintSteps(); render();
    say(`${TASKS[idx].q}: done. The gate is free, push through.`);
    host.dispatchEvent(new CustomEvent("tg:unlock", { bubbles: true, detail: { step: idx } }));
    hit.focus({ preventScroll: true });
  });
  on(hit, "keydown", (e) => { if (e.key === "Enter" || e.key === " " || e.key === "ArrowUp") { e.preventDefault(); shove(); } });

  const ang = (e) => { const m = svg.getScreenCTM(); if (!m) return null; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return -Math.atan2(p.y - HUB.y, p.x - HUB.x) / D; };
  on(hit, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); touch();
    try { hit.setPointerCapture(e.pointerId); } catch {}
    const a = ang(e); if (a === null) return;
    drag = { id: e.pointerId, a, t: performance.now(), v: 0, moved: 0 };
    v = 0; kick();
  });
  on(hit, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const a = ang(e); if (a === null) return;
    const now = performance.now(), dt = Math.max(1, now - drag.t) / 1000; drag.t = now;
    let d = a - drag.a; d = ((d + 540) % 360) - 180; drag.a = a;
    drag.moved += Math.abs(d);
    const prev = f; f += d; v = (f - prev) / dt;
    step(0); drag.v = drag.v * 0.5 + ((f - prev) / dt) * 0.5;
    if (RM) { if (f > rest() + 60 && free()) { arrive(); f = rest(); } render(); } else kick();
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag; drag = null;
    try { hit.releasePointerCapture(d.id); } catch {}
    if (d.moved < 3) { shove(); return; }
    v = performance.now() - d.t < 90 ? clamp(d.v, -600, 900) : 0;
    if (RM) { f = rest(); v = 0; render(); return; }
    kick();
  };
  on(hit, "pointerup", end); on(hit, "pointercancel", end); on(hit, "lostpointercapture", end);

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !restful()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !restful()) kick(); });
  paintSteps(); render();

  return () => {
    offs.forEach((fn) => fn());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    layer.replaceChildren();
    rows.forEach((r) => { r.classList.remove("is-done", "is-on"); r.removeAttribute("aria-current"); });
    host.classList.remove("is-touched", "is-unlocked"); task.hidden = false;
    drag = null;
  };
}
