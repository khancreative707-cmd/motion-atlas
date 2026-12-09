// Motion Atlas — headless motion core. Zero dependencies, ~3kb.
// Import what you need: import { spring, springs, lerp, reduced } from "./core.js";

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const mapRange = (v, a1, b1, a2, b2) => a2 + ((v - a1) * (b2 - a2)) / (b1 - a1);

/** true when the user (or the docs site toggle) asked for reduced motion */
export function reduced() {
  return (
    document.documentElement.dataset.motion === "reduced" ||
    (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches)
  );
}

/** Spring presets (stiffness, damping, mass) */
export const springs = {
  snappy: { stiffness: 420, damping: 32, mass: 1 },
  bouncy: { stiffness: 320, damping: 14, mass: 1 },
  gentle: { stiffness: 120, damping: 20, mass: 1 },
  heavy: { stiffness: 180, damping: 30, mass: 3 },
  wobbly: { stiffness: 220, damping: 8, mass: 1 },
};

/**
 * A tiny semi-implicit Euler spring. Returns a controller:
 *   const s = spring(0, { ...springs.bouncy, onUpdate: v => el.style.transform = `translateX(${v}px)` });
 *   s.set(200);   // animate to 200
 *   s.jump(0);    // teleport
 *   s.stop();
 */
export function spring(initial = 0, opts = {}) {
  const { stiffness = 170, damping = 26, mass = 1, precision = 0.01, onUpdate = () => {}, onRest = () => {} } = opts;
  let value = initial, target = initial, velocity = 0, raf = 0, last = 0;
  const step = (t) => {
    const dt = Math.min(0.064, (t - last) / 1000 || 0.016);
    last = t;
    // sub-step for stability
    const n = 4, h = dt / n;
    for (let i = 0; i < n; i++) {
      const force = -stiffness * (value - target) - damping * velocity;
      velocity += (force / mass) * h;
      value += velocity * h;
    }
    onUpdate(value);
    if (Math.abs(velocity) < precision && Math.abs(value - target) < precision) {
      value = target; velocity = 0; onUpdate(value); raf = 0; onRest(value); return;
    }
    raf = requestAnimationFrame(step);
  };
  const api = {
    get value() { return value; },
    get velocity() { return velocity; },
    set(v, { velocity: v0 } = {}) {
      target = v;
      if (v0 !== undefined) velocity = v0;
      if (reduced()) { value = target; velocity = 0; onUpdate(value); onRest(value); return api; }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
      return api;
    },
    jump(v) { cancelAnimationFrame(raf); raf = 0; value = target = v; velocity = 0; onUpdate(v); return api; },
    stop() { cancelAnimationFrame(raf); raf = 0; return api; },
  };
  return api;
}

/** Sample a spring into a CSS linear() easing string (for pure-CSS use). */
export function springToLinear({ stiffness = 170, damping = 26, mass = 1 } = {}, samples = 40) {
  const pts = []; let x = 0, v = 0; const dt = 1 / 120; let t = 0; const out = [];
  while (t < 3) {
    const f = -stiffness * (x - 1) - damping * v; v += (f / mass) * dt; x += v * dt; t += dt; pts.push(x);
    if (t > 0.3 && Math.abs(v) < 0.001 && Math.abs(x - 1) < 0.001) break;
  }
  for (let i = 0; i <= samples; i++) out.push(+pts[Math.round((i / samples) * (pts.length - 1))].toFixed(4));
  out[0] = 0; out[out.length - 1] = 1;
  return { easing: `linear(${out.join(", ")})`, duration: Math.round(pts.length * dt * 1000) };
}

/** rAF loop that pauses itself when the element leaves the viewport. Returns stop(). */
export function loopWhileVisible(el, tick) {
  let raf = 0, visible = false, t0 = performance.now();
  const frame = (t) => { tick((t - t0) / 1000, t); raf = requestAnimationFrame(frame); };
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) raf = requestAnimationFrame(frame);
    if (!visible && raf) { cancelAnimationFrame(raf); raf = 0; }
  });
  io.observe(el);
  return () => { io.disconnect(); cancelAnimationFrame(raf); raf = 0; };
}

/** Pointer position relative to an element, 0..1 */
export function relPointer(e, el) {
  const r = el.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, r };
}

/** Is this a fine pointer (mouse) device? Cursor effects should no-op on touch. */
export const finePointer = () => typeof matchMedia !== "undefined" && matchMedia("(pointer: fine)").matches;
