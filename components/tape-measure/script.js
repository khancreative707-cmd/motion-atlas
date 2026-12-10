import { clamp, reduced } from "../../js/core.js";

// Tape Measure Input — a range input as a spring-loaded steel tape. Dragging hauls the blade out with a little lag
// (a critically-damped follow), release engages the case lock so the value sticks. Retract frees the spring: the blade
// accelerates home at RETRACT_ACCEL and the hook slaps the case, bouncing twice (restitution 0.35) before it rests.

const RETRACT_ACCEL = 9000;   // cm/s²
const FOLLOW = 38;            // stiffness of the lagging follow while dragging (1/s²)
const RESTITUTION = 0.35;
const STEP = 1 / 120;

export default function mount(root) {
  const host = root.querySelector(".ma-tape-measure");
  const card = host && host.querySelector("[data-tm-root]");
  if (!card) return () => {};
  const track = host.querySelector("[data-tm-track]");
  const blade = host.querySelector("[data-tm-blade]");
  const ticks = host.querySelector("[data-tm-ticks]");
  const hook = host.querySelector("[data-tm-hook]");
  const caseEl = host.querySelector("[data-tm-case]");
  const plank = host.querySelector("[data-tm-plank]");
  const num = host.querySelector("[data-tm-num]");
  const stateEl = host.querySelector("[data-tm-state]");
  const readout = host.querySelector("[data-tm-readout]");
  const fits = host.querySelector("[data-tm-fits]");
  const live = host.querySelector("[data-tm-live]");
  const retractBtn = host.querySelector("[data-tm-retract]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  const MAX = Math.max(10, parseFloat(card.dataset.max) || 100);
  let value = clamp(parseFloat(card.dataset.value) || 0, 0, MAX);   // committed (locked) length, cm
  let x = value, v = 0;                                             // blade length (cm) and its velocity
  let goal = value;                                                 // where the drag wants the blade
  let mode = "locked";                                              // locked | drag | retract
  let u = 4, raf = 0, last = 0, acc = 0, visible = true, hits = 0, lastLive = -1, liveTimer = 0, drag = null;

  // ticks: one per cm, labels every 10
  const frag = document.createDocumentFragment();
  for (let c = 0; c <= MAX; c++) {
    const t = document.createElement("i");
    t.className = c % 10 === 0 ? "is-10" : c % 5 === 0 ? "is-5" : "";
    t.dataset.c = c;
    frag.append(t);
    if (c % 10 === 0 && c > 0) { const b = document.createElement("b"); b.dataset.c = c; b.textContent = c; frag.append(b); }
  }
  ticks.append(frag);

  const layout = () => {
    const caseW = caseEl.offsetWidth, tw = track.clientWidth;
    const bladeLeft = caseW + 10;
    u = Math.max(1.5, (tw - bladeLeft - 26) / MAX);
    ticks.querySelectorAll("[data-c]").forEach((n) => { n.style.left = n.dataset.c * u + "px"; });
    ticks.style.width = MAX * u + "px";
    render();
  };

  const render = () => {
    const w = x * u;
    blade.style.width = w + "px";
    hook.style.transform = `translateX(${w.toFixed(2)}px)`;
    // the case shivers a hair while the blade is moving fast
    const shake = RM ? 0 : Math.min(1.2, Math.abs(v) / 400) * (Math.sin(performance.now() / 18));
    caseEl.style.transform = `translateY(${shake.toFixed(2)}px)`;
    const cm = Math.round(x);
    num.textContent = cm;
    readout.textContent = cm + " cm";
    plank.style.width = `calc(${(cm / MAX) * 100}% )`;
    fits.textContent = Math.floor((cm * 10) / 22);
    hook.setAttribute("aria-valuenow", cm);
    hook.setAttribute("aria-valuetext", cm + (cm === 1 ? " centimetre" : " centimetres"));
    const out = mode !== "retract" && cm > 0;
    host.classList.toggle("is-out", mode === "locked" && cm > 0);
    stateEl.textContent = mode === "drag" ? "drawing" : mode === "retract" ? "snapping back" : cm > 0 ? "locked" : "home";
    void out;
  };

  const announce = (msg) => { clearTimeout(liveTimer); liveTimer = setTimeout(() => { if (live) live.textContent = msg; }, 350); };
  const commit = (cm) => {
    value = clamp(Math.round(cm), 0, MAX);
    card.dispatchEvent(new CustomEvent("tm:change", { bubbles: true, detail: { cm: value } }));
    if (value !== lastLive) { lastLive = value; announce(value + " centimetres, locked"); }
  };

  const settled = () => mode === "locked" && Math.abs(x - goal) < 0.01 && Math.abs(v) < 0.05;

  const step = () => {
    if (mode === "drag") {
      // critically damped follow: the blade lags the hand
      const k = FOLLOW, c = 2 * Math.sqrt(k);
      v += (k * (goal - x) - c * v) * STEP;
      x += v * STEP;
    } else if (mode === "retract") {
      v -= RETRACT_ACCEL * STEP * (x > 0 ? 1 : 0);
      x += v * STEP;
      if (x <= 0) {
        x = 0;
        if (hits < 2 && Math.abs(v) > 30) { v = -v * RESTITUTION; hits++; x = 0.001; }
        else { v = 0; mode = "locked"; goal = 0; commit(0); }
      }
    } else {
      // lock bites: any residual drag velocity dies fast
      v *= 0.82; x += (goal - x) * 0.35 + v * STEP;
      if (Math.abs(goal - x) < 0.02) { x = goal; v = 0; }
    }
    x = clamp(x, 0, MAX);
  };

  const frame = (t) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    if (!last) last = t;
    acc += Math.min(0.05, (t - last) / 1000); last = t;
    while (acc >= STEP) { step(); acc -= STEP; }
    render();
    if (!settled()) raf = requestAnimationFrame(frame); else { last = 0; acc = 0; }
  };
  const kick = () => { if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };

  const setValue = (cm, instant) => {
    goal = clamp(cm, 0, MAX); mode = "locked";
    if (RM || instant) { x = goal; v = 0; render(); commit(goal); return; }
    hits = 99; kick();
    commit(goal);
  };
  const retract = () => {
    if (x <= 0.01) return;
    if (RM) { x = 0; v = 0; goal = 0; mode = "locked"; render(); commit(0); return; }
    mode = "retract"; v = 0; hits = 0; kick();
  };

  /* ---------- pointer ---------- */
  const cmAt = (e) => (e.clientX - track.getBoundingClientRect().left - (caseEl.offsetWidth + 10)) / u;
  on(hook, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    hook.setPointerCapture?.(e.pointerId); hook.focus({ preventScroll: true });
    drag = { id: e.pointerId, off: x - cmAt(e) };
    mode = "drag"; hits = 99; goal = x; track.classList.add("is-drag");
    if (RM) mode = "drag";
    kick();
  });
  on(hook, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    goal = clamp(cmAt(e) + drag.off, 0, MAX);
    if (RM) { x = goal; render(); } else kick();
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    drag = null; track.classList.remove("is-drag");
    mode = "locked"; goal = Math.round(goal);
    if (RM) { x = goal; v = 0; render(); }
    commit(goal); kick(); render();
  };
  on(hook, "pointerup", end); on(hook, "pointercancel", end); on(hook, "lostpointercapture", end);

  /* ---------- keyboard / button ---------- */
  on(hook, "keydown", (e) => {
    const big = e.shiftKey ? 10 : 1;
    let nv = null;
    switch (e.key) {
      case "ArrowRight": case "ArrowUp": nv = Math.round(x) + big; break;
      case "ArrowLeft": case "ArrowDown": nv = Math.round(x) - big; break;
      case "PageUp": nv = Math.round(x) + 5; break;
      case "PageDown": nv = Math.round(x) - 5; break;
      case "Home": nv = 0; break;
      case "End": nv = MAX; break;
      case "Escape": e.preventDefault(); retract(); return;
      default: return;
    }
    e.preventDefault();
    setValue(nv);
  });
  on(retractBtn, "click", retract);

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(layout); ro.observe(track);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });

  layout(); lastLive = value;
  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0; clearTimeout(liveTimer);
    ticks.replaceChildren();
    host.classList.remove("is-out"); drag = null;
  };
}
