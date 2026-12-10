import { clamp, reduced } from "../../js/core.js";

// Bascule Bridge Reveal — a double-leaf bascule seen from above hides the content.
// Sequence (open): lamps → barriers drop (each arm a damped spring) → centre lock withdraws → leaves rise.
// Each leaf: I·θ'' = clamp(Kp·(Tᵢ − θ) − Kd·θ', ±TAU) − DG·cos θ − c·θ'. Tᵢ follows the desk target T through a
// first-order lag that differs per leaf (motor/hydraulic lag) and the inertias differ, so the leaves never move in
// perfect step. Releasing a held drive sets T to the current angle (the brake). Closing, the leaves seat on the rest
// piers with restitution. Drawn as CSS 3D planes: rotateY about each bank under perspective.

const MAX = (80 * Math.PI) / 180, REVEAL = (68 * Math.PI) / 180;
const TAU = 5.2, DG = 1.1, KP = 26, KD = 7.5, C = 0.4, STEP = 1 / 240;
const LAG = [0.06, 0.16], INERT = [1, 1.14];
const deg = (r) => Math.round((r * 180) / Math.PI);

export default function mount(root) {
  const host = root.querySelector(".ma-lift-bridge-reveal");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const view = q("[data-lb-view]"), river = q("[data-lb-river]"), boat = q("[data-lb-boat]"), lock = q("[data-lb-lock]");
  const leafEls = [...host.querySelectorAll("[data-lb-leaf]")], armEls = [...host.querySelectorAll("[data-lb-arm]")];
  const raiseB = q("[data-lb-raise]"), lowerB = q("[data-lb-lower]"), copyB = q("[data-lb-copy]"), codeEl = q("[data-lb-code]");
  const angleEl = q("[data-lb-angle]"), readout = q("[data-lb-readout]"), meta = q("[data-lb-meta]"), live = q("[data-lb-live]");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  host.querySelectorAll("[data-img]").forEach((el) => { el.style.backgroundImage = `url("${new URL(`../../assets/img/${el.dataset.img}.webp`, import.meta.url).href}")`; });

  /* ---------- state ---------- */
  const startOpen = host.dataset.open === "true";
  const leaves = [0, 1].map((i) => ({ th: startOpen ? MAX : 0, w: 0, T: startOpen ? MAX : 0 }));
  let T = startOpen ? MAX : 0;                 // desk target
  const arms = [0, 1].map(() => ({ s: startOpen ? 1 : 0, v: 0, t: startOpen ? 1 : 0 }));
  let unlocked = startOpen, seq = 0, holding = 0, revealed = false, boatT = -1, lastSaid = -1;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0;

  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const status = () => {
    const a = Math.max(deg(leaves[0].th), deg(leaves[1].th));
    const down = a < 1;
    const bar = arms[0].t ? "barriers down" : "barriers up";
    return { a, txt: down ? (unlocked ? "down · unlocked" : "down · locked") : revealed ? "open" : `lifting · ${a}°`, bar };
  };
  const ui = () => {
    const s = status();
    angleEl.textContent = `${s.a}°`;
    if (readout) readout.textContent = `bridge · ${s.txt}`;
    if (meta) meta.textContent = `${s.bar} · lock ${unlocked ? "out" : "in"}`;
    view.setAttribute("aria-valuenow", String(s.a));
    view.setAttribute("aria-valuetext", s.a < 1 ? (unlocked ? "Bridge down, unlocked" : "Bridge down and locked") : revealed ? `Open, ${s.a} degrees, content revealed` : `Leaves at ${s.a} degrees`);
    lock.classList.toggle("is-out", unlocked);
  };

  /* ---------- sequencing ---------- */
  const unlockThen = (fn) => {
    const my = ++seq;
    if (unlocked) { fn(); return; }
    host.classList.add("is-warn");
    say("Warning lamps on. Barriers lowering.");
    const t0 = RM ? 0 : 500;
    later(() => { if (my !== seq) return; arms.forEach((a) => (a.t = 1)); if (RM) arms.forEach((a) => (a.s = 1)); kick(); }, t0);
    later(() => { if (my !== seq) return; unlocked = true; ui(); say("Lock withdrawn."); fn(); kick(); }, RM ? 0 : t0 + 900);
  };
  const relockIfDown = () => {
    if (leaves.some((l) => l.th > 0.002) || T > 0) return;
    const my = ++seq;
    later(() => { if (my !== seq || T > 0) return; unlocked = false; ui(); }, RM ? 0 : 250);
    later(() => { if (my !== seq || T > 0) return; arms.forEach((a) => (a.t = 0)); if (RM) arms.forEach((a) => (a.s = 0)); host.classList.remove("is-warn"); say("Bridge down and locked. Barriers up."); kick(); }, RM ? 0 : 650);
  };
  const open = () => unlockThen(() => { T = MAX; if (RM) leaves.forEach((l) => { l.th = l.T = MAX; l.w = 0; }); kick(); });
  const close = () => { ++seq; T = 0; if (RM) { leaves.forEach((l) => { l.th = l.T = 0; l.w = 0; }); } kick(); if (RM) relockIfDown(); };

  /* ---------- physics ---------- */
  let seatedSaid = true;
  const step = (h) => {
    if (holding) T = clamp(T + holding * 0.55 * h, 0, MAX);
    leaves.forEach((l, i) => {
      l.T += (T - l.T) * (1 - Math.exp(-h / LAG[i]));
      const tau = unlocked ? clamp(KP * (l.T - l.th) - KD * l.w, -TAU, TAU) : 0;
      l.w += ((tau - DG * Math.cos(l.th) - C * l.w) / INERT[i]) * h;
      l.th += l.w * h;
      if (l.th < 0) { l.th = 0; l.w = l.w < -0.15 ? -l.w * 0.22 : 0; }
      if (l.th > MAX + 0.02) { l.th = MAX + 0.02; l.w = Math.min(0, l.w); }
    });
    arms.forEach((a, i) => { const k = 160, c = 2 * 0.38 * Math.sqrt(k); a.v += (k * (a.t - a.s) - c * a.v) * h; a.s += a.v * h; });
    if (boatT >= 0) { boatT += h / 4.2; if (boatT > 1) boatT = -1; }
  };
  const render = () => {
    leafEls[0].style.transform = `rotateY(${(leaves[0].th * 180 / Math.PI).toFixed(2)}deg)`;
    leafEls[1].style.transform = `rotateY(${(-leaves[1].th * 180 / Math.PI).toFixed(2)}deg)`;
    leafEls.forEach((el, i) => el.style.setProperty("--lb-sh", (Math.sin(leaves[i].th) * 0.55).toFixed(3)));
    armEls.forEach((el, i) => (el.style.transform = `scaleY(${clamp(arms[i].s, 0.04, 1.2).toFixed(3)})`));
    boat.style.top = boatT >= 0 ? `${(104 - boatT * 120).toFixed(2)}%` : "";
    boat.classList.toggle("is-on", boatT >= 0);
    const both = leaves[0].th > REVEAL && leaves[1].th > REVEAL;
    if (both !== revealed) {
      revealed = both; river.inert = !both; host.classList.toggle("is-open", both);
      if (both) { say("Bridge open. Drop 07 revealed: Tide collection, code ATLAS-TIDE-07."); host.dispatchEvent(new CustomEvent("lb:open", { bubbles: true })); if (!RM) boatT = 0; }
      else host.dispatchEvent(new CustomEvent("lb:close", { bubbles: true }));
    }
    const a = deg(Math.max(leaves[0].th, leaves[1].th));
    const half = a >= 45 ? 1 : 0;
    if (half !== lastSaid) { if (half && !both && lastSaid === 0) say("Leaves at 45 degrees."); lastSaid = half; }
    const down = leaves.every((l) => l.th === 0 && Math.abs(l.w) < 0.01);
    if (down && !seatedSaid && T === 0) { seatedSaid = true; relockIfDown(); }
    if (!down) seatedSaid = false;
    ui();
  };
  const settled = () => !holding && boatT < 0 && leaves.every((l) => Math.abs(l.w) < 0.002 && Math.abs(l.th - l.T) < 0.004 && Math.abs(l.T - T) < 0.002) && arms.every((a) => Math.abs(a.v) < 0.003 && Math.abs(a.s - a.t) < 0.003);

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 5) { arms.forEach((a) => (a.s = a.t)); render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  function kick() {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  }

  /* ---------- input ---------- */
  const holdBtn = (btn, dir) => {
    let downAt = 0, timer = 0;
    on(btn, "pointerdown", (e) => {
      if (e.button > 0) return;
      downAt = performance.now();
      timer = later(() => { // long press = inch while held
        if (dir > 0) unlockThen(() => { holding = 1; kick(); });
        else { ++seq; holding = -1; kick(); }
      }, 260);
    });
    const up = () => {
      if (!downAt) return;
      clearTimeout(timer); timers.delete(timer);
      const long = performance.now() - downAt >= 260; downAt = 0;
      if (long) { holding = 0; T = clamp((leaves[0].th + leaves[1].th) / 2, 0, MAX); if (T < 0.02) { T = 0; } say(`Brake on at ${deg(T)} degrees.`); kick(); }
      else (dir > 0 ? open : close)();
    };
    on(btn, "pointerup", up); on(btn, "pointerleave", () => { if (downAt && holding) up(); }); on(btn, "pointercancel", up);
    on(btn, "click", (e) => { if (e.detail === 0) (dir > 0 ? open : close)(); });   // keyboard
  };
  holdBtn(raiseB, 1); holdBtn(lowerB, -1);

  let drag = null;
  on(view, "pointerdown", (e) => {
    if (e.button > 0 || e.target.closest("button")) return;
    view.focus({ preventScroll: true });
    drag = { id: e.pointerId, y0: e.clientY, T0: T };
    try { view.setPointerCapture(e.pointerId); } catch {}
    unlockThen(() => kick());
  });
  on(view, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id || !unlocked) return;
    const h = view.clientHeight || 300;
    T = clamp(drag.T0 + ((drag.y0 - e.clientY) / (h * 0.7)) * MAX, 0, MAX);
    if (RM) leaves.forEach((l) => { l.th = l.T = T; l.w = 0; });
    kick();
  });
  const endDrag = (e) => { if (!drag || e.pointerId !== drag.id) return; drag = null; if (T < 0.03) close(); else kick(); };
  on(view, "pointerup", endDrag); on(view, "pointercancel", endDrag);
  on(view, "keydown", (e) => {
    const stepA = (10 * Math.PI) / 180;
    let nt = null;
    if (e.key === "ArrowUp" || e.key === "ArrowRight" || e.key === "PageUp") nt = T + stepA * (e.key === "PageUp" ? 3 : 1);
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "PageDown") nt = T - stepA * (e.key === "PageDown" ? 3 : 1);
    else if (e.key === "End") nt = MAX; else if (e.key === "Home") nt = 0;
    else return;
    e.preventDefault();
    nt = clamp(nt, 0, MAX);
    if (nt <= 0) { close(); return; }
    unlockThen(() => { T = nt; if (RM) leaves.forEach((l) => { l.th = l.T = T; l.w = 0; }); kick(); });
  });
  on(copyB, "click", () => {
    const txt = codeEl.textContent;
    const done = () => { copyB.textContent = "Copied"; say("Code copied."); later(() => (copyB.textContent = "Copy code"), 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, done); else done();
  });

  host.__lb = { open, close, get angles() { return leaves.map((l) => deg(l.th)); }, get state() { return { unlocked, revealed, T: deg(T), arms: arms.map((a) => +a.s.toFixed(2)) }; } };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });
  if (startOpen) host.classList.add("is-warn");
  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    [...leafEls, ...armEls].forEach((el) => (el.style.transform = "")); boat.style.top = "";
    host.querySelectorAll("[data-img]").forEach((el) => { el.style.backgroundImage = ""; });
    host.classList.remove("is-warn", "is-open");
    river.inert = true;
    delete host.__lb;
  };
}
