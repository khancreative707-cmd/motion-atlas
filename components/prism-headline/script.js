// Prism Headline — geometric optics, traced every frame the bench is moving.
// A collimated lamp beam (K parallel rays) aims at a 60° prism. For each of BANDS wavelengths the rays are
// refracted with Snell's law using a Cauchy index n(λ) = A + B/λ², attenuated by Fresnel (Schlick) at every
// interface, internally reflected when TIR says so, and leave as a parallel band. Bands are drawn twice:
// faintly into the air canvas (haze, fading with distance) and brightly into a low-res "spec" canvas that the
// headline shows through a multiply knockout — so words light up only where the spectrum truly lands.
import { clamp, reduced, finePointer } from "../../js/core.js";

const BANDS = 20, L0 = 405, L1 = 690;
const GLASS = { crown: { A: 1.5046, B: 0.0042 }, flint: { A: 1.6, B: 0.0135 }, atlas: { A: 1.52, B: 0.034 } };
const DPR = () => Math.min(1.5, window.devicePixelRatio || 1);
const TAU = Math.PI * 2;

// wavelength (nm) → linear-ish sRGB 0..1 (piecewise fit of the CIE curves, eye-sensitivity falloff at the ends)
function wl(l) {
  let r = 0, g = 0, b = 0;
  if (l < 440) { r = -(l - 440) / 60; b = 1; } else if (l < 490) { g = (l - 440) / 50; b = 1; }
  else if (l < 510) { g = 1; b = -(l - 510) / 20; } else if (l < 580) { r = (l - 510) / 70; g = 1; }
  else if (l < 645) { r = 1; g = -(l - 645) / 65; } else r = 1;
  const f = l < 420 ? 0.35 + 0.65 * (l - 380) / 40 : l > 660 ? 0.35 + 0.65 * (700 - l) / 40 : 1;
  return [Math.pow(r * f, 0.8), Math.pow(g * f, 0.8), Math.pow(b * f, 0.8)];
}
const LAMBDAS = Array.from({ length: BANDS }, (_, i) => L0 + ((L1 - L0) * i) / (BANDS - 1));
const COLORS = LAMBDAS.map(wl);
const hex = (c) => "#" + c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0")).join("");

// ---- 2D vector helpers
const dot = (ax, ay, bx, by) => ax * bx + ay * by;

// ray (o, d) vs segment (a, b): returns t along the ray or Infinity
function hitSeg(ox, oy, dx, dy, ax, ay, bx, by) {
  const ex = bx - ax, ey = by - ay, den = dx * ey - dy * ex;
  if (Math.abs(den) < 1e-9) return Infinity;
  const t = ((ax - ox) * ey - (ay - oy) * ex) / den, u = ((ax - ox) * dy - (ay - oy) * dx) / den;
  return t > 1e-6 && u >= 0 && u <= 1 ? t : Infinity;
}
// refract unit d through a surface with unit normal n pointing against d; eta = n1/n2. null on TIR.
function refract(dx, dy, nx, ny, eta) {
  const ci = -dot(nx, ny, dx, dy), k = 1 - eta * eta * (1 - ci * ci);
  if (k < 0) return null;
  const a = eta * ci - Math.sqrt(k);
  return { x: eta * dx + a * nx, y: eta * dy + a * ny, ci, ct: Math.sqrt(k) };
}
const schlick = (ci, n1, n2) => { const r0 = ((n1 - n2) / (n1 + n2)) ** 2; return r0 + (1 - r0) * (1 - ci) ** 5; };

export default function mount(root) {
  const host = root.querySelector(".ma-prism-headline");
  if (!host) return () => {};
  const bench = host.querySelector(".ph-bench"), spec = host.querySelector(".ph-spec"), air = host.querySelector(".ph-air");
  const title = host.querySelector(".ph-title"), words = [...host.querySelectorAll(".ph-w")], lampEl = host.querySelector(".ph-lamp");
  const out = { i: host.querySelector("[data-ph-i]"), d: host.querySelector("[data-ph-d]"), on: host.querySelector("[data-ph-on]"), n: host.querySelector("[data-ph-n]"), hint: host.querySelector("[data-ph-hint]"), live: host.querySelector("[data-ph-live]") };
  const glassBtns = [...host.querySelectorAll("[data-ph-glass]")];
  const sctx = spec.getContext("2d"), actx = air.getContext("2d");
  const listeners = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); listeners.push(() => el.removeEventListener(ev, fn, o)); };
  if (!sctx || !actx) { host.classList.add("ph-static"); return () => {}; }
  const calm = reduced(), fine = finePointer();

  let glass = GLASS[host.dataset.glass] || GLASS.atlas;
  const nOf = (l) => glass.A + glass.B / ((l / 1000) ** 2);
  const setGlass = (b) => {
    glass = GLASS[b.dataset.phGlass]; glassBtns.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    out.n.textContent = `n ${nOf(L1).toFixed(2)}–${nOf(L0).toFixed(2)}`; dirty = true; kick();
  };
  glassBtns.forEach((b) => on(b, "click", () => setGlass(b)));
  out.n.textContent = `n ${nOf(L1).toFixed(2)}–${nOf(L0).toFixed(2)}`;

  // ---- layout (CSS px of the bench)
  let W = 0, H = 0, dpr = 1, side = 120, cx = 0, cy = 0, beamW = 20, wordBoxes = [], aim = { x: 0, y: 0 }, mobile = false;
  const prism = { a: -Math.PI / 2, v: 0, t: -Math.PI / 2 };           // rotation of the apex direction (spring)
  const lamp = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 };
  let verts = [];
  const computeVerts = () => {
    const R = side / Math.sqrt(3);
    verts = [0, 1, 2].map((k) => ({ x: cx + R * Math.cos(prism.a + (k * TAU) / 3), y: cy + R * Math.sin(prism.a + (k * TAU) / 3) }));
  };
  // the lamp is pointed a little above the centre, toward the apex — the textbook setup (aiming at the centroid
  // would put every minimum-deviation beam straight into a vertex, by symmetry)
  const aimAt = () => ({ x: cx + 0.42 * (verts[0].x - cx), y: cy + 0.42 * (verts[0].y - cy) });
  const inPrism = (x, y) => {
    let s = 0;
    for (let k = 0; k < 3; k++) { const a = verts[k], b = verts[(k + 1) % 3]; const c = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x); s += c > 0 ? 1 : -1; }
    return Math.abs(s) === 3;
  };

  // ---- trace one ray of wavelength l; returns { pts, ex, ey, dx, dy, I, rIn } (ex/ey: exit point) or null if it misses
  const trace = (ox, oy, dx, dy, l) => {
    const n = nOf(l), pts = [{ x: ox, y: oy }];
    let inside = false, I = 1, rIn = null, x = ox, y = oy, last = -1, inF = -1;
    for (let bounce = 0; bounce < 6; bounce++) {
      let best = Infinity, e = -1;
      for (let k = 0; k < 3; k++) {
        if (k === last && inside) continue;
        const a = verts[k], b = verts[(k + 1) % 3], t = hitSeg(x, y, dx, dy, a.x, a.y, b.x, b.y);
        if (t < best) { best = t; e = k; }
      }
      if (e < 0) return inside ? null : { pts, miss: true, ex: x, ey: y, dx, dy, I, rIn };
      x += dx * best; y += dy * best; pts.push({ x, y });
      const a = verts[e], b = verts[(e + 1) % 3];
      let nx = b.y - a.y, ny = -(b.x - a.x); const ln = Math.hypot(nx, ny); nx /= ln; ny /= ln;
      if (dot(nx, ny, x - cx, y - cy) < 0) { nx = -nx; ny = -ny; }       // outward normal
      if (!inside) {
        const r = refract(dx, dy, nx, ny, 1 / n); if (!r) return null;
        const R = schlick(r.ci, 1, n); I *= 1 - R;
        const rx = dx + 2 * r.ci * nx, ry = dy + 2 * r.ci * ny; rIn = { x, y, dx: rx, dy: ry, R, ci: r.ci };
        dx = r.x; dy = r.y; inside = true; inF = e;
      } else {
        const r = refract(dx, dy, -nx, -ny, n);
        if (!r) { const ci = dot(nx, ny, dx, dy); dx -= 2 * ci * nx; dy -= 2 * ci * ny; I *= 0.98; last = e; continue; } // TIR
        I *= 1 - schlick(Math.min(r.ci, r.ct), 1, n);
        return { pts, ex: x, ey: y, dx: r.x, dy: r.y, I, face: e, inF, rIn, sig: inF * 10 + e + pts.length * 100 };
      }
      last = e;
    }
    return null;
  };

  // aim: search prism turns × lamp positions for a clean textbook path (enter one face, leave another, no TIR,
  // every wavelength through the same faces) whose 550 nm ray lands on the headline. Runs only on layout / Enter.
  const autoAim = (offsetDeg = 0, tgt = aim, near = null) => {
    const keep = prism.a;
    let bestS = Infinity, best = null;
    const rots = near ? 21 : 30, base = near ? near.rot : -Math.PI / 2;
    let bestErr = Infinity;
    for (let ri = 0; ri < rots; ri++) {
      const rd = near ? (ri - 10) * 6 : ri * 12 - 180;
      prism.a = base + (rd * Math.PI) / 180; computeVerts();
      for (const R of [side * 1.25, side * 1.65, side * 2.1]) for (let deg = 0; deg < 360; deg += 3) {
        const p = (deg * Math.PI) / 180, lx = cx + R * Math.cos(p), ly = cy + R * Math.sin(p);
        if (lx < 30 || lx > W - 30 || ly < 30 || ly > H - 30) continue;
        const ap = aimAt(), d = Math.hypot(ap.x - lx, ap.y - ly), ux = (ap.x - lx) / d, uy = (ap.y - ly) / d;
        const rs = [405, 550, 690].map((l) => trace(lx, ly, ux, uy, l));
        const e1 = trace(lx - uy * beamW / 2, ly + ux * beamW / 2, ux, uy, 405), e2 = trace(lx + uy * beamW / 2, ly - ux * beamW / 2, ux, uy, 690);
        const all = [...rs, e1, e2];
                if (all.some((r) => !r || r.miss || r.pts.length !== 3 || r.face !== rs[1].face || r.inF !== rs[1].inF)) continue;
        const want = Math.atan2(tgt.y - rs[1].ey, tgt.x - rs[1].ex);
        const ang = Math.atan2(rs[1].dy, rs[1].dx), err = Math.abs(Math.atan2(Math.sin(ang - want), Math.cos(ang - want)));
        const spread = Math.acos(clamp(dot(rs[0].dx, rs[0].dy, rs[2].dx, rs[2].dy), -1, 1));
        const sc = err * 4 + (near ? Math.abs(rd) / 900 + Math.abs(Math.atan2(Math.sin(p - near.p), Math.cos(p - near.p))) * 0.03 + Math.abs(R - near.R) / side * 0.02 : Math.abs(rd) / 300) + (1 - rs[1].I) * 0.5 + Math.max(0, spread - 0.24) * 6;
                if (sc < bestS) { bestS = sc; bestErr = err; best = { p, R, rot: prism.a }; }
      }
    }
    prism.a = keep; computeVerts();
    if (near && (!best || bestErr > 0.08)) return null;
    if (!best) best = { p: Math.PI * 0.8, R: side * 1.5, rot: -Math.PI / 2 };
    const R = best.R;
    const p = best.p + (offsetDeg * Math.PI) / 180;
    return { x: clamp(cx + R * Math.cos(p), 24, W - 24), y: clamp(cy + R * Math.sin(p), 24, H - 24), rot: best.rot };
  };

  const layout = () => {
    const r = bench.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const first = !W;
    W = r.width; H = r.height; dpr = DPR(); mobile = W < 560;
    air.width = Math.round(W * dpr); air.height = Math.round(H * dpr);
    spec.width = Math.max(1, Math.round(W * 0.5)); spec.height = Math.max(1, Math.round(H * 0.5));   // light is soft; half-res is plenty
    side = mobile ? clamp(W * 0.3, 92, 130) : clamp(Math.min(W * 0.16, H * 0.36), 100, 170);
    beamW = side * 0.2;
    cx = mobile ? W * 0.5 : W * 0.2; cy = mobile ? H * 0.75 : H * 0.54;
    computeVerts();
    const tr = title.getBoundingClientRect();
    aim = { x: tr.left - r.left + tr.width * 0.5, y: tr.top - r.top + tr.height * 0.5 };
    wordBoxes = words.map((w) => { const b = w.getBoundingClientRect(); return { el: w, x: b.left - r.left + b.width / 2, y: b.top - r.top + b.height / 2, t: w.textContent.replace(/[.,]/g, "") }; });
    if (first) {
      const g = autoAim(), s = calm ? g : autoAim(-28);
      lamp.x = s.x; lamp.y = s.y; lamp.tx = g.x; lamp.ty = g.y; prism.a = prism.t = g.rot; computeVerts();
    } else { lamp.tx = lamp.x = clamp(lamp.tx, 20, W - 20); lamp.ty = lamp.y = clamp(lamp.ty, 20, H - 20); }
    dirty = true; return true;
  };

  // ---- drawing
  let dirty = true, litKey = "";
  const bandPoly = (a, b, len) => [a.ex, a.ey, b.ex, b.ey, b.ex + b.dx * len, b.ey + b.dy * len, a.ex + a.dx * len, a.ey + a.dy * len];
  const fillPoly = (ctx, p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); };
  const inQuad = (p, x, y) => {
    let s = 0; for (let i = 0; i < 8; i += 2) { const ax = p[i], ay = p[i + 1], bx = p[(i + 2) % 8], by = p[(i + 3) % 8]; s += (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0 ? 1 : -1; }
    return Math.abs(s) === 4;
  };

  const draw = () => {
    if (!W) return;
    // push the lamp out of the glass
    let lx = lamp.x, ly = lamp.y; const md = side * 0.85, dd = Math.hypot(lx - cx, ly - cy) || 1;
    if (dd < md) { lx = cx + ((lx - cx) / dd) * md; ly = cy + ((ly - cy) / dd) * md; }
    lampEl.style.transform = `translate(${lx}px, ${ly}px)`;
    const ap = aimAt(), d = Math.hypot(ap.x - lx, ap.y - ly), ux = (ap.x - lx) / d, uy = (ap.y - ly) / d, px = -uy, py = ux;
    const offs = [-0.5, -0.25, 0, 0.25, 0.5].map((f) => f * beamW), LEN = Math.hypot(W, H) * 1.4;

    const traced = LAMBDAS.map((l) => offs.map((o) => trace(lx + px * o, ly + py * o, ux, uy, l)));
    const c550 = trace(lx, ly, ux, uy, 550);

    // AIR: haze, prism, beams
    actx.setTransform(dpr, 0, 0, dpr, 0, 0); actx.clearRect(0, 0, W, H);
    actx.globalCompositeOperation = "lighter";
    // incoming white beam (to the entry points of the centre wavelength)
    const mid = traced[BANDS >> 1];
    if (mid[0] && mid[4] && mid[0].pts[1] && mid[4].pts[1]) {
      const g = actx.createLinearGradient(lx, ly, mid[2] ? mid[2].pts[1].x : cx, mid[2] ? mid[2].pts[1].y : cy);
      g.addColorStop(0, "rgba(255,252,240,0.5)"); g.addColorStop(1, "rgba(255,252,240,0.22)");
      actx.fillStyle = g;
      fillPoly(actx, [lx + px * offs[0], ly + py * offs[0], lx + px * offs[4], ly + py * offs[4], mid[4].pts[1].x, mid[4].pts[1].y, mid[0].pts[1].x, mid[0].pts[1].y]);
    } else {
      actx.strokeStyle = "rgba(255,252,240,0.35)"; actx.lineWidth = beamW; actx.beginPath(); actx.moveTo(lx, ly); actx.lineTo(lx + ux * LEN, ly + uy * LEN); actx.stroke();
    }
    // Fresnel reflection off the entry face
    if (c550 && c550.rIn) {
      const r = c550.rIn, g = actx.createLinearGradient(r.x, r.y, r.x + r.dx * 150, r.y + r.dy * 150);
      g.addColorStop(0, `rgba(255,252,240,${clamp(r.R * 1.2, 0.03, 0.4)})`); g.addColorStop(1, "rgba(255,252,240,0)");
      actx.strokeStyle = g; actx.lineWidth = 2; actx.beginPath(); actx.moveTo(r.x, r.y); actx.lineTo(r.x + r.dx * 150, r.y + r.dy * 150); actx.stroke();
    }
    // inside the glass: each wavelength's path, summing to white then fanning
    // pairs of neighbouring rays that took the same path through the glass form one band (a beam straddling
    // the apex splits into two honest sub-beams instead of a bogus polygon)
    const ok = (r) => r && !r.miss && r.sig !== undefined;
    actx.lineWidth = 1.2;
    const polys = [];
    traced.forEach((rays, i) => {
      const c = COLORS[i], rgb = `${c[0] * 255 | 0},${c[1] * 255 | 0},${c[2] * 255 | 0}`;
      for (let k = 0; k < rays.length - 1; k++) {
        const a = rays[k], b = rays[k + 1];
        if (!ok(a) || !ok(b) || a.sig !== b.sig) continue;
        actx.fillStyle = `rgba(${rgb},0.07)`;
        const ia = [a.pts[1].x, a.pts[1].y]; for (let j = 2; j < a.pts.length; j++) ia.push(a.pts[j].x, a.pts[j].y);
        const ib = [b.pts[1].x, b.pts[1].y]; for (let j = 2; j < b.pts.length; j++) ib.push(b.pts[j].x, b.pts[j].y);
        for (let j = 0; j + 2 < ia.length; j += 2) fillPoly(actx, [ia[j], ia[j + 1], ib[j], ib[j + 1], ib[j + 2], ib[j + 3], ia[j + 2], ia[j + 3]]);
        polys.push({ p: bandPoly(a, b, LEN), I: (a.I + b.I) / 2, c, i, a });
      }
    });
    for (const q of polys) {
      const { a, c } = q, rgb = `${c[0] * 255 | 0},${c[1] * 255 | 0},${c[2] * 255 | 0}`;
      const g = actx.createLinearGradient(a.ex, a.ey, a.ex + a.dx * W * 0.9, a.ey + a.dy * W * 0.9);
      g.addColorStop(0, `rgba(${rgb},${0.09 * q.I})`); g.addColorStop(0.35, `rgba(${rgb},${0.04 * q.I})`); g.addColorStop(1, `rgba(${rgb},0)`);
      actx.fillStyle = g; fillPoly(actx, q.p);
    }
    // lamp
    const lg = actx.createRadialGradient(lx, ly, 0, lx, ly, 46);
    lg.addColorStop(0, "rgba(255,250,232,0.95)"); lg.addColorStop(0.12, "rgba(255,246,220,0.55)"); lg.addColorStop(1, "rgba(255,240,210,0)");
    actx.fillStyle = lg; actx.beginPath(); actx.arc(lx, ly, 46, 0, TAU); actx.fill();
    // prism glass: body, edges, a specular hit where the beam enters and a spectral glint where it leaves
    actx.globalCompositeOperation = "source-over";
    const pg = actx.createLinearGradient(verts[0].x, verts[0].y, cx, cy + side * 0.4);
    pg.addColorStop(0, "rgba(242,241,234,0.10)"); pg.addColorStop(1, "rgba(242,241,234,0.025)");
    actx.fillStyle = pg; actx.beginPath(); verts.forEach((v, k) => (k ? actx.lineTo(v.x, v.y) : actx.moveTo(v.x, v.y))); actx.closePath(); actx.fill();
    actx.strokeStyle = "rgba(242,241,234,0.42)"; actx.lineWidth = 1; actx.stroke();
    actx.globalCompositeOperation = "lighter";
    if (c550 && c550.pts[1]) {
      const h = c550.pts[1], sg = actx.createRadialGradient(h.x, h.y, 0, h.x, h.y, beamW * 1.4);
      sg.addColorStop(0, "rgba(255,255,248,0.55)"); sg.addColorStop(1, "rgba(255,255,248,0)"); actx.fillStyle = sg; actx.beginPath(); actx.arc(h.x, h.y, beamW * 1.4, 0, TAU); actx.fill();
    }
    actx.globalCompositeOperation = "source-over";

    // SPEC: what the paper (headline) receives — dim ambient + the bands at full strength
    const s = spec.width / W;
    sctx.setTransform(s, 0, 0, s, 0, 0); sctx.globalCompositeOperation = "source-over";
    sctx.fillStyle = "#34342f"; sctx.fillRect(0, 0, W, H);
    sctx.globalCompositeOperation = "lighter";
    for (const q of polys) {
      if (!q) continue; const c = q.c;
      sctx.fillStyle = `rgba(${c[0] * 255 | 0},${c[1] * 255 | 0},${c[2] * 255 | 0},${0.16 * q.I})`; fillPoly(sctx, q.p);
    }
    sctx.globalCompositeOperation = "source-over";

    // readouts + which word the light is on
    let bestW = null, bestL = 0, bestN = 0;
    for (const w of wordBoxes) {
      let n = 0, lsum = 0;
      polys.forEach((q) => { if (inQuad(q.p, w.x, w.y)) { n++; lsum += LAMBDAS[q.i]; } });
      if (n > bestN) { bestN = n; bestW = w; bestL = lsum / n; }
    }
    if (c550 && c550.pts[1] && !c550.miss) {
      out.i.textContent = `${(Math.acos(clamp(c550.rIn ? c550.rIn.ci : 1, 0, 1)) * 180 / Math.PI).toFixed(1)}°`;
      out.d.textContent = `${(Math.acos(clamp(dot(ux, uy, c550.dx, c550.dy), -1, 1)) * 180 / Math.PI).toFixed(1)}°`;
    } else { out.i.textContent = "—"; out.d.textContent = "TIR"; }
    const key = bestW ? `${bestW.t}|${Math.round(bestL / 10) * 10}` : "none";
    if (key !== litKey) {
      litKey = key;
      if (bestW) { const col = hex(wl(bestL)); out.on.innerHTML = ""; const dotEl = document.createElement("i"); dotEl.style.background = col; out.on.append(dotEl, `${bestW.t.toLowerCase()} ${Math.round(bestL)}nm`); }
      else out.on.textContent = "dark";
      announce(bestW ? `Light falls on “${bestW.t}”, around ${Math.round(bestL)} nanometres.` : "The spectrum misses the headline.");
    }
    dirty = false;
  };

  let liveT = 0;
  const announce = (msg) => { clearTimeout(liveT); liveT = setTimeout(() => { out.live.textContent = msg; }, 450); };

  // ---- motion: lamp + prism springs, loop only while settling
  let raf = 0, last = 0, visible = false, held = null;
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.033, (t - (last || t)) / 1000) || 1 / 60; last = t;
    let moving = false;
    runSteer();
    if (calm) { lamp.x = lamp.tx; lamp.y = lamp.ty; prism.a = prism.t; }
    else {
      const k = held ? 520 : 70, c = 2 * Math.sqrt(k) * (held ? 1 : 0.92);
      for (let i = 0; i < 2; i++) {
        const h = dt / 2;
        lamp.vx += (-k * (lamp.x - lamp.tx) - c * lamp.vx) * h; lamp.vy += (-k * (lamp.y - lamp.ty) - c * lamp.vy) * h;
        lamp.x += lamp.vx * h; lamp.y += lamp.vy * h;
        prism.v += (-160 * (prism.a - prism.t) - 2 * Math.sqrt(160) * 0.75 * prism.v) * h; prism.a += prism.v * h;
      }
      moving = Math.hypot(lamp.x - lamp.tx, lamp.y - lamp.ty) > 0.08 || Math.hypot(lamp.vx, lamp.vy) > 0.5 || Math.abs(prism.a - prism.t) > 1e-4 || Math.abs(prism.v) > 1e-3;
      if (!moving) { lamp.x = lamp.tx; lamp.y = lamp.ty; lamp.vx = lamp.vy = 0; prism.a = prism.t; prism.v = 0; }
    }
    computeVerts(); draw();
    if (moving) kick();
  };
  const kick = () => { if (!raf && visible && !document.hidden) { if (!last || performance.now() - last > 100) last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // ---- input
  const rel = (e) => { const r = bench.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const setLamp = (x, y) => { lamp.tx = clamp(x, 18, W - 18); lamp.ty = clamp(y, 18, H - 18); kick(); };
  let rotFrom = 0, rotBase = 0;
  on(bench, "pointerdown", (e) => {
    if (e.button > 0) return;
    const p = rel(e);
    if (e.target === lampEl) { held = "lamp"; lampEl.classList.add("ph-held"); bench.setPointerCapture(e.pointerId); e.preventDefault(); return; }
    if (inPrism(p.x, p.y) || Math.hypot(p.x - cx, p.y - cy) < side * 0.45) {
      held = "prism"; rotFrom = Math.atan2(p.y - cy, p.x - cx); rotBase = prism.t; bench.setPointerCapture(e.pointerId); e.preventDefault(); return;
    }
    if (e.target.closest(".ph-title") && e.pointerType === "mouse") return;    // let people select the words
    setLamp(p.x, p.y);
  });
  on(bench, "pointermove", (e) => {
    const p = rel(e);
    if (held === "lamp") { setLamp(p.x, p.y); return; }
    if (held === "prism") { const a = Math.atan2(p.y - cy, p.x - cx); let da = a - rotFrom; da = Math.atan2(Math.sin(da), Math.cos(da)); prism.t = rotBase + da; kick(); return; }
    if (W) bench.style.cursor = inPrism(p.x, p.y) ? "grab" : "";
    if (calm || !fine || e.pointerType !== "mouse") return;
    // hover: the lamp side of the bench moves the lamp, the rest of it is where you want the light to land
    const lampSide = mobile ? p.y > cy - side * 0.6 : p.x < cx + side * 0.6;
    if (lampSide) setLamp(p.x, p.y); else steerTo(p.x, p.y);
  });
  // hovering the words turns the prism (not the lamp) so the green-yellow middle of the spectrum lands under the pointer
  let steerQ = null;
  let steerAt = 0;
  const steerTo = (x, y) => { const t = performance.now(); if (t - steerAt < 140) return; steerAt = t; steerQ = { x, y }; kick(); };
  const runSteer = () => {
    if (!steerQ) return; const q = steerQ; steerQ = null;
    const near = { rot: prism.t, R: clamp(Math.hypot(lamp.tx - cx, lamp.ty - cy), side * 1.1, side * 2.2), p: Math.atan2(lamp.ty - cy, lamp.tx - cx) };
    const g = autoAim(0, q, near);
    if (g) { prism.t = g.rot; lamp.tx = g.x; lamp.ty = g.y; }
  };
  const release = () => { held = null; lampEl.classList.remove("ph-held"); };
  on(bench, "pointerup", release); on(bench, "pointercancel", release); on(bench, "lostpointercapture", release);
  on(bench, "keydown", (e) => {
    const big = e.shiftKey ? 10 : 3;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { prism.t += ((e.key === "ArrowLeft" ? -1 : 1) * big * Math.PI) / 180; kick(); e.preventDefault(); }
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const a = Math.atan2(lamp.ty - cy, lamp.tx - cx) + ((e.key === "ArrowUp" ? -1 : 1) * (e.shiftKey ? 12 : 4) * Math.PI) / 180, R = Math.hypot(lamp.tx - cx, lamp.ty - cy);
      setLamp(cx + R * Math.cos(a), cy + R * Math.sin(a)); e.preventDefault();
    } else if (e.key === "Enter") { const g = autoAim(); prism.t = g.rot; setLamp(g.x, g.y); e.preventDefault(); }
  });
  if (!fine) out.hint.textContent = "Tap to move the lamp";

  const ro = new ResizeObserver(() => { if (layout()) { computeVerts(); draw(); } });
  ro.observe(bench);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { if (!W) layout(); kick(); } else stop(); });
  io.observe(bench);
  const onVis = () => (document.hidden ? stop() : kick());
  document.addEventListener("visibilitychange", onVis);
  // the headline font changes word positions once it arrives
  let alive = true;
  document.fonts?.ready?.then(() => { if (alive && layout()) { computeVerts(); kick(); draw(); } });
  if (layout()) draw();

  return () => {
    alive = false; stop(); clearTimeout(liveT); io.disconnect(); ro.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    listeners.forEach((u) => u());
    for (const c of [spec, air]) { c.width = c.height = 0; }
  };
}
