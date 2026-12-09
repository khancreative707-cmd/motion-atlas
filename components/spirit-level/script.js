import { clamp, reduced } from "../../js/core.js";

// Spirit-level Straighten — rotate a crooked photo with a degree ruler while a real bubble level reads the horizon.
// The bubble is buoyant in a curved vial of radius VIAL_R: it is pushed toward the high side with a viscous spring
// (equilibrium at R·tan(tilt)), stretching with speed. The ruler is a flywheel: flick it and it coasts on friction,
// and within DETENT of level a magnet pulls the horizon true. The photo is rotated and scaled to cover its frame.

const PX_PER_DEG = 12;
const RANGE = 45;              // correction range ±°
const VIAL_R = 900;            // vial curvature radius (px): 1° ≈ 15.7 px of bubble travel
const FRICTION = 3.2;          // ruler coast decay (1/s)
const DETENT = 0.45;           // degrees from level where the magnet takes over
const LEVEL_EPS = 0.05;
const STEP = 1 / 120;

const fmtDeg = (d) => { const r = Math.round(d * 10) / 10; return (r < 0 ? "−" : "") + Math.abs(r).toFixed(1) + "°"; };

export default function mount(root) {
  const host = root.querySelector(".ma-spirit-level");
  if (!host) return () => {};
  const frame = host.querySelector("[data-sl-frame]");
  const photo = host.querySelector(".sl-photo");
  const horizon = host.querySelector(".sl-horizon");
  const vial = host.querySelector(".sl-vial");
  const bubble = host.querySelector(".sl-bubble");
  const ruler = host.querySelector(".sl-ruler");
  const strip = host.querySelector(".sl-strip");
  const angleEl = host.querySelector("[data-sl-angle]");
  const stateEl = host.querySelector("[data-sl-state]");
  const readout = host.querySelector("[data-sl-readout]");
  const live = host.querySelector("[data-sl-live]");
  const levelBtn = host.querySelector("[data-sl-level]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  const tilt = clamp(parseFloat(frame.dataset.tilt) || 0, -RANGE, RANGE);
  const hz = clamp(parseFloat(frame.dataset.horizon) || 0.5, 0, 1);
  const levelAt = -tilt;                       // the correction that makes the horizon level

  let corr = 0, cv = 0;                        // correction (°) and its velocity (°/s)
  let target = null;                           // glide target (keyboard / button / detent)
  let bx = 0, bv = 0;                          // bubble offset (px) and velocity
  let fw = 0, fh = 0, rw = 0, vialHalf = 90;
  let coasting = false; // the detent only catches a moving ruler, so tiny deliberate offsets stay put
  let drag = null, raf = 0, last = 0, acc = 0, visible = true, quiet = 0, wasLevel = null, busyTimer = 0;

  // ruler ticks, built once
  const ticks = document.createDocumentFragment();
  for (let d = -RANGE; d <= RANGE; d++) {
    const t = document.createElement("span");
    t.className = "sl-tick" + (d === 0 ? " is-0" : d % 5 === 0 ? " is-5" : "");
    t.style.left = (d + RANGE) * PX_PER_DEG + "px";
    if (d % 15 === 0) { const b = document.createElement("b"); b.textContent = (d > 0 ? "+" : d < 0 ? "−" : "") + Math.abs(d) + "°"; t.append(b); }
    ticks.append(t);
  }
  strip.append(ticks);

  const total = () => tilt + corr;              // how crooked the horizon is right now

  const layout = () => {
    const r = frame.getBoundingClientRect();
    fw = r.width; fh = r.height; rw = ruler.clientWidth;
    vialHalf = (vial.clientWidth || 180) / 2;
    render();
  };

  const render = () => {
    const a = total(), rad = (Math.abs(a) * Math.PI) / 180;
    // smallest scale at which the rotated photo still covers the frame (no empty corners)
    const ar = fw && fh ? Math.max(fw / fh, fh / fw) : 1.78;
    const s = Math.cos(rad) + Math.sin(rad) * ar;
    photo.style.transform = `rotate(${a.toFixed(3)}deg) scale(${s.toFixed(4)})`;
    horizon.style.top = `${((0.5 + (hz - 0.5) * s) * 100).toFixed(2)}%`;
    strip.style.transform = `translateX(${(rw / 2 - (corr + RANGE) * PX_PER_DEG).toFixed(1)}px)`;
    const sq = RM ? 1 : 1 + Math.min(0.4, Math.abs(bv) / 500);
    bubble.style.transform = `translateX(${bx.toFixed(2)}px) scale(${sq.toFixed(3)}, ${(1 / sq).toFixed(3)})`;
    // readouts
    const level = Math.abs(a) < LEVEL_EPS;
    angleEl.textContent = fmtDeg(level ? 0 : a);
    stateEl.textContent = level ? "level" : "off level";
    if (readout) readout.textContent = level ? "level · 0.0°" : `tilt ${fmtDeg(a)}`;
    host.classList.toggle("is-level", level);
    const val = Math.round(corr * 10) / 10;
    ruler.setAttribute("aria-valuenow", String(val));
    ruler.setAttribute("aria-valuetext", level ? "level" : `horizon tilts ${fmtDeg(Math.abs(a))} ${a > 0 ? "clockwise" : "counter-clockwise"}`);
    if (wasLevel !== null && level !== wasLevel) {
      if (level && live) live.textContent = "Horizon is level.";
      host.dispatchEvent(new CustomEvent("sl:change", { bubbles: true, detail: { angle: val, level } }));
    }
    wasLevel = level;
  };

  const bubbleEq = () => clamp(-Math.tan((total() * Math.PI) / 180) * VIAL_R, -(vialHalf - 19), vialHalf - 19);

  /* ---------- physics ---------- */
  const step = (h) => {
    if (!drag) {
      if (target !== null) {
        // critically damped glide toward a requested angle
        const k = 160, c = 2 * Math.sqrt(k);
        cv += (k * (target - corr) - c * cv) * h;
        if (Math.abs(target - corr) < 0.004 && Math.abs(cv) < 0.05) { corr = target; cv = 0; target = null; }
      } else {
        cv *= Math.exp(-FRICTION * h);
        // the detent: near level and slow enough, a magnet takes over
        if (coasting && Math.abs(total()) < DETENT && Math.abs(cv) < 8) { target = levelAt; coasting = false; }
        else if (Math.abs(cv) < 0.05) { cv = 0; coasting = false; }
      }
      corr += cv * h;
      if (corr < -RANGE || corr > RANGE) { corr = clamp(corr, -RANGE, RANGE); cv = 0; target = null; }
    }
    // buoyant bubble on a viscous spring
    bv += (55 * (bubbleEq() - bx) - 9 * bv) * h;
    bx += bv * h;
  };

  const settled = () => !drag && target === null && cv === 0 && Math.abs(bv) < 0.3 && Math.abs(bubbleEq() - bx) < 0.2;

  const tick = (t) => {
    raf = 0;
    if (RM) {
      if (!drag && target !== null) { corr = target; target = null; }
      cv = 0; bx = bubbleEq(); bv = 0; render();
      return;
    }
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet >= 10) { bx = bubbleEq(); bv = 0; render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    quiet = 0;
    host.classList.add("is-busy");
    clearTimeout(busyTimer); busyTimer = setTimeout(() => { if (!drag) host.classList.remove("is-busy"); }, 1400);
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };
  const glide = (v) => { target = clamp(v, -RANGE, RANGE); cv = 0; coasting = false; kick(); };

  /* ---------- ruler drag + flick ---------- */
  on(ruler, "pointerdown", (e) => {
    if (e.button > 0) return;
    ruler.focus({ preventScroll: true });
    drag = { id: e.pointerId, x: e.clientX, c0: corr, lastX: e.clientX, lastT: performance.now(), v: 0, captured: false };
    target = null; cv = 0;
  });
  on(ruler, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.captured) {
      if (Math.abs(dx) < 3) return;
      drag.captured = true;
      try { ruler.setPointerCapture(e.pointerId); } catch {}
      ruler.classList.add("is-drag");
    }
    corr = clamp(drag.c0 - dx / PX_PER_DEG, -RANGE, RANGE);
    const now = performance.now(), dt = Math.max(1, now - drag.lastT) / 1000;
    drag.v = drag.v * 0.6 + (-(e.clientX - drag.lastX) / PX_PER_DEG / dt) * 0.4;
    drag.lastX = e.clientX; drag.lastT = now;
    kick();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const fresh = performance.now() - drag.lastT < 80;
    cv = drag.captured && fresh && !RM ? clamp(drag.v, -60, 60) : 0;
    coasting = drag.captured;
    if (coasting && !cv) cv = 0.06; // a still release still gets one detent check
    ruler.classList.remove("is-drag");
    try { ruler.releasePointerCapture(drag.id); } catch {}
    drag = null;
    kick();
  };
  on(ruler, "pointerup", release); on(ruler, "pointercancel", release); on(ruler, "lostpointercapture", release);

  on(ruler, "keydown", (e) => {
    const base = target ?? corr;
    let v = null;
    switch (e.key) {
      case "ArrowRight": case "ArrowUp": v = base + (e.shiftKey ? 1 : 0.1); break;
      case "ArrowLeft": case "ArrowDown": v = base - (e.shiftKey ? 1 : 0.1); break;
      case "PageUp": v = base + 5; break;
      case "PageDown": v = base - 5; break;
      case "Home": v = -RANGE; break;
      case "End": v = RANGE; break;
      case "Enter": case " ": v = levelAt; break;
      default: return;
    }
    e.preventDefault();
    glide(Math.round(v * 10) / 10);
  });
  on(levelBtn, "click", () => glide(levelAt));

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(layout);
  ro.observe(frame); ro.observe(ruler);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });

  layout();
  bx = bubbleEq();
  render();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(busyTimer);
    strip.replaceChildren();
    host.classList.remove("is-busy", "is-level");
    drag = null;
  };
}
