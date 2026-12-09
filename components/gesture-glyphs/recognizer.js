// A small $1-style unistroke recognizer (Wobbrock et al. 2007), written for Ink Commands.
// Differences from vanilla $1: uniform scaling (keeps a line a line) and an orientation-sensitive
// rotation search (±28°), so a check (✓) and a chevron (>) stay different glyphs.
const N = 48, SIZE = 250, HALF_DIAG = 0.5 * Math.hypot(SIZE, SIZE);
const PHI = 0.5 * (-1 + Math.sqrt(5)), RANGE = (28 * Math.PI) / 180, PREC = (2 * Math.PI) / 180;

const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export function pathLength(pts) { let d = 0; for (let i = 1; i < pts.length; i++) d += dist(pts[i - 1], pts[i]); return d; }

export function resample(points, n = N) {
  const pts = points.map((p) => ({ x: p.x, y: p.y }));
  const I = pathLength(pts) / (n - 1); let D = 0; const out = [{ ...pts[0] }];
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (D + d >= I && d > 0) {
      const t = (I - D) / d;
      const q = { x: pts[i - 1].x + t * (pts[i].x - pts[i - 1].x), y: pts[i - 1].y + t * (pts[i].y - pts[i - 1].y) };
      out.push(q); pts.splice(i, 0, q); D = 0;
    } else D += d;
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] });
  return out.slice(0, n);
}
export function centroid(pts) { let x = 0, y = 0; for (const p of pts) { x += p.x; y += p.y; } return { x: x / pts.length, y: y / pts.length }; }
export function bbox(pts) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const p of pts) { a = Math.min(a, p.x); b = Math.min(b, p.y); c = Math.max(c, p.x); d = Math.max(d, p.y); }
  return { x: a, y: b, w: c - a, h: d - b };
}
function normalize(points) {
  const pts = resample(points); const b = bbox(pts); const s = SIZE / Math.max(b.w, b.h, 1e-6); const c = centroid(pts);
  return pts.map((p) => ({ x: (p.x - c.x) * s, y: (p.y - c.y) * s }));
}
const rotate = (pts, th) => { const c = Math.cos(th), s = Math.sin(th); return pts.map((p) => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c })); };
function pathDistance(a, b) { let d = 0; for (let i = 0; i < a.length; i++) d += dist(a[i], b[i]); return d / a.length; }
function bestAngleDistance(pts, T) {
  let a = -RANGE, b = RANGE, x1 = PHI * a + (1 - PHI) * b, x2 = (1 - PHI) * a + PHI * b;
  let f1 = pathDistance(rotate(pts, x1), T), f2 = pathDistance(rotate(pts, x2), T);
  while (Math.abs(b - a) > PREC) {
    if (f1 < f2) { b = x2; x2 = x1; f2 = f1; x1 = PHI * a + (1 - PHI) * b; f1 = pathDistance(rotate(pts, x1), T); }
    else { a = x1; x1 = x2; f1 = f2; x2 = (1 - PHI) * a + PHI * b; f2 = pathDistance(rotate(pts, x2), T); }
  }
  return Math.min(f1, f2);
}

// ---- templates, in a unit box with y pointing down ----------------------------------------------
const poly = (...xy) => { const o = []; for (let i = 0; i < xy.length; i += 2) o.push({ x: xy[i], y: xy[i + 1] }); return o; };
const arc = (start, sweep, steps = 40, rx = 1, ry = 1) => Array.from({ length: steps + 1 }, (_, i) => { const a = start + (sweep * i) / steps; return { x: Math.cos(a) * rx, y: Math.sin(a) * ry }; });
const flipX = (pts) => pts.map((p) => ({ x: -p.x, y: p.y }));
const rev = (pts) => pts.slice().reverse();

function buildTemplates() {
  const T = [];
  const add = (name, pts) => T.push({ name, pts: normalize(pts) });
  for (let k = 0; k < 8; k++) {
    const s = (k / 8) * Math.PI * 2;
    for (const sweep of [Math.PI * 2, Math.PI * 1.85]) { add("circle", arc(s, sweep)); add("circle", arc(s, -sweep)); }
    add("circle", arc(s, Math.PI * 2, 40, 1.25, 0.85)); add("circle", arc(s, -Math.PI * 2, 40, 1.25, 0.85));
  }
  add("check", poly(0, 0.55, 0.32, 0.9, 1, 0));
  add("check", poly(0, 0.62, 0.25, 0.92, 0.9, 0));
  add("check", poly(0.05, 0.45, 0.38, 1, 1, 0.05));
  for (const n of [3, 4, 5]) {
    const z = []; for (let i = 0; i <= n; i++) z.push(i / n, i % 2 ? 0 : 0.7);
    add("zigzag", poly(...z)); add("zigzag", rev(poly(...z)));
    const z2 = []; for (let i = 0; i <= n; i++) z2.push(i / n, i % 2 ? 0.7 : 0);
    add("zigzag", poly(...z2)); add("zigzag", rev(poly(...z2)));
  }
  const scrib = poly(0, 0, 1, 0.12, 0.05, 0.3, 1, 0.45, 0.05, 0.62, 1, 0.75);
  add("zigzag", scrib); add("zigzag", flipX(scrib));
  for (const a of [0.3, 0.45, 1]) for (const n of [3, 4, 5]) for (const ph of [0, 1]) {
    const z = []; for (let i = 0; i <= n; i++) z.push(i / n, (i + ph) % 2 ? 0 : a); add("zigzag", poly(...z)); add("zigzag", rev(poly(...z)));
  }
  // rejection shapes: near-misses that should read as "not a command" rather than the closest glyph
  for (const a of [0, 0.4, -0.4, 1.57]) { add("_", [{ x: 0, y: 0 }, { x: Math.cos(a), y: Math.sin(a) }]); add("_", [{ x: Math.cos(a), y: Math.sin(a) }, { x: 0, y: 0 }]); }
  add("_", poly(0.5, 0, 1, 0.87, 0, 0.87, 0.5, 0)); add("_", poly(0.5, 0, 0, 0.87, 1, 0.87, 0.5, 0));
  add("_", [...arc(-1.5, 3.4, 20), ...arc(-1.5, -3.4, 20).map((p) => ({ x: p.x, y: p.y + 2 }))]);
  add("_", poly(0, 0, 1, 0, 1, 1, 0, 1, 0, 0));
  add("arrow", poly(0, 0.5, 1, 0.5, 0.72, 0.25, 1, 0.5, 0.72, 0.75));
  add("arrow", poly(0, 0.5, 1, 0.5, 0.7, 0.2));
  add("arrow", poly(0, 0.5, 1, 0.5, 0.7, 0.8));
  add("arrow", poly(0, 0, 0.6, 0.5, 0, 1));
  add("arrow", poly(0, 0, 0.75, 0.5, 0, 1));
  return T;
}
const TEMPLATES = buildTemplates();

/** Recognize a stroke. Returns { name, score } (score 0..1) or { name: null } for strokes too small. */
export function recognize(points, threshold = 0.83) {
  if (points.length < 6) return { name: null, score: 0, reason: "short" };
  const b = bbox(points);
  if (Math.max(b.w, b.h) < 28 || pathLength(points) < 60) return { name: null, score: 0, reason: "short" };
  const pts = normalize(points);
  let best = null, bestD = Infinity;
  for (const t of TEMPLATES) { const d = bestAngleDistance(pts, t.pts); if (d < bestD) { bestD = d; best = t; } }
  const score = 1 - bestD / HALF_DIAG;
  return score >= threshold && best.name !== "_" ? { name: best.name, score } : { name: null, score, guess: best.name === "_" ? null : best.name, reason: "unknown" };
}

// ---- icon shapes each glyph morphs into (polylines in a -0.5..0.5 box) ------------------------------
export const ICONS = {
  circle: [...arc(-Math.PI * 0.75, Math.PI * 2, 36, 0.27, 0.27).map((p) => ({ x: p.x - 0.08, y: p.y - 0.08 })), { x: 0.34, y: 0.34 }], // magnifier
  check: poly(-0.34, 0.02, -0.1, 0.27, 0.36, -0.26),
  zigzag: [...arc(Math.PI * 0.05, -Math.PI * 1.15, 26, 0.3, 0.27).map((p) => ({ x: p.x + 0.04, y: p.y + 0.06 })), { x: -0.38, y: -0.02 }, { x: -0.26, y: -0.12 }], // undo hook
  arrow: poly(-0.36, 0, 0.36, 0, 0.12, -0.22, 0.36, 0, 0.12, 0.22),
};
export { N };
