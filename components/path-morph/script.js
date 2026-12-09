import { spring, loopWhileVisible, reduced, lerp } from "../../js/core.js";

const TAU = Math.PI * 2;
const MORPH = { stiffness: 260, damping: 20, mass: 1 };

/** Interpolate two equal-length point lists. */
export const mix = (a, b, t) => a.map((p, i) => [lerp(p[0], b[i][0], t), lerp(p[1], b[i][1], t)]);
const f = (n) => +n.toFixed(2);
/** Straight closed polygon. */
export const poly = (pts) => "M" + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join("L") + "Z";
/** Closed Catmull-Rom spline through points, as cubic Béziers. */
export function catmullRom(pts, k = 1) {
  const n = pts.length;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + ((p2[0] - p0[0]) / 6) * k, p1[1] + ((p2[1] - p0[1]) / 6) * k];
    const c2 = [p2[0] - ((p3[0] - p1[0]) / 6) * k, p2[1] - ((p3[1] - p1[1]) / 6) * k];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + "Z";
}

/* ---------- shapes ---------- */
const PLAY = [[[7, 4], [13.5, 8], [13.5, 16], [7, 20]], [[13.5, 8], [20, 12], [20, 12], [13.5, 16]]];
const PAUSE = [[[6, 5], [10, 5], [10, 19], [6, 19]], [[14, 5], [18, 5], [18, 19], [14, 19]]];

// Crescent = outer circle minus a "bite" circle, sampled to N points; sun = circle sampled from the same start angle.
function buildSunMoon(N = 24) {
  const O = [12, 12], R = 8.2, C = [16.6, 7.6], r = 6.6;
  const on = (c, rad, a) => [c[0] + Math.cos(a) * rad, c[1] + Math.sin(a) * rad];
  const outside = (a) => Math.hypot(...on(O, R, a).map((v, i) => v - C[i])) - r;
  // find the two angles where the outer circle crosses the bite circle
  const cross = [];
  for (let i = 0; i < 720; i++) {
    const a0 = (i / 720) * TAU, a1 = ((i + 1) / 720) * TAU;
    if (Math.sign(outside(a0)) !== Math.sign(outside(a1))) {
      let lo = a0, hi = a1;
      for (let j = 0; j < 30; j++) { const m = (lo + hi) / 2; if (Math.sign(outside(m)) === Math.sign(outside(lo))) lo = m; else hi = m; }
      cross.push((lo + hi) / 2);
    }
  }
  let [a1, a2] = cross; // visible arc must be the long way round (outside the bite)
  if (outside((a1 + a2) / 2) < 0) [a1, a2] = [a2, a1 + TAU];
  else if (a2 < a1) a2 += TAU;
  const M = N / 2, moon = [];
  for (let i = 0; i <= M; i++) moon.push(on(O, R, lerp(a1, a2, i / M)));
  // back along the bite circle, through the part inside the outer circle
  const p1 = on(O, R, a1), p2 = on(O, R, a2);
  let b2 = Math.atan2(p2[1] - C[1], p2[0] - C[0]), b1 = Math.atan2(p1[1] - C[1], p1[0] - C[0]);
  const mid = (x, y) => on(C, r, (x + y) / 2);
  const inside = (pt) => Math.hypot(pt[0] - O[0], pt[1] - O[1]) < R;
  if (!inside(mid(b2, b1))) { if (b1 > b2) b1 -= TAU; else b1 += TAU; }
  for (let i = 1; i < M; i++) moon.push(on(C, r, lerp(b2, b1, i / M)));
  const sun = Array.from({ length: N }, (_, i) => on(O, 5.2, a1 + (i / N) * TAU));
  return { sun, moon };
}

const BLOBS = [
  [70, 62, 74, 60, 72, 64, 70, 66],
  [58, 78, 60, 76, 56, 80, 62, 72],
  [80, 56, 66, 82, 54, 70, 78, 58],
  [64, 70, 82, 56, 76, 62, 58, 80],
];
const blobPts = (radii, t, wobble) => radii.map((rad, i) => {
  const a = (i / radii.length) * TAU - Math.PI / 2;
  const rr = rad + (wobble ? Math.sin(t * 1.3 + i * 1.7) * 3.2 + Math.sin(t * 0.7 + i) * 2 : 0);
  return [100 + Math.cos(a) * rr, 100 + Math.sin(a) * rr];
});

export default function mount(root) {
  const calm = reduced();
  const offs = [];
  const on = (el, ev, fn) => { if (!el) return; el.addEventListener(ev, fn); offs.push(() => el.removeEventListener(ev, fn)); };

  /* play / pause */
  const ppBtn = root.querySelector('[data-morph="playpause"]');
  const ppA = root.querySelector(".pm-pp-a"), ppB = root.querySelector(".pm-pp-b");
  const pp = spring(0, { ...MORPH, onUpdate: (t) => {
    ppA.setAttribute("d", poly(mix(PLAY[0], PAUSE[0], t)));
    ppB.setAttribute("d", poly(mix(PLAY[1], PAUSE[1], t)));
  } });
  pp.jump(0);
  on(ppBtn, "click", () => {
    const playing = ppBtn.getAttribute("aria-pressed") !== "true";
    ppBtn.setAttribute("aria-pressed", String(playing));
    ppBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    pp.set(playing ? 1 : 0);
  });

  /* sun / moon */
  const smBtn = root.querySelector('[data-morph="sunmoon"]');
  const sky = root.querySelector(".pm-sky");
  const body = root.querySelector(".pm-body"), raysG = root.querySelector(".pm-rays"), smG = root.querySelector(".pm-sm");
  const { sun, moon } = buildSunMoon(24);
  const rays = Array.from({ length: 8 }, (_, i) => {
    const l = document.createElementNS("http://www.w3.org/2000/svg", "line");
    raysG.append(l);
    return { l, a: (i / 8) * TAU };
  });
  const sm = spring(0, { ...MORPH, onUpdate: (t) => {
    body.setAttribute("d", catmullRom(mix(sun, moon, t)));
    const k = Math.min(1, Math.max(0, t));
    rays.forEach(({ l, a }, i) => {
      const local = Math.min(1, Math.max(0, k * 1.6 - (i % 2) * 0.15)); // rays retract slightly staggered
      const r1 = lerp(7.6, 6, local), r2 = lerp(10.6, 6, local);
      l.setAttribute("x1", f(12 + Math.cos(a) * r1)); l.setAttribute("y1", f(12 + Math.sin(a) * r1));
      l.setAttribute("x2", f(12 + Math.cos(a) * r2)); l.setAttribute("y2", f(12 + Math.sin(a) * r2));
      l.style.opacity = 1 - local;
    });
    smG.setAttribute("transform", `rotate(${f(45 * (t - 1))} 12 12)`);
  } });
  sm.jump(0);
  on(smBtn, "click", () => {
    const night = smBtn.getAttribute("aria-pressed") !== "true";
    smBtn.setAttribute("aria-pressed", String(night));
    smBtn.setAttribute("aria-label", night ? "Switch to day" : "Switch to night");
    sky.dataset.state = night ? "moon" : "sun";
    sm.set(night ? 1 : 0);
  });

  /* blob */
  const blobBtn = root.querySelector('[data-morph="blob"]');
  const blob = root.querySelector(".pm-blob"), shine = root.querySelector(".pm-blob-shine");
  let from = BLOBS[0], to = BLOBS[0], idx = 0, mixT = 1, lastSwitch = 0, now = 0;
  const bs = spring(1, { stiffness: 90, damping: 11, mass: 1, onUpdate: (v) => { mixT = v; if (calm) draw(0); } });
  const current = () => from.map((r, i) => lerp(r, to[i], mixT));
  const draw = (t) => {
    const pts = blobPts(current(), t, !calm);
    blob.setAttribute("d", catmullRom(pts));
    shine.setAttribute("d", blob.getAttribute("d"));
  };
  const next = () => { from = current(); idx = (idx + 1) % BLOBS.length; to = BLOBS[idx]; bs.jump(0); bs.set(1); lastSwitch = now; };
  on(blobBtn, "click", next);
  draw(0);
  const stop = calm ? () => {} : loopWhileVisible(blobBtn, (t) => {
    now = t;
    if (t - lastSwitch > 2.6) next();
    draw(t);
  });

  return () => { offs.forEach((fn) => fn()); pp.stop(); sm.stop(); bs.stop(); stop(); raysG.textContent = ""; };
}
