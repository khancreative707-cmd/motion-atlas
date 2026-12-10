import { clamp, reduced } from "../../js/core.js";

// Gear Train Settings — export settings on a real spur-gear train. A small drive gear (18 teeth, the crank) meshes
// with three settings gears (36T, 27T, 30T). Meshing gears share pitch-line speed, so each one turns at
// TA/Ti of the drive, opposite way round, and its value moves at that ratio: one turn of the crank moves
// resolution half as far as it moves the crank, quality two-thirds, frame rate three-fifths. Tooth phase is
// solved exactly (β = φ + π − π/Ti + (φ − α)·TA/Ti + k·2π/Ti), so the teeth interlock at every angle.
// "hold" slides a gear radially out of mesh: it stops following, can be turned on its own, and when it is
// slid back in it rotates to the nearest tooth (≤ ½ pitch) so it can mesh again. Every gear has end stops;
// the whole train jams when any engaged gear reaches one. The drive coasts on inertia (reflected inertia of
// every engaged gear, I·(TA/Ti)²) with viscous + Coulomb friction, and bounces softly off a jam.

const NS = "http://www.w3.org/2000/svg";
const M = 4;                                  // module (svg units per tooth of diameter)
const TA = 18;
const A = { x: 238, y: 204 };
const RANGE = (300 * Math.PI) / 180;          // each settings gear travels 300° end to end
const RES = [360, 480, 720, 1080, 1440, 2160];
const GEARS = [
  { key: "b", T: 36, phi: Math.PI * 0.86, v0: 0.6, name: "Resolution" },
  { key: "c", T: 27, phi: -Math.PI * 0.27, v0: 0.7, name: "Quality" },
  { key: "d", T: 30, phi: Math.PI * 0.36, v0: 0.375, name: "Frame rate" },
];
const fmtVal = (key, v) => {
  if (key === "b") { const r = RES[Math.round(v * (RES.length - 1))]; return r === 2160 ? "4K" : r + "p"; }
  if (key === "c") return Math.round(40 + v * 60) + "%";
  return Math.round(12 + v * 48) + " fps";
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function gearPath(T) {
  const r = (M * T) / 2, ra = r + M, rf = r - 1.25 * M, p = Math.PI / T;
  const pt = (rad, a) => `${(Math.cos(a) * rad).toFixed(2)} ${(Math.sin(a) * rad).toFixed(2)}`;
  let d = "";
  for (let k = 0; k < T; k++) {
    const c = (k * 2 * Math.PI) / T;
    d += (k ? " L" : "M") + pt(rf, c - 0.66 * p) + " L" + pt(r - 0.4 * M, c - 0.56 * p) + " L" + pt(r, c - 0.48 * p) + " L" + pt(ra - 0.3, c - 0.27 * p)
      + " Q" + pt(ra + 0.5, c) + " " + pt(ra - 0.3, c + 0.27 * p) + " L" + pt(r, c + 0.48 * p) + " L" + pt(r - 0.4 * M, c + 0.56 * p) + " L" + pt(rf, c + 0.66 * p)
      + " A" + rf + " " + rf + " 0 0 1 " + pt(rf, c + 2 * p - 0.66 * p);
  }
  return d + " Z";
}

export default function mount(root) {
  const host = root.querySelector(".ma-gear-train-settings");
  if (!host) return () => {};
  const layer = host.querySelector("[data-gt-layer]");
  const hits = host.querySelector("[data-gt-hits]");
  const live = host.querySelector("[data-gt-live]");
  const metaEl = host.querySelector("[data-gt-meta]");
  const sizeEl = host.querySelector("[data-gt-size]");
  const cta = host.querySelector("[data-gt-cta]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };

  /* ---------- geometry + static drawing ---------- */
  const rA = (M * TA) / 2;
  const gs = GEARS.map((g) => {
    const r = (M * g.T) / 2, dist = rA + r;
    const cx = A.x + Math.cos(g.phi) * dist, cy = A.y + Math.sin(g.phi) * dist;
    const gain = TA / (g.T * RANGE);                                   // value per radian of drive
    const pitch = (2 * Math.PI) / g.T;
    const base0 = g.phi + Math.PI - Math.PI / g.T + g.phi * TA / g.T;  // mesh phase at α = 0, k = 0
    return { ...g, r, cx, cy, gain, pitch, base0, eng: true, c: g.v0, fv: g.v0, fw: 0, slide: 0, sv: 0, snap: 0, val: g.v0, row: host.querySelector(`[data-gt-row="${g.key}"]`) };
  });

  const behind = mk("g", { class: "gt-axles" }, layer);
  const build = (g, T, r, isDrive) => {
    const grp = mk("g", { class: "gt-gear" + (isDrive ? " is-drive" : "") }, layer);
    const spin = mk("g", {}, grp);
    mk("path", { d: gearPath(T), class: "gt-body" }, spin);
    const holes = isDrive ? 0 : T >= 30 ? 6 : 5;
    for (let i = 0; i < holes; i++) { const a = (i / holes) * Math.PI * 2; mk("circle", { cx: Math.cos(a) * r * 0.55, cy: Math.sin(a) * r * 0.55, r: r * 0.16, class: "gt-hole" }, spin); }
    if (!isDrive) {
      const g = gs.find((x) => x.T === T);
      const scale = mk("g", { class: "gt-scale" }, spin);
      // printed scale: value u sits under the fixed top index when the gear is at the angle that reads u
      const L = (u) => -Math.PI / 2 - (g.base0 - (u - g.v0) * RANGE);
      for (let i = 0; i <= 20; i++) {
        const u = i / 20, a = L(u), big = i % 5 === 0, r1 = r * 0.74, r2 = r * (big ? 0.88 : 0.82);
        mk("line", { x1: Math.cos(a) * r1, y1: Math.sin(a) * r1, x2: Math.cos(a) * r2, y2: Math.sin(a) * r2, class: big ? "is-big" : "" }, scale);
      }
      const a0 = L(0), a1 = L(1), rr = r * 0.7;
      mk("path", { d: `M${Math.cos(a0) * rr} ${Math.sin(a0) * rr} A${rr} ${rr} 0 1 1 ${Math.cos(a1) * rr} ${Math.sin(a1) * rr}`, class: "gt-arc" }, scale);
      g.stops = [a0, a1].map((a) => mk("circle", { cx: Math.cos(a) * r * 0.81, cy: Math.sin(a) * r * 0.81, r: 2.6, class: "gt-stop" }, spin));
      g.pin = mk("circle", { cx: 0, cy: -r * 0.81, r: 3.4, class: "gt-pin" }, grp);  // the fixed stop pin, rides with the arbor
    }
    mk("circle", { r: isDrive ? 11 : 9, class: "gt-hub" }, spin);
    mk("circle", { r: 3, class: "gt-axle" }, grp);
    return { grp, spin };
  };
  gs.forEach((g) => { mk("circle", { cx: g.cx, cy: g.cy, r: 5, class: "gt-boss" }, behind); Object.assign(g, build(g, g.T, g.r, false)); });
  const drive = build(null, TA, rA, true);
  const crank = mk("g", { class: "gt-crank" }, drive.spin);
  mk("path", { d: `M-4 0 L-2.6 -24 Q0 -27 2.6 -24 L4 0 Z`, class: "gt-arm" }, crank);
  mk("circle", { cx: 0, cy: -24, r: 8.5, class: "gt-knob" }, crank);
  mk("circle", { cx: 0, cy: -24, r: 3, class: "gt-knob-dot" }, crank);
  drive.grp.setAttribute("transform", `translate(${A.x} ${A.y})`);

  /* ---------- focusable hit targets over each gear ---------- */
  const VB = { x: 20, y: 40, w: 380, h: 352 };
  const mkHit = (label, cx, cy, r) => {
    const el = document.createElement("span");
    el.className = "gt-hit"; el.tabIndex = 0; el.setAttribute("role", "slider"); el.setAttribute("aria-label", label);
    el.setAttribute("aria-valuemin", "0"); el.setAttribute("aria-valuemax", "100");
    el.style.cssText = `left:${((cx - r - VB.x) / VB.w) * 100}%;top:${((cy - r - VB.y) / VB.h) * 100}%;width:${(2 * r / VB.w) * 100}%;height:${(2 * r / VB.h) * 100}%`;
    hits.append(el); return el;
  };
  const driveHit = mkHit("Drive crank, turns every linked setting", A.x, A.y, rA + 6);
  gs.forEach((g) => { g.hit = mkHit(g.name + " gear", g.cx, g.cy, g.r + 3); });

  /* ---------- state ---------- */
  let al = 0, om = 0, aim = null;                 // drive angle (rad, + = clockwise), angular velocity, keyboard target
  let drag = null, raf = 0, last = 0, visible = true, jamT = 0, jamFlash = null, touched = false, liveT = 0;

  const lim = () => {                             // α window where every engaged gear stays inside its stops
    let lo = -Infinity, hi = Infinity;
    for (const g of gs) if (g.eng) { lo = Math.max(lo, (0 - g.c) / g.gain); hi = Math.min(hi, (1 - g.c) / g.gain); }
    return [lo, hi];
  };
  const jammer = (side) => {                      // which engaged gear is pinning the train
    let best = null, bv = side > 0 ? Infinity : -Infinity;
    for (const g of gs) if (g.eng) { const b = side > 0 ? (1 - g.c) / g.gain : (0 - g.c) / g.gain; if (side > 0 ? b < bv : b > bv) { bv = b; best = g; } }
    return best;
  };
  const inertia = () => 1 + gs.reduce((s, g) => s + (g.eng ? 0.6 * (TA / g.T) ** 2 * (g.T / 18) ** 2 : 0), 0);

  const jam = (side, speed) => {
    const g = jammer(side);
    if (!g || RM) return;
    jamT = Math.min(1, 0.35 + Math.abs(speed) * 0.08);
    if (jamFlash) jamFlash.classList.remove("is-hit");
    jamFlash = g.grp; g.grp.classList.add("is-hit");
    say(`${g.name} is at its stop.`);
  };
  const say = (t) => { if (!live) return; clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 120); };

  const values = () => { for (const g of gs) g.val = g.eng ? g.c + g.gain * al : g.fv; };

  /* ---------- render ---------- */
  let lastTxt = "";
  const render = () => {
    values();
    const sx = jamT > 0 ? Math.sin(performance.now() / 18) * jamT * 1.6 : 0;
    layer.setAttribute("transform", sx ? `translate(${sx.toFixed(2)} 0)` : "");
    drive.spin.setAttribute("transform", `rotate(${((al * 180) / Math.PI).toFixed(3)})`);
    let held = 0;
    for (const g of gs) {
      const beta = g.base0 - (g.val - g.v0) * RANGE + g.snap;
      const out = g.slide * 12;
      g.grp.setAttribute("transform", `translate(${(g.cx + Math.cos(g.phi) * out).toFixed(2)} ${(g.cy + Math.sin(g.phi) * out).toFixed(2)})`);
      g.spin.setAttribute("transform", `rotate(${((beta * 180) / Math.PI).toFixed(3)})`);
      if (!g.eng) held++;
    }
    const txt = gs.map((g) => fmtVal(g.key, g.val)).join("|") + held;
    if (txt !== lastTxt) {
      lastTxt = txt;
      for (const g of gs) {
        g.row.querySelector("[data-gt-val]").textContent = fmtVal(g.key, g.val);
        g.hit.setAttribute("aria-valuenow", String(Math.round(g.val * 100)));
        g.hit.setAttribute("aria-valuetext", fmtVal(g.key, g.val) + (g.eng ? ", linked" : ", held"));
      }
      driveHit.setAttribute("aria-valuetext", gs.map((g) => `${g.name} ${fmtVal(g.key, g.val)}`).join(", "));
      const [lo, hi] = lim();
      driveHit.setAttribute("aria-valuenow", String(isFinite(lo) && isFinite(hi) && hi > lo ? Math.round(((al - lo) / (hi - lo)) * 100) : 50));
      if (metaEl) metaEl.textContent = `${3 - held} linked · ${held} held`;
      const res = RES[Math.round(gs[0].val * (RES.length - 1))], q = 0.4 + gs[1].val * 0.6, fps = 12 + gs[2].val * 48;
      const mb = (res * res * (16 / 9) * fps * 0.11 * q * q * 30) / 8e6;
      sizeEl.textContent = mb < 10 ? mb.toFixed(1) + " MB" : Math.round(mb) + " MB";
    }
    for (const g of gs) g.row.querySelector("[data-gt-bar]").style.transform = `scaleX(${clamp(g.val, 0, 1).toFixed(4)})`;
  };

  /* ---------- simulation ---------- */
  const step = (h) => {
    const [lo, hi] = lim();
    if (!drag) {
      if (aim !== null) {
        aim = clamp(aim, lo, hi);
        om += (160 * (aim - al) - 2 * Math.sqrt(160) * om) * h;
      } else {
        const I = inertia();
        const fr = (1.6 * om + Math.sign(om) * 0.9) / I;        // viscous + Coulomb, both shared by the whole train
        om = Math.abs(om) < Math.abs(fr * h) ? 0 : om - fr * h;
      }
      al += om * h;
      if (al > hi) { al = hi; if (om > 0.4) jam(1, om); om = -om * 0.28; if (aim !== null) aim = hi; }
      if (al < lo) { al = lo; if (om < -0.4) jam(-1, om); om = -om * 0.28; if (aim !== null) aim = lo; }
    }
    for (const g of gs) {
      if (!g.eng && !(drag && drag.g === g)) {
        if (g.aim != null) { g.fw += (160 * (g.aim - g.fv) - 25 * g.fw) * h; }
        else { const fr = 3 * g.fw + Math.sign(g.fw) * 0.25; g.fw = Math.abs(g.fw) < Math.abs(fr * h) ? 0 : g.fw - fr * h; }
        g.fv += g.fw * h;
        if (g.fv > 1) { g.fv = 1; g.fw = -g.fw * 0.28; } if (g.fv < 0) { g.fv = 0; g.fw = -g.fw * 0.28; }
      }
      const tgt = g.eng ? 0 : 1;
      g.sv += (300 * (tgt - g.slide) - 30 * g.sv) * h; g.slide += g.sv * h;
      g.snap *= Math.exp(-h * 14);
    }
    jamT = Math.max(0, jamT - h * 2.6);
  };
  const restful = () => !drag && Math.abs(om) < 1e-3 && (aim === null || Math.abs(aim - al) < 1e-4) && jamT <= 0
    && gs.every((g) => Math.abs(g.fw) < 1e-3 && Math.abs((g.eng ? 0 : 1) - g.slide) < 2e-3 && Math.abs(g.sv) < 0.01 && Math.abs(g.snap) < 1e-3 && (g.aim == null || Math.abs(g.aim - g.fv) < 1e-4));
  const settle = () => {
    if (aim !== null) { al = clamp(aim, ...lim()); aim = null; }
    om = 0; jamT = 0;
    for (const g of gs) { if (g.aim != null) { g.fv = g.aim; g.aim = null; } g.fw = 0; g.slide = g.eng ? 0 : 1; g.sv = 0; g.snap = 0; }
    if (jamFlash) { jamFlash.classList.remove("is-hit"); jamFlash = null; }
  };
  const tick = (t) => {
    raf = 0;
    let dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    while (dt > 1e-6) { const h = Math.min(dt, 1 / 240); step(h); dt -= h; }
    if (restful()) { settle(); render(); return; }
    render();
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (RM) { settle(); render(); return; }
    if (raf || !visible || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(tick);
  };

  /* ---------- clutch: slide a gear out of / into mesh ---------- */
  const setEngaged = (g, eng) => {
    if (g.eng === eng) return;
    if (!eng) { g.fv = g.c + g.gain * al; g.fw = 0; g.aim = null; g.eng = false; }
    else {
      // nearest tooth: value = v0 + α·gain − k·pitch/R, pick k so the gear moves ≤ half a tooth and stays inside its stops
      const unit = g.pitch / RANGE;
      let k = Math.round((g.v0 + g.gain * al - g.fv) / unit);
      let c = g.v0 - k * unit, v = c + g.gain * al;
      if (v > 1) { k += 1; c -= unit; } else if (v < 0) { k -= 1; c += unit; }
      v = c + g.gain * al;
      g.snap = RM ? 0 : (v - g.fv) * RANGE;     // remembered so the gear visibly rotates into the tooth gap
      g.c = c; g.eng = true;
    }
    const btn = g.row.querySelector("[data-gt-hold]");
    btn.setAttribute("aria-pressed", String(!eng));
    btn.textContent = eng ? "hold" : "held";
    g.row.classList.toggle("is-held", !eng);
    g.grp.classList.toggle("is-free", !eng);
    say(eng ? `${g.name} back in mesh at ${fmtVal(g.key, g.c + g.gain * al)}.` : `${g.name} held at ${fmtVal(g.key, g.fv)}; the crank no longer moves it.`);
    kick();
  };
  gs.forEach((g) => on(g.row.querySelector("[data-gt-hold]"), "click", () => { touch(); setEngaged(g, !g.eng); }));

  /* ---------- dragging (rotational, about each gear's own axle) ---------- */
  const svg = host.querySelector(".gt-svg");
  const toSvg = (e) => { const m = svg.getScreenCTM(); if (!m) return null; return new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); };
  const touch = () => { if (!touched) { touched = true; host.classList.add("is-touched"); } };
  const centre = (g) => (g ? { x: g.cx + Math.cos(g.phi) * g.slide * 12, y: g.cy + Math.sin(g.phi) * g.slide * 12 } : A);

  const startDrag = (g, el) => (e) => {
    if (e.button > 0) return;
    e.preventDefault(); touch();
    el.focus({ preventScroll: true });
    try { el.setPointerCapture(e.pointerId); } catch {}
    const p = toSvg(e); if (!p) return;
    const c = centre(g);
    aim = null; if (g) g.aim = null;
    drag = { g, el, id: e.pointerId, a: Math.atan2(p.y - c.y, p.x - c.x), t: performance.now(), v: 0 };
    om = 0; if (g) g.fw = 0;
    host.classList.add("is-drag");
    kick();
  };
  const moveDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = toSvg(e); if (!p) return;
    const g = drag.g, c = centre(g);
    const a = Math.atan2(p.y - c.y, p.x - c.x);
    const da = wrap(a - drag.a); drag.a = a;
    const now = performance.now(), dt = Math.max(1, now - drag.t) / 1000; drag.t = now;
    if (!g || g.eng) {
      const dAl = g ? -da * g.T / TA : da;       // backdriving a settings gear turns the crank the other way
      const [lo, hi] = lim();
      const prev = al, want = al + dAl;
      al = clamp(want, lo, hi);
      if (want !== al && Math.abs(dAl) > 0.01 && jamT < 0.1) jam(Math.sign(dAl), dAl / dt);
      drag.v = drag.v * 0.6 + ((al - prev) / dt) * 0.4;
    } else {
      const dv = -da / RANGE;
      const before = g.fv;
      g.fv = clamp(g.fv + dv, 0, 1);
      drag.v = drag.v * 0.6 + ((g.fv - before) / dt) * 0.4;
    }
    if (RM) render(); else kick();
  };
  const endDrag = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const fresh = performance.now() - drag.t < 90;
    const g = drag.g;
    if (!g || g.eng) om = fresh ? clamp(drag.v, -40, 40) : 0; else g.fw = fresh ? clamp(drag.v, -6, 6) : 0;
    try { drag.el.releasePointerCapture(drag.id); } catch {}
    drag = null; host.classList.remove("is-drag");
    kick();
  };
  const hitsAll = [[null, driveHit], ...gs.map((g) => [g, g.hit])];
  for (const [g, el] of hitsAll) {
    on(el, "pointerdown", startDrag(g, el));
    on(el, "pointermove", moveDrag);
    on(el, "pointerup", endDrag); on(el, "pointercancel", endDrag); on(el, "lostpointercapture", endDrag);
    on(el, "keydown", (e) => {
      const k = e.key; let dir = 0, big = false, edge = 0;
      if (k === "ArrowRight" || k === "ArrowUp") dir = 1; else if (k === "ArrowLeft" || k === "ArrowDown") dir = -1;
      else if (k === "PageUp") { dir = 1; big = true; } else if (k === "PageDown") { dir = -1; big = true; }
      else if (k === "Home") edge = -1; else if (k === "End") edge = 1;
      else if ((k === " " || k === "Enter") && g) { setEngaged(g, !g.eng); e.preventDefault(); return; }
      else return;
      e.preventDefault(); touch();
      if (!g || g.eng) {
        const [lo, hi] = lim();
        const from = aim ?? al;
        const unit = g ? 0.02 / g.gain : (2 * Math.PI) / TA;   // settings gears: 2 % of their own scale; crank: one tooth
        aim = edge ? (edge > 0 ? hi : lo) : clamp(from + dir * unit * (big ? 5 : 1), lo, hi);
        if (!isFinite(aim)) aim = from + edge * Math.PI * 2;
      } else {
        const from = g.aim ?? g.fv;
        g.aim = edge ? (edge > 0 ? 1 : 0) : clamp(from + dir * (big ? 0.1 : 0.02), 0, 1);
      }
      kick();
    });
  }
  on(cta, "click", () => {
    const s = gs.map((g) => fmtVal(g.key, g.val)).join(" · ");
    cta.textContent = "Queued ✓"; host.classList.add("is-sent");
    say(`Export queued: ${s}, about ${sizeEl.textContent}.`);
    host.dispatchEvent(new CustomEvent("gt:export", { bubbles: true, detail: Object.fromEntries(gs.map((g) => [g.name, fmtVal(g.key, g.val)])) }));
  });
  on(host, "pointerdown", () => { if (host.classList.contains("is-sent")) { host.classList.remove("is-sent"); cta.textContent = "Export"; } }, true);

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !restful()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !restful()) kick(); });

  // a small invitation: the crank turns two teeth forward and back on first sight (not under reduced motion)
  let introT = 0, introT2 = 0;
  if (!RM) introT = setTimeout(() => { if (touched) return; aim = (4 * Math.PI) / TA; kick(); introT2 = setTimeout(() => { if (!touched) { aim = 0; kick(); } }, 650); }, 900);

  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT); clearTimeout(introT); clearTimeout(introT2);
    layer.replaceChildren(); hits.replaceChildren();
    host.classList.remove("is-drag", "is-touched", "is-sent");
    drag = null;
  };
}
