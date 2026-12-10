import { clamp, reduced } from "../../js/core.js";

// Rotary Dial PIN — a finger-wheel with a finger stop. Holes sit on the plate at θd = STOP − (45 + 27·d)°; to dial d you
// haul that hole clockwise until it meets the stop, i.e. a plate rotation of at most 45 + 27·d degrees. On release a
// governor drives the plate home at a constant RETURN_SPEED; the digit registers if you reached the stop (≥ 94 %).

const STOP = 120;               // finger stop angle, degrees clockwise from 12 o'clock
const RETURN_SPEED = 300;       // governor, °/s
const STEP = 1 / 120;
const travel = (d) => 45 + 27 * (d === 0 ? 10 : d);
const holeAngle = (d) => STOP - travel(d);
const wrap = (a) => ((a + 180) % 360 + 360) % 360 - 180;

export default function mount(root) {
  const host = root.querySelector(".ma-rotary-dial");
  const card = host && host.querySelector("[data-rd-root]");
  if (!card) return () => {};
  const dial = host.querySelector("[data-rd-dial]");
  const plate = host.querySelector("[data-rd-plate]");
  const face = host.querySelector(".rd-face");
  const slots = [...host.querySelectorAll("[data-rd-slots] b")];
  const hub = host.querySelector("[data-rd-hub]");
  const stateEl = host.querySelector("[data-rd-state]");
  const readout = host.querySelector("[data-rd-readout]");
  const live = host.querySelector("[data-rd-live]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  const PIN = card.dataset.pin || "1969";
  const LEN = clamp(parseInt(card.dataset.length, 10) || PIN.length, 1, slots.length);
  card.style.setProperty("--rd-stop", STOP + "deg");
  dial.style.setProperty("--rd-stop", STOP + "deg");
  host.style.setProperty("--rd-stop", STOP + "deg");

  let entry = "";
  let rot = 0;                 // plate rotation, degrees clockwise
  let held = null;             // { d, id, startAng, startRot, acc, prev, max }
  let ret = null;              // { d, hit } governor return
  let auto = null;             // keyboard auto-dial: { d, max, phase }
  let raf = 0, last = 0, acc = 0, visible = true, locked = false;

  // holes on the plate and numerals on the face
  const holes = [];
  const fh = document.createDocumentFragment(), nf = document.createDocumentFragment();
  for (let n = 1; n <= 10; n++) {
    const d = n % 10, a = holeAngle(d);
    const h = document.createElement("span");
    h.className = "rd-hole"; h.dataset.d = d;
    h.style.left = (50 + Math.sin((a * Math.PI) / 180) * 34).toFixed(2) + "%";
    h.style.top = (50 - Math.cos((a * Math.PI) / 180) * 34).toFixed(2) + "%";
    fh.append(h); holes.push(h);
    const i = document.createElement("i");
    const s = document.createElement("span");
    s.textContent = d;
    const rr = 29.2; // same radius as the holes, in % of the dial (plate is inset 7%)
    s.style.left = (50 + Math.sin((a * Math.PI) / 180) * rr) + "%"; s.style.top = (50 - Math.cos((a * Math.PI) / 180) * rr) + "%";
    s.style.position = "absolute";
    i.style.left = "0"; i.style.top = "0";
    nf.append(s);
  }
  plate.append(fh); face.append(nf);
  face.style.position = "absolute";
  // numerals use absolute % positions on the (square) dial
  face.querySelectorAll("span").forEach((s) => { s.style.transform = "translate(-50%, -50%)"; s.style.font = "600 13px/1 var(--ma-font-mono)"; s.style.color = "var(--ma-fg-subtle)"; });

  const render = () => {
    plate.style.transform = `rotate(${rot.toFixed(2)}deg)`;
  };
  const paintSlots = () => {
    slots.forEach((b, i) => { b.classList.toggle("is-on", i < entry.length); b.toggleAttribute("data-on", i < entry.length); });
    readout.textContent = entry.length + " / " + LEN;
  };
  const say = (m) => { if (live) live.textContent = m; };

  const register = (d) => {
    if (locked) return;
    entry += d;
    hub.textContent = d;
    paintSlots();
    say(entry.length + " of " + LEN + " digits");
    if (entry.length >= LEN) judge();
  };
  const judge = () => {
    locked = true;
    const ok = entry === PIN;
    card.dispatchEvent(new CustomEvent("rd:entry", { bubbles: true, detail: { pin: entry, ok } }));
    host.classList.toggle("is-ok", ok); host.classList.toggle("is-bad", !ok);
    stateEl.textContent = ok ? "open" : "wrong code";
    say(ok ? "Code accepted, vault open" : "Wrong code");
    later(() => {
      entry = ""; locked = false; hub.textContent = "·";
      host.classList.remove("is-ok", "is-bad");
      stateEl.textContent = "dial a digit"; paintSlots();
    }, ok ? 2400 : 1100);
  };

  const step = () => {
    if (auto) {
      if (auto.phase === 0) { rot = Math.min(auto.max, rot + 700 * STEP); if (rot >= auto.max) { auto.phase = 1; } }
      else { rot -= RETURN_SPEED * STEP; if (rot <= 0) { rot = 0; register(auto.d); auto = null; } }
    } else if (ret) {
      rot -= RETURN_SPEED * STEP;
      // hole ticks as the plate returns (the pulse a real dial sends)
      if (rot <= 0) { rot = 0; if (ret.hit) register(ret.d); ret = null; }
    }
  };
  const frame = (t) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    if (!last) last = t;
    acc += Math.min(0.05, (t - last) / 1000); last = t;
    while (acc >= STEP) { step(); acc -= STEP; }
    render();
    if (auto || ret) raf = requestAnimationFrame(frame); else { last = 0; acc = 0; }
  };
  const kick = () => { if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };

  /* ---------- pointer: grab a hole, haul clockwise ---------- */
  const center = () => { const r = plate.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };
  const angAt = (e, c) => (Math.atan2(e.clientX - c.x, -(e.clientY - c.y)) * 180) / Math.PI;
  on(plate, "pointerdown", (e) => {
    if (e.button > 0 || locked || ret || auto) return;
    const c = center();
    const dist = Math.hypot(e.clientX - c.x, e.clientY - c.y) / c.r;
    if (dist < 0.33 || dist > 1.02) return;
    const a = angAt(e, c);
    // which hole is nearest the finger (angle on the plate right now)?
    let best = null, bd = 1e9;
    for (let d = 0; d <= 9; d++) { const dd = Math.abs(wrap(a - (holeAngle(d) + rot))); if (dd < bd) { bd = dd; best = d; } }
    if (bd > 16) return;
    e.preventDefault();
    plate.setPointerCapture?.(e.pointerId);
    held = { d: best, id: e.pointerId, prev: a, c, max: travel(best), startRot: rot };
    plate.classList.add("is-drag");
    holes[best === 0 ? 9 : best - 1].classList.add("is-hot");
  });
  on(plate, "pointermove", (e) => {
    if (!held || e.pointerId !== held.id) return;
    const a = angAt(e, held.c);
    rot = clamp(rot + wrap(a - held.prev), 0, held.max);
    held.prev = a;
    render();
  });
  const release = (e) => {
    if (!held || (e && e.pointerId !== held.id)) return;
    const h = held; held = null;
    plate.classList.remove("is-drag");
    holes.forEach((x) => x.classList.remove("is-hot"));
    const hit = rot >= h.max * 0.94;
    if (RM) { rot = 0; render(); if (hit) register(h.d); return; }
    ret = { d: h.d, hit }; kick();
  };
  on(plate, "pointerup", release); on(plate, "pointercancel", release); on(plate, "lostpointercapture", release);

  /* ---------- keyboard ---------- */
  on(dial, "keydown", (e) => {
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      if (locked || held || ret || auto) return;
      const d = +e.key;
      if (RM) { register(d); return; }
      auto = { d, max: travel(d), phase: 0 }; kick();
    } else if (e.key === "Backspace") {
      e.preventDefault();
      if (locked || !entry) return;
      entry = entry.slice(0, -1); hub.textContent = entry ? entry.slice(-1) : "·"; paintSlots(); say(entry.length + " of " + LEN + " digits");
    } else if (e.key === "Escape") {
      if (locked || !entry) return;
      entry = ""; hub.textContent = "·"; paintSlots(); say("cleared");
    }
  });

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && (auto || ret)) kick(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && (auto || ret)) kick(); });

  render(); paintSlots();
  return () => {
    offs.forEach((f) => f());
    io.disconnect(); cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    plate.replaceChildren(); face.replaceChildren();
    host.classList.remove("is-ok", "is-bad");
    held = ret = auto = null;
  };
}
