import { clamp, reduced } from "../../js/core.js";

// H-pattern Plan Shifter — a pricing tier picker as a manual gearbox.
// Normalised gate coords: columns x ∈ {−1, 0, 1}, gear ends y = ±1, neutral channel y = 0.
// The knob is a unit mass: F = GRIP·(hand − p) − c_h·v (compliant grip) + synchro(y) + centring(x) − c·v.
// Synchro along a column is −dU/dy of U(a) = H·exp(−((a−.5)/σ₁)²) − W·exp(−((a−1)/σ₂)²), a = |y|: a hill at half
// travel you push over, then a well that sucks the lever into gear onto a stiff end stop. In the neutral channel a
// spring centres it on the 3–4 plane. After each step the knob is projected onto the H (nearest slot) and the velocity
// across that slot is removed — it can only move where a real lever can. Reverse has a stiffer hill.

const NS = "http://www.w3.org/2000/svg";
const C = 180, S = 104;
const GEARS = { 1: [-1, -1], 2: [-1, 1], 3: [0, -1], 4: [0, 1], 5: [1, -1], R: [1, 1] };
const ORDER = ["N", "1", "2", "3", "4", "5", "R"];
const PLANS = { 1: ["Free", "₹0"], 2: ["Solo", "₹299"], 3: ["Team", "₹749"], 4: ["Studio", "₹1,899"], 5: ["Scale", "₹4,999"], R: ["Pause plan", "keeps data"] };
const ORD = { 1: "1st", 2: "2nd", 3: "3rd", 4: "4th", 5: "5th", R: "reverse" };
const SYNC = 5.5, SYNC_R = 9, WELL = 7, GRIP = 90, KC = 16, DAMP = 3.2, STEP = 1 / 240;
const g = (a, m, s) => Math.exp(-(((a - m) / s) ** 2));

export default function mount(root) {
  const host = root.querySelector(".ma-gear-shifter-h");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const svg = q("[data-gs-svg]"), plate = q("[data-gs-plate]"), knob = q("[data-gs-knob]"), shaft = q("[data-gs-shaft]"), shadow = q("[data-gs-shadow]");
  const capnum = q("[data-gs-capnum]"), hl = q("[data-gs-hl]");
  const plans = [...host.querySelectorAll(".gs-plan")], cta = q("[data-gs-cta]");
  const readout = q("[data-gs-readout]"), meta = q("[data-gs-meta]"), live = q("[data-gs-live]");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const mk = (tag, attrs, parent = plate) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
  const uid = "gs" + Math.random().toString(36).slice(2, 8);

  /* ---------- plate ---------- */
  const defs = mk("defs", {});
  const rg = mk("radialGradient", { id: uid + "-ball", cx: "35%", cy: "30%", r: "75%" }, defs);
  mk("stop", { offset: "0", "stop-color": "#fff", "stop-opacity": ".55" }, rg); mk("stop", { offset: ".45", "stop-color": "#fff", "stop-opacity": ".06" }, rg); mk("stop", { offset: "1", "stop-color": "#000", "stop-opacity": ".35" }, rg);
  hl.setAttribute("fill", `url(#${uid}-ball)`);
  mk("rect", { x: 14, y: 14, width: 332, height: 332, rx: 28, class: "gs-plate" });
  for (let i = 0; i < 7; i++) mk("circle", { cx: C, cy: C, r: 40 + i * 18, class: "gs-mach" });
  const slot = `M${C - S} ${C - S} V${C + S} M${C} ${C - S} V${C + S} M${C + S} ${C - S} V${C + S} M${C - S} ${C} H${C + S}`;
  mk("path", { d: slot, class: "gs-slot-edge" }); mk("path", { d: slot, class: "gs-slot" }); mk("path", { d: slot, class: "gs-slot-line" });
  const labels = {};
  for (const k in GEARS) { const [x, y] = GEARS[k]; labels[k] = mk("text", { x: C + x * S, y: C + y * (S + 44) + 6, "text-anchor": "middle", class: "gs-num" + (k === "R" ? " is-r" : "") }); labels[k].textContent = k; }
  mk("text", { x: C + S + 40, y: C + 5, "text-anchor": "middle", class: "gs-n-lbl" }).textContent = "N";

  /* ---------- state ---------- */
  const start = GEARS[host.dataset.gear] ? host.dataset.gear : (host.dataset.gear === "N" ? "N" : "3");
  let p = start === "N" ? [0, 0] : [...GEARS[start]];
  if (p[1]) p[1] *= 1.04;
  let v = [0, 0], hand = null, auto = null, gear = start, chosen = start === "N" ? "3" : start;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, knock = 0;

  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const texts = () => {
    const inG = gear !== "N";
    plans.forEach((b) => { const sel = inG && b.dataset.g === gear; b.setAttribute("aria-checked", String(sel)); b.tabIndex = (inG ? b.dataset.g === gear : b.dataset.g === chosen) ? 0 : -1; });
    for (const k in labels) labels[k].classList.toggle("is-on", k === gear);
    capnum.textContent = gear;
    knob.setAttribute("aria-valuenow", String(ORDER.indexOf(gear)));
    knob.setAttribute("aria-valuetext", inG ? `${ORD[gear]}, ${PLANS[gear][0]}` : "Neutral");
    cta.disabled = !inG; cta.textContent = inG ? (gear === "R" ? "Pause my plan" : `Continue with ${PLANS[gear][0]}`) : "Pick a gear";
    if (readout) readout.textContent = inG ? `in ${ORD[gear]} · ${PLANS[gear][0].toLowerCase()}` : "neutral";
    host.classList.toggle("is-neutral", !inG);
  };
  const detect = () => {
    let gnew = "N";
    if (Math.abs(p[1]) > 0.85) for (const k in GEARS) { const [x, y] = GEARS[k]; if (Math.abs(p[0] - x) < 0.1 && Math.sign(p[1]) === y) gnew = k; }
    if (gnew !== gear) {
      gear = gnew; if (gear !== "N") chosen = gear; texts();
      if (gear !== "N") { say(`In ${ORD[gear]} · ${PLANS[gear][0]}${gear === "R" ? "" : ", " + PLANS[gear][1] + " a month"}.`); host.dispatchEvent(new CustomEvent("gs:gear", { bubbles: true, detail: { gear, plan: PLANS[gear][0] } })); }
    }
  };

  /* ---------- physics ---------- */
  const project = (tgt) => {
    let [x, y] = p;
    // at a junction, moving mostly up/down drops the lever into that column's slot
    const cx0 = Math.round(x);
    if (Math.abs(x - cx0) < 0.09 && Math.abs(y) < 0.12 && Math.abs(v[1]) > Math.abs(v[0]) && (!tgt || Math.round(tgt[0]) === cx0)) x = cx0;
    // nearest point on the H
    let best = null, bd = 1e9;
    const consider = (px, py, kind) => { const d = (px - x) ** 2 + (py - y) ** 2; if (d < bd) { bd = d; best = [px, py, kind]; } };
    for (const cx of [-1, 0, 1]) consider(cx, clamp(y, -1.06, 1.06), "v");
    consider(clamp(x, -1, 1), 0, "h");
    p = [best[0], best[1]];
    if (best[2] === "v") { v[0] = 0; if (Math.abs(p[1]) >= 1.06 && Math.sign(v[1]) === Math.sign(p[1])) { if (Math.abs(v[1]) > 1.2) knock = 1; v[1] = -v[1] * 0.25; } }
    else { v[1] = 0; if (Math.abs(p[0]) >= 1 && Math.sign(v[0]) === Math.sign(p[0])) v[0] = -v[0] * 0.2; }
  };
  const step = (h) => {
    let fx = 0, fy = 0;
    const tgt = hand ? hand : auto ? auto.t : null;
    if (tgt) { const K = hand ? GRIP : GRIP * 1.9, kd = 2 * 0.62 * Math.sqrt(K); fx += K * (tgt[0] - p[0]) - kd * v[0]; fy += K * (tgt[1] - p[1]) - kd * v[1]; }
    const col = Math.round(p[0]);
    if (Math.abs(p[0] - col) < 0.05) {
      const a = Math.abs(p[1]), s = Math.sign(p[1]) || 1;
      const H = col === 1 && p[1] > 0 ? SYNC_R : SYNC, s1 = 0.13, s2 = 0.17;
      const dU = H * g(a, 0.5, s1) * (-2 * (a - 0.5) / (s1 * s1)) - WELL * g(a, 1, s2) * (-2 * (a - 1) / (s2 * s2));
      fy += -dU * s;
      if (a < 0.38) fy += -12 * p[1];                       // neutral detent spring
    }
    if (Math.abs(p[1]) < 0.12) fx += -KC * (tgt ? 0.3 : 1) * p[0];
    fx -= DAMP * v[0]; fy -= DAMP * v[1];
    v[0] += fx * h; v[1] += fy * h;
    p[0] += v[0] * h; p[1] += v[1] * h;
    project(tgt);
    if (auto) {
      const w = auto.pts[auto.i], d = Math.hypot(w[0] - auto.t[0], w[1] - auto.t[1]), sp = 6.5 * h;
      const reached = Math.hypot(w[0] - p[0], w[1] - p[1]) < 0.16;
      if (d <= sp) { auto.t = [...w]; if (auto.i < auto.pts.length - 1) { if (reached) auto.i++; } else if (reached) auto.done = true; if (auto.done && !auto.hold && gear === auto.goal && Math.hypot(v[0], v[1]) < 0.05) auto = null; }
      else { auto.t[0] += ((w[0] - auto.t[0]) / d) * sp; auto.t[1] += ((w[1] - auto.t[1]) / d) * sp; }
    }
  };

  const render = () => {
    const kx = C + p[0] * S, ky = C + p[1] * S;
    knob.setAttribute("transform", `translate(${kx.toFixed(2)} ${ky.toFixed(2)})`);
    // shaft from the pivot (under the plate centre) up to the knob, drawn in knob space
    const dx = C - kx, dy = C - ky, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    shaft.setAttribute("d", L < 4 ? "" : `M${(nx * 9).toFixed(1)} ${(ny * 9).toFixed(1)} L${(dx + nx * 6).toFixed(1)} ${(dy + ny * 6).toFixed(1)} L${(dx - nx * 6).toFixed(1)} ${(dy - ny * 6).toFixed(1)} L${(-nx * 9).toFixed(1)} ${(-ny * 9).toFixed(1)} Z`);
    const lean = Math.min(1, L / (S * 1.4));
    shadow.setAttribute("cx", (8 + p[0] * 6).toFixed(1)); shadow.setAttribute("cy", (14 + p[1] * 6).toFixed(1));
    shadow.setAttribute("opacity", (0.45 - lean * 0.12).toFixed(2));
    if (meta) {
      const a = Math.abs(p[1]);
      meta.textContent = gear !== "N" ? "synchro · engaged" : a > 0.18 && a < 0.7 ? "synchro · resisting" : "neutral · centring";
    }
    if (knock) { knock = 0; knob.classList.remove("is-knock"); void knob.getBBox?.(); knob.classList.add("is-knock"); }
  };
  const settled = () => !hand && (!auto || (auto.hold && auto.i === auto.pts.length - 1 && Math.hypot(auto.t[0] - p[0], auto.t[1] - p[1]) < 0.01)) && Math.hypot(v[0], v[1]) < 0.004 && (Math.abs(Math.abs(p[1]) - 1.06) < 0.05 || (Math.abs(p[1]) < 0.01 && Math.abs(p[0] - Math.round(p[0])) < 0.01) || Math.abs(p[1]) > 0.95);

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    detect(); render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 6) { v = [0, 0]; return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  function kick() {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  }

  /* ---------- shifting along the gate ---------- */
  const shift = (k) => {
    k = String(k).toUpperCase();
    if (k !== "N" && !GEARS[k]) return;
    const col0 = Math.round(p[0]);
    const pts = [[col0, 0]];
    if (k === "N") pts.push([0, 0]);
    else { const [x, y] = GEARS[k]; pts.push([x, 0], [x, y * 1.06]); }
    if (RM) { p = [...pts[pts.length - 1]]; v = [0, 0]; detect(); render(); return; }
    auto = { pts, i: 0, t: [...p], goal: k };
    kick();
  };
  const neighbour = (key) => {
    const col = Math.round(p[0]), inG = Math.abs(p[1]) > 0.5, side = Math.sign(p[1]);
    if (key === "ArrowLeft" || key === "ArrowRight") {
      const d = key === "ArrowLeft" ? -1 : 1, nc = clamp(col + d, -1, 1);
      if (inG) return "N";
      if (RM) { p = [nc, 0]; render(); return null; }
      auto = { pts: [[col, 0], [nc, 0]], i: 0, t: [...p], goal: "N", hold: true }; kick(); return null;
    }
    const want = key === "ArrowUp" ? -1 : 1;
    if (inG && side !== want) return "N";
    if (inG) return null;
    for (const k in GEARS) if (GEARS[k][0] === col && GEARS[k][1] === want) return k;
    return null;
  };

  /* ---------- input ---------- */
  const toGate = (e) => { const r = svg.getBoundingClientRect(), s = 360 / r.width; return [clamp(((e.clientX - r.left) * s - C) / S, -1.5, 1.5), clamp(((e.clientY - r.top) * s - C) / S, -1.5, 1.5)]; };
  let dragId = null;
  on(svg, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); knob.focus({ preventScroll: true }); host.classList.remove("is-kbd");
    dragId = e.pointerId; auto = null; hand = toGate(e);
    try { svg.setPointerCapture(e.pointerId); } catch {}
    host.classList.add("is-drag"); kick();
  });
  on(svg, "pointermove", (e) => { if (e.pointerId !== dragId) return; hand = toGate(e); if (RM) { p = [...hand]; project(); detect(); render(); } kick(); });
  const up = (e) => { if (e.pointerId !== dragId) return; dragId = null; hand = null; host.classList.remove("is-drag"); try { svg.releasePointerCapture(e.pointerId); } catch {} if (RM) { const gnear = Math.abs(p[1]) > 0.5 ? null : "N"; if (gnear) shift("N"); else { p[1] = Math.sign(p[1]) * 1.06; detect(); render(); } } kick(); };
  on(svg, "pointerup", up); on(svg, "pointercancel", up); on(svg, "lostpointercapture", up);
  on(knob, "keydown", (e) => {
    let k = null;
    if (/^[1-5]$/.test(e.key)) k = e.key; else if (e.key === "r" || e.key === "R") k = "R"; else if (e.key === "n" || e.key === "N" || e.key === "0") k = "N";
    else if (e.key.startsWith("Arrow")) k = neighbour(e.key) ?? "";
    else if (e.key === "Escape" && auto && auto.hold) { auto = null; e.preventDefault(); kick(); return; }
    else return;
    e.preventDefault(); host.classList.add("is-kbd");
    if (k) shift(k);
  });
  plans.forEach((b) => on(b, "click", () => shift(b.dataset.g)));
  on(q("[data-gs-plans]"), "keydown", (e) => {
    const m = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!m) return;
    e.preventDefault();
    const keys = plans.map((b) => b.dataset.g), i = keys.indexOf(gear !== "N" ? gear : chosen), n = keys[(i + m + keys.length) % keys.length];
    plans[keys.indexOf(n)].focus(); shift(n);
  });
  on(cta, "click", () => { if (gear !== "N") say(`${PLANS[gear][0]} chosen.`); });

  host.__gs = { shift, get gear() { return gear; }, get pos() { return p.map((n) => +n.toFixed(3)); } };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });
  texts(); render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    plate.replaceChildren(); shaft.setAttribute("d", ""); hl.removeAttribute("fill");
    host.classList.remove("is-drag", "is-kbd", "is-neutral");
    delete host.__gs;
  };
}
