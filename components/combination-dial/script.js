import { clamp, reduced } from "../../js/core.js";

// Combination Dial — a safe's dial as a PIN input. The dial is a flywheel: drag it round (the pointer's angle is
// unwrapped so you can spin past 360°), let go and it coasts on bearing friction while a sinusoidal detent torque
// (one notch per number) ratchets it and finally seats it dead on a number. Digits are read the way safes read them:
// the number where you REVERSE direction registers, right–left–right; the reversal after the third number tries the
// lock. Success retracts the bolts and swings the door; a wrong combination is a dull thunk and a shake.
// The face is drawn once to a canvas (DPR ≤ 1.5) and rotated with a transform; the light (sheen) stays put.

const FRICTION = 1.5;      // coast decay (1/s)
const DETENT_K = 520;      // detent stiffness (1/s²): how hard each notch pulls the dial onto a number
const HYST = 0.6;          // a reversal must travel this many numbers back before it counts (filters wobble)
const MIN_LEG = 0.9;       // a leg must cover at least this many numbers to register
const MAX_W = 1400;        // °/s
const STEP_DT = 1 / 120;
const NAMES = ["first", "second", "third"];

const mod = (a, n) => ((a % n) + n) % n;
const pad = (n) => String(n).padStart(2, "0");

export default function mount(root) {
  const host = root.querySelector(".ma-combination-dial");
  if (!host) return () => {};
  const safe = host.querySelector("[data-cd-safe]");
  const door = host.querySelector("[data-cd-door]");
  const dial = host.querySelector(".cd-dial");
  const canvas = host.querySelector(".cd-face");
  const index = host.querySelector(".cd-index");
  const numEl = host.querySelector("[data-cd-num]");
  const dirEl = host.querySelector("[data-cd-dir]");
  const slots = [...host.querySelectorAll("[data-cd-slot]")];
  const readout = host.querySelector("[data-cd-readout]");
  const live = host.querySelector("[data-cd-live]");
  const enterBtn = host.querySelector("[data-cd-enter]");
  const resetBtn = host.querySelector("[data-cd-reset]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  const N = clamp(parseInt(safe.dataset.numbers, 10) || 40, 10, 100);
  const STEP = 360 / N;
  const combo = (safe.dataset.combo || "24-8-31").split(/[^0-9]+/).filter(Boolean).slice(0, 3).map((v) => mod(parseInt(v, 10), N));
  dial.setAttribute("aria-valuemax", String(N - 1));

  let theta = 0, omega = 0, target = null;           // dial angle (° clockwise), angular velocity, glide target
  let drag = null, raf = 0, last = 0, acc = 0, visible = true, alive = true;
  let num = 0, lastClick = -1e9, shownNum = -1, shownHint = "";
  let entered = [], open = false, busy = false;
  // reversal tracking
  let legDir = 0, legStart = 0, extreme = 0, anchor = 0;

  const numAt = (a) => mod(Math.round(-a / STEP), N);
  const expected = () => (entered.length % 2 === 0 ? 1 : -1); // +1 = right (clockwise)
  const dirWord = (d) => (d > 0 ? "right" : "left");
  const say = (t) => { if (live) { live.textContent = ""; later(() => { live.textContent = t; }, 30); } };

  /* ---------- the face, drawn once per size ---------- */
  let faceSize = 0;
  const drawFace = () => {
    const size = Math.round(dial.clientWidth);
    if (!size) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    faceSize = size;
    canvas.width = Math.round(size * dpr); canvas.height = Math.round(size * dpr);
    const c = canvas.getContext("2d");
    if (!c) return;
    const R = size / 2;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, size, size);
    c.translate(R, R);
    // knurled rim
    let g = c.createLinearGradient(-R, -R, R, R);
    g.addColorStop(0, "#4a4a43"); g.addColorStop(0.5, "#24241f"); g.addColorStop(1, "#0f0f0d");
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fill();
    const K = Math.min(180, Math.round((Math.PI * 2 * R) / 3.6));
    for (let i = 0; i < K; i++) {
      const a = (i / K) * Math.PI * 2, b = a + Math.PI / K;
      c.strokeStyle = "rgba(255,255,255,.16)"; c.lineWidth = 1.1;
      c.beginPath(); c.moveTo(Math.cos(a) * R * 0.855, Math.sin(a) * R * 0.855); c.lineTo(Math.cos(a) * (R - 0.6), Math.sin(a) * (R - 0.6)); c.stroke();
      c.strokeStyle = "rgba(0,0,0,.55)"; c.lineWidth = 1.3;
      c.beginPath(); c.moveTo(Math.cos(b) * R * 0.855, Math.sin(b) * R * 0.855); c.lineTo(Math.cos(b) * (R - 0.6), Math.sin(b) * (R - 0.6)); c.stroke();
    }
    // bevel between rim and face
    c.lineWidth = 2;
    g = c.createLinearGradient(-R, -R, R, R); g.addColorStop(0, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(0,0,0,.6)");
    c.strokeStyle = g; c.beginPath(); c.arc(0, 0, R * 0.845, 0, Math.PI * 2); c.stroke();
    // spun-metal face
    const F = R * 0.83;
    g = c.createRadialGradient(0, 0, F * 0.1, 0, 0, F);
    g.addColorStop(0, "#2b2b26"); g.addColorStop(1, "#151513");
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, F, 0, Math.PI * 2); c.fill();
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 70; i++) {
      c.strokeStyle = rnd() > 0.5 ? `rgba(255,255,255,${0.02 + rnd() * 0.035})` : `rgba(0,0,0,${0.06 + rnd() * 0.08})`;
      c.lineWidth = 0.6 + rnd();
      c.beginPath(); c.arc(0, 0, F * (0.32 + rnd() * 0.66), 0, Math.PI * 2); c.stroke();
    }
    // ticks + numbers (number k sits k·STEP clockwise from the top)
    const fs = Math.max(9, Math.round(size * 0.058));
    c.font = `600 ${fs}px "Geist Mono", "JetBrains Mono", ui-monospace, monospace`;
    c.textAlign = "center"; c.textBaseline = "middle";
    for (let k = 0; k < N; k++) {
      const a = ((k * STEP - 90) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      const major = k % 5 === 0;
      c.strokeStyle = k === 0 ? "#d0ff41" : major ? "#f2f1ea" : "rgba(242,241,234,.55)";
      c.lineWidth = major ? 2 : 1.1;
      const r1 = F * 0.97, r2 = F * (major ? 0.8 : 0.87);
      c.beginPath(); c.moveTo(ca * r1, sa * r1); c.lineTo(ca * r2, sa * r2); c.stroke();
      if (major && (N <= 60 || k % 10 === 0)) {
        c.save(); c.translate(ca * F * 0.67, sa * F * 0.67); c.rotate(a + Math.PI / 2);
        c.fillStyle = k === 0 ? "#d0ff41" : "#f2f1ea"; c.fillText(String(k), 0, 0); c.restore();
      }
    }
    // hub + grip bar
    const H = R * 0.34;
    g = c.createRadialGradient(-H * 0.3, -H * 0.35, H * 0.1, 0, 0, H);
    g.addColorStop(0, "#5a5a52"); g.addColorStop(0.6, "#2a2a25"); g.addColorStop(1, "#141412");
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, H, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "rgba(0,0,0,.6)"; c.lineWidth = 1.5; c.stroke();
    const bw = R * 0.62, bh = R * 0.15;
    g = c.createLinearGradient(0, -bh / 2, 0, bh / 2);
    g.addColorStop(0, "#6a6a61"); g.addColorStop(0.45, "#3a3a34"); g.addColorStop(1, "#1a1a17");
    c.fillStyle = g; c.beginPath();
    if (c.roundRect) c.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2); else c.rect(-bw / 2, -bh / 2, bw, bh);
    c.fill();
    c.fillStyle = "#d0ff41"; c.beginPath(); c.arc(0, -bh * 0.02, bh * 0.16, 0, Math.PI * 2); c.fill();
  };

  /* ---------- reading digits ---------- */
  const resetLeg = () => { legDir = 0; anchor = theta; legStart = theta; extreme = theta; };
  const track = () => {
    if (open || busy) return;
    if (legDir === 0) {
      if (Math.abs(theta - anchor) > HYST * STEP) { legDir = Math.sign(theta - anchor); legStart = anchor; extreme = theta; }
      return;
    }
    if ((theta - extreme) * legDir >= 0) { extreme = theta; return; }
    if ((extreme - theta) * legDir > HYST * STEP) {
      const dir = legDir, at = extreme, len = Math.abs(at - legStart) / STEP;
      legDir = -dir; legStart = at; extreme = theta;
      if (len >= MIN_LEG && entered.length < 3 && dir === expected()) register(numAt(at), "reversal");
    }
  };

  const register = (n) => {
    entered.push(n);
    paintSlots();
    if (entered.length < 3) {
      say(`${NAMES[entered.length - 1]} number ${n}. Now turn ${dirWord(expected())}.`);
      host.dispatchEvent(new CustomEvent("cd:digit", { bubbles: true, detail: { index: entered.length - 1, value: n } }));
    } else check();
    paint(true);
  };

  const check = () => {
    busy = true;
    const ok = combo.length === 3 && entered.every((v, i) => v === combo[i]);
    if (ok) {
      open = true; omega = 0; target = null;
      host.classList.add("is-open");
      enterBtn.textContent = "Lock again";
      if (readout) readout.textContent = "unlocked";
      dial.setAttribute("aria-disabled", "true");
      say("Unlocked. The bolts slide back and the note is open.");
      host.dispatchEvent(new CustomEvent("cd:unlock", { bubbles: true }));
      busy = false;
    } else {
      host.classList.remove("is-thunk"); void door.offsetWidth; host.classList.add("is-thunk", "is-wrong");
      say("Wrong combination. Thunk. Start again turning right.");
      host.dispatchEvent(new CustomEvent("cd:fail", { bubbles: true, detail: { entered: entered.slice() } }));
      later(() => { host.classList.remove("is-thunk", "is-wrong"); entered = []; busy = false; resetLeg(); paintSlots(); paint(true); }, 720);
    }
  };

  const lock = () => {
    open = false; entered = []; busy = false;
    host.classList.remove("is-open");
    enterBtn.textContent = "Register";
    dial.removeAttribute("aria-disabled");
    resetLeg(); paintSlots(); paint(true);
    say("Locked.");
    host.dispatchEvent(new CustomEvent("cd:lock", { bubbles: true }));
  };

  const enter = () => {
    if (open) return lock();
    if (busy) return;
    const exp = expected();
    if (legDir !== 0 && legDir !== exp) { say(`Turn ${dirWord(exp)} to the ${NAMES[entered.length]} number first.`); return; }
    register(num);
    resetLeg();
  };

  const clear = () => {
    if (open) return lock();
    if (busy) return;
    entered = []; resetLeg(); paintSlots(); paint(true);
    say("Cleared. Turn right to the first number.");
  };

  /* ---------- painting ---------- */
  const hint = () => (open ? "open" : entered.length >= 3 ? "trying…" : `turn ${dirWord(expected())}`);
  const paintSlots = () => {
    slots.forEach((li, i) => {
      const b = li.querySelector("b");
      const set = i < entered.length;
      b.textContent = set ? pad(entered[i]) : "—";
      li.classList.toggle("is-set", set);
      li.classList.toggle("is-next", !open && i === entered.length);
    });
  };
  const paint = (force) => {
    canvas.style.transform = `rotate(${theta.toFixed(2)}deg)`;
    const pulse = Math.max(0, 1 - (performance.now() - lastClick) / 110);
    index.style.transform = pulse > 0 ? `translateY(${(pulse * 2.2).toFixed(2)}px)` : "";
    const h = hint();
    if (force || num !== shownNum || h !== shownHint) {
      shownNum = num; shownHint = h;
      numEl.textContent = pad(num);
      dirEl.textContent = h;
      if (readout && !open) readout.textContent = `locked · ${pad(num)}`;
      dial.setAttribute("aria-valuenow", String(num));
      dial.setAttribute("aria-valuetext", open ? `${num}, unlocked` : `${num}, ${entered.length < 3 ? `${NAMES[entered.length]} number, ${h}` : h}`);
    }
  };

  const setTheta = (a) => {
    theta = a;
    const n = numAt(theta);
    if (n !== num) { num = n; lastClick = performance.now(); }
    track();
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    if (drag) return;
    let a = theta;
    if (target !== null) {
      const k = 260, cdamp = 2 * Math.sqrt(k);
      omega += (k * (target - a) - cdamp * omega) * h;
      a += omega * h;
      if (Math.abs(target - a) < 0.01 && Math.abs(omega) < 0.5) { a = target; omega = 0; target = null; }
    } else {
      const off = a - Math.round(a / STEP) * STEP;           // distance from the nearest notch
      const detent = -DETENT_K * Math.sin((2 * Math.PI * off) / STEP) * (STEP / (2 * Math.PI));
      const slow = Math.abs(omega) < 60 ? 2 * Math.sqrt(DETENT_K) * 0.32 : 0; // seated notches damp out
      omega += (detent - slow * omega) * h;
      omega *= Math.exp(-FRICTION * h);
      omega = clamp(omega, -MAX_W, MAX_W);
      a += omega * h;
      if (Math.abs(omega) < 0.6 && Math.abs(a - Math.round(a / STEP) * STEP) < 0.03) { a = Math.round(a / STEP) * STEP; omega = 0; }
    }
    setTheta(a);
  };
  const settled = () => !drag && target === null && omega === 0;

  const tick = (t) => {
    raf = 0;
    if (!alive) return;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP_DT); last = t;
    acc += dt;
    while (acc >= STEP_DT) { step(STEP_DT); acc -= STEP_DT; }
    paint();
    const pulsing = performance.now() - lastClick < 120;
    if ((!settled() || pulsing || drag) && visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (raf || !visible || document.hidden || !alive) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  /* ---------- pointer: unwrapped angle drag + flick ---------- */
  const angleOf = (e) => {
    const r = dial.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    return { a: (Math.atan2(y, x) * 180) / Math.PI, d: Math.hypot(x, y) / (r.width / 2) };
  };
  on(dial, "pointerdown", (e) => {
    if (open || e.button > 0) return;
    const p = angleOf(e);
    dial.focus({ preventScroll: true, focusVisible: false });
    drag = { id: e.pointerId, a: p.a, t: performance.now(), w: 0 };
    target = null; omega = 0;
    try { dial.setPointerCapture(e.pointerId); } catch {}
    dial.classList.add("is-drag");
    e.preventDefault();
    kick();
  });
  on(dial, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = angleOf(e);
    let da = p.a - drag.a;
    if (da > 180) da -= 360; else if (da < -180) da += 360;
    drag.a = p.a;
    if (p.d < 0.14) return;                                   // too close to the spindle: the angle is noise
    const now = performance.now(), dt = Math.max(4, now - drag.t) / 1000;
    drag.w = drag.w * 0.55 + (da / dt) * 0.45; drag.t = now;
    setTheta(theta + da);
    kick();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const fresh = performance.now() - drag.t < 90;
    omega = fresh && !RM ? clamp(drag.w, -MAX_W, MAX_W) : 0;
    if (RM) setTheta(Math.round(theta / STEP) * STEP);
    try { dial.releasePointerCapture(drag.id); } catch {}
    dial.classList.remove("is-drag");
    drag = null;
    if (!RM && omega === 0) omega = 0.001;                    // let the detent seat it
    kick();
  };
  on(dial, "pointerup", release); on(dial, "pointercancel", release); on(dial, "lostpointercapture", release);

  /* ---------- keyboard ---------- */
  on(dial, "keydown", (e) => {
    if (open && e.key !== "Enter" && e.key !== " ") return;
    const base = Math.round(theta / STEP) * STEP;
    let d = null;
    switch (e.key) {
      case "ArrowRight": case "ArrowUp": d = e.shiftKey ? 5 : 1; break;
      case "ArrowLeft": case "ArrowDown": d = e.shiftKey ? -5 : -1; break;
      case "PageUp": d = 10; break;
      case "PageDown": d = -10; break;
      case "Enter": case " ": e.preventDefault(); enter(); return;
      case "Escape": e.preventDefault(); clear(); return;
      default: return;
    }
    e.preventDefault();
    if (RM) { setTheta(base + d * STEP); paint(); return; }
    // turning back mid-glide: finish the old turn first, so the reversal reads the number you actually asked for
    if (target !== null && Math.sign(d) !== Math.sign(target - theta)) { omega = 0; setTheta(target); }
    target = (target ?? base) + d * STEP; kick();
  });
  on(enterBtn, "click", () => { enter(); kick(); });
  on(resetBtn, "click", () => { clear(); kick(); });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(() => { if (Math.round(dial.clientWidth) !== faceSize) drawFace(); });
  ro.observe(dial);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });
  if (document.fonts && document.fonts.load) document.fonts.load('600 12px "Geist Mono"').then(() => { if (alive) drawFace(); }, () => {});

  drawFace();
  resetLeg();
  paintSlots();
  paint(true);

  return () => {
    alive = false;
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    host.classList.remove("is-open", "is-thunk", "is-wrong");
    drag = null;
  };
}
