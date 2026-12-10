import { clamp, reduced } from "../../js/core.js";

// Railway Switch Router — tabs as a train yard.
// Route j is one SVG path from the main line through turnout A (up/down branch) and B or C (upper/lower siding).
// The locomotive is driven on a stopping-distance profile: v_des = sign(d)·min(VMAX, √(2·BRAKE·|d|)), v chases
// v_des at most TRACTION·dt per step. The two coaches are point masses on the same arc-length axis, tied to the
// vehicle ahead by a coupler: a spring with a ±SLACK dead band plus damping, and a hard buffer when compressed
// past the play — so the train stretches on the pull-away and bunches with a clunk on the stop.
// Changing branch: back out until the head clears the diverging turnout, throw the blades (under-damped points
// machine, locks when settled), light the route, then run in. The panel swaps on arrival.

const NS = "http://www.w3.org/2000/svg";
const YT = [48, 116, 184, 252], YB = [82, 82, 218, 218], MAIN = 150;
const TA = 190, TBC = 446, XEND = 862;
const NAMES = ["route", "stops", "fares", "luggage"];
const TRACTION = 1050, BRAKE = 880, VMAX = 1150;
const K = 260, ZETA = 0.26, SLACK = 3, CLEAR = 24;
const LEN = [78, 64, 64], GAP = 7;
const STEP = 1 / 120;
const routeD = (j) => `M -60 ${MAIN} H ${TA} C ${TA + 68} ${MAIN} ${TA + 64} ${YB[j]} ${TA + 132} ${YB[j]} H ${TBC} C ${TBC + 60} ${YB[j]} ${TBC + 56} ${YT[j]} ${TBC + 122} ${YT[j]} H ${XEND}`;
const IMG = (n) => new URL(`../../assets/img/${n}-sm.webp`, import.meta.url).href;

export default function mount(root) {
  const host = root.querySelector(".ma-railway-switch-router");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const geo = q("[data-rr-geo]"), trackG = q("[data-rr-track]"), routesG = q("[data-rr-routes]"), trainG = q("[data-rr-train]"), pointsG = q("[data-rr-points]"), hitsG = q("[data-rr-hits]");
  const tabs = [...host.querySelectorAll(".rr-tab")], panes = [...host.querySelectorAll(".rr-pane")], panel = q("[data-rr-panel]");
  const numEl = q("[data-rr-num]"), nameEl = q("[data-rr-name]"), statusEl = q("[data-rr-status]"), readout = q("[data-rr-readout]"), live = q("[data-rr-live]");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const mk = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
  const uid = "rr" + Math.random().toString(36).slice(2, 8);

  host.querySelectorAll("[data-img]").forEach((el) => { el.style.backgroundImage = `url("${IMG(el.dataset.img)}")`; });
  tabs.forEach((t, i) => { t.id = `${uid}-tab${i}`; t.setAttribute("aria-controls", `${uid}-panel`); });
  panel.id = `${uid}-panel`;

  /* ---------- geometry (hidden measuring paths) ---------- */
  const paths = YT.map((_, j) => mk("path", { d: routeD(j) }, geo));
  const L = paths.map((p) => p.getTotalLength());
  const sA = mk("path", { d: `M -60 ${MAIN} H ${TA}` }, geo).getTotalLength();
  const sB = mk("path", { d: `M -60 ${MAIN} H ${TA} C ${TA + 68} ${MAIN} ${TA + 64} ${YB[0]} ${TA + 132} ${YB[0]} H ${TBC}` }, geo).getTotalLength();
  const sDiv = (i, j) => ((i < 2) !== (j < 2) ? sA : sB);
  const park = (j) => L[j] - 34;

  /* ---------- track drawing ---------- */
  const sleepers = mk("g", { class: "rr-sleepers" }, trackG), rails = mk("g", { class: "rr-rails" }, trackG), gaps = mk("g", { class: "rr-gaps" }, trackG);
  YT.forEach((_, j) => { mk("path", { d: routeD(j) }, sleepers); mk("path", { d: routeD(j) }, rails); mk("path", { d: routeD(j) }, gaps); });
  const lit = YT.map((_, j) => { const p = mk("path", { d: routeD(j), class: "rr-lit", pathLength: "1" }, routesG); return p; });
  YT.forEach((y, j) => {
    mk("rect", { x: XEND, y: y - 9, width: 6, height: 18, rx: 2, class: "rr-stop" }, trackG);
    mk("text", { x: XEND - 4, y: y - 14, "text-anchor": "end", class: "rr-plat" }, trackG).textContent = `P${j + 1} · ${NAMES[j]}`;
  });
  const lamps = YT.map((y) => mk("circle", { cx: XEND + 22, cy: y, r: 5, class: "rr-lamp" }, trackG));
  mk("text", { x: 14, y: MAIN - 16, class: "rr-plat" }, trackG).textContent = "main · from tumkur";

  /* ---------- points (A on main, B upper, C lower) ---------- */
  const T = [
    { x: TA, y: MAIN, label: "A" },
    { x: TBC, y: YB[0], label: "B" },
    { x: TBC, y: YB[2], label: "C" },
  ].map((t) => {
    const g = mk("g", { class: "rr-turnout", transform: `translate(${t.x} ${t.y})` }, pointsG);
    mk("rect", { x: -12, y: 15, width: 24, height: 14, rx: 4, class: "rr-machine" }, g);
    mk("text", { x: 0, y: 25.5, "text-anchor": "middle", class: "rr-mlabel" }, g).textContent = t.label;
    const blade = mk("path", { d: "M0 -2.6 L58 -1 L58 1 L0 2.6 Z", class: "rr-blade" }, g);
    mk("circle", { r: 3.2, class: "rr-pivot" }, g);
    return { ...t, g, blade, th: 0, w: 0, target: 0, locked: true };
  });
  const BLADE = 9; // degrees either side
  const setsFor = (j) => [j < 2 ? -1 : 1, j < 2 ? (j === 0 ? -1 : 1) : null, j >= 2 ? (j === 2 ? -1 : 1) : null];

  /* ---------- train ---------- */
  const cars = LEN.map((len, k) => {
    const g = mk("g", { class: "rr-car" + (k === 0 ? " is-loco" : "") }, trainG);
    mk("rect", { x: -len / 2, y: -11, width: len, height: 22, rx: k === 0 ? 9 : 6, class: "rr-body" }, g);
    if (k === 0) { mk("rect", { x: len / 2 - 16, y: -7, width: 10, height: 14, rx: 3, class: "rr-cab" }, g); mk("path", { d: `M${-len / 2 + 8} 0 H${len / 2 - 24}`, class: "rr-stripe" }, g); }
    else for (let w = 0; w < 4; w++) mk("rect", { x: -len / 2 + 8 + w * 13.5, y: -5, width: 9, height: 10, rx: 2, class: "rr-win" }, g);
    return { g, len, s: 0, v: 0 };
  });
  const ptAt = (j, s) => {
    if (s <= 0) return { x: -60 + s, y: MAIN };
    const p = paths[j].getPointAtLength(Math.min(s, L[j])); return { x: p.x, y: p.y };
  };

  /* ---------- hit targets on the yard ---------- */
  YT.forEach((y, j) => {
    const h = mk("path", { d: `M ${TBC + 90} ${y} H ${XEND + 30}`, class: "rr-hit" }, hitsG);
    h.dataset.go = j;
  });
  T.forEach((t, k) => { const h = mk("circle", { cx: t.x + 20, cy: t.y, r: 26, class: "rr-hit rr-hit-pt" }, hitsG); h.dataset.pt = k; });

  /* ---------- state ---------- */
  let cur = clamp(parseInt(host.dataset.platform, 10) || 0, 0, 3);   // path the train is on
  let want = cur, shown = cur, phase = "idle", sT = park(cur);
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, clunked = true;

  const place = (j) => {
    let s = park(j);
    cars.forEach((c, k) => { if (k) s -= cars[k - 1].len + GAP; c.s = s; c.v = 0; });
  };
  const setTurnouts = (j, snap) => {
    setsFor(j).forEach((d, k) => { if (d === null) return; const t = T[k]; const tg = d * BLADE; if (t.target !== tg) { t.target = tg; t.locked = false; } if (snap) { t.th = tg; t.w = 0; t.locked = true; } });
  };
  setTurnouts(cur, true); place(cur);

  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const texts = () => {
    tabs.forEach((t, i) => { const sel = i === want; t.setAttribute("aria-selected", String(sel)); t.tabIndex = sel ? 0 : -1; t.classList.toggle("is-pending", sel && shown !== want); });
    numEl.textContent = String(want + 1); nameEl.textContent = NAMES[want];
    const moving = shown !== want || phase !== "idle";
    const st = phase === "reverse" ? "backing out past the points" : phase === "throw" ? "throwing the points" : phase === "run" ? `running in to platform ${want + 1}` : `parked at platform ${shown + 1}`;
    statusEl.textContent = st;
    host.classList.toggle("is-moving", moving);
    if (readout) readout.textContent = phase === "idle" ? `route set · p${shown + 1}` : phase === "throw" ? "points · throwing" : `train · ${phase === "reverse" ? "reversing" : "running"}`;
    lamps.forEach((l, i) => l.classList.toggle("is-on", i === cur && (phase === "run" || phase === "idle")));
  };
  const showPanel = (j) => {
    shown = j;
    panes.forEach((p, i) => { p.hidden = i !== j; });
    panel.setAttribute("aria-labelledby", tabs[j].id);
    if (!RM) { panel.classList.remove("is-in"); void panel.offsetWidth; panel.classList.add("is-in"); }
    host.dispatchEvent(new CustomEvent("rr:arrive", { bubbles: true, detail: { index: j, name: NAMES[j] } }));
  };
  const lightRoute = (j) => { lit.forEach((p, i) => p.classList.toggle("is-on", i === j)); };

  /* ---------- planning ---------- */
  const plan = () => {
    const lv = cars[0].v, head = Math.max(cars[0].s, cars[0].s + Math.sign(lv) * (lv * lv) / (2 * BRAKE));
    if (want === cur) {
      const ok = setsFor(cur).every((d, k) => d === null || T[k].target === d * BLADE);
      if (!ok) { setTurnouts(cur); phase = "throw"; }
      else { phase = "run"; sT = park(cur); lightRoute(cur); }
    } else {
      const div = sDiv(cur, want) - CLEAR;
      if (head > div + 0.5) { phase = "reverse"; sT = div; lightRoute(-1); }
      else { setTurnouts(want); phase = "throw"; lightRoute(-1); }
    }
    texts(); kick();
  };
  const go = (j, from) => {
    j = clamp(j, 0, 3);
    if (j === want && phase !== "idle") return;
    if (j === want && shown === j) { if (from === "key") tabs[j].focus(); return; }
    want = j;
    host.dispatchEvent(new CustomEvent("rr:route", { bubbles: true, detail: { index: j, name: NAMES[j] } }));
    if (RM) {
      cur = j; setTurnouts(j, true); place(j); lightRoute(j); phase = "idle"; showPanel(j); texts(); render();
      say(`Platform ${j + 1}, ${NAMES[j]}.`); return;
    }
    say(`Routing to platform ${j + 1} · ${NAMES[j]}.`);
    plan();
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    // points machines
    for (const t of T) {
      if (t.locked) continue;
      const k = 520, c = 2 * 0.32 * Math.sqrt(k);
      t.w += (k * (t.target - t.th) - c * t.w) * h; t.th += t.w * h;
      if (Math.abs(t.th - t.target) < 0.25 && Math.abs(t.w) < 3) { t.th = t.target; t.w = 0; t.locked = true; t.g.classList.remove("is-lock"); void t.g.getBBox?.(); t.g.classList.add("is-lock"); }
    }
    // locomotive
    const loco = cars[0];
    if (phase === "reverse" || phase === "run") {
      const d = sT - loco.s;
      const vdes = Math.sign(d) * Math.min(VMAX, Math.sqrt(2 * BRAKE * Math.abs(d)));
      const dv = vdes - loco.v, lim = (Math.abs(vdes) < Math.abs(loco.v) ? BRAKE * 1.15 : TRACTION) * h;
      loco.v += clamp(dv, -lim, lim); loco.s += loco.v * h;
      if (Math.abs(d) < 0.4 && Math.abs(loco.v) < 6) { loco.s = sT; loco.v = 0; arrive(); }
    } else if (loco.v) { const b = BRAKE * h; loco.v = Math.abs(loco.v) <= b ? 0 : loco.v - Math.sign(loco.v) * b; loco.s += loco.v * h; }
    // coaches on slack couplers
    for (let k = 1; k < cars.length; k++) {
      const a = cars[k - 1], c = cars[k];
      const rest = a.s - a.len - GAP, x = rest - c.s;            // + = coupler stretched (car too far back)
      const e = x > SLACK ? x - SLACK : x < -SLACK ? x + SLACK : 0;
      let f = K * e - 2 * ZETA * Math.sqrt(K) * (c.v - a.v) * (e !== 0 ? 1 : 0.15) - 0.6 * c.v;
      c.v += f * h; c.s += c.v * h;
      if (a.s - a.len - c.s < 1.5) { // buffers touch
        c.s = a.s - a.len - 1.5; const rel = c.v - a.v; if (rel > 0) { c.v = a.v - rel * 0.35; if (rel > 40) clunk(); }
      }
      // reaction on the coach ahead (the loco is driven, so only coach→coach)
      if (k > 1) { a.v -= f * h * 0.5; }
    }
  };
  let clunkAt = 0;
  const clunk = () => { const t = performance.now(); if (t - clunkAt < 200) return; clunkAt = t; host.classList.remove("is-clunk"); void host.offsetWidth; host.classList.add("is-clunk"); };
  const arrive = () => {
    if (phase === "reverse") { setTurnouts(want); phase = "throw"; texts(); return; }
    if (phase === "run") {
      phase = "idle";
      if (shown !== cur) { showPanel(cur); say(`Platform ${cur + 1}, ${NAMES[cur]}, arrived.`); }
      texts();
    }
  };
  const afterThrow = () => {
    if (phase !== "throw" || !T.every((t) => t.locked)) return;
    cur = want; phase = "run"; sT = park(cur); lightRoute(cur); texts();
  };

  const render = () => {
    for (const t of T) t.blade.setAttribute("transform", `rotate(${t.th.toFixed(2)})`);
    for (const c of cars) {
      const f = ptAt(cur, c.s), b = ptAt(cur, c.s - c.len);
      const ang = (Math.atan2(f.y - b.y, f.x - b.x) * 180) / Math.PI;
      c.g.setAttribute("transform", `translate(${((f.x + b.x) / 2).toFixed(2)} ${((f.y + b.y) / 2).toFixed(2)}) rotate(${ang.toFixed(2)})`);
    }
  };
  const settled = () => phase === "idle" && T.every((t) => t.locked) && cars.every((c) => Math.abs(c.v) < 0.5) &&
    cars.every((c, k) => !k || Math.abs(cars[k - 1].s - cars[k - 1].len - GAP - c.s) <= SLACK + 0.3);

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; if (phase === "throw") afterThrow(); }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 6) { cars.forEach((c) => (c.v = 0)); render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  function kick() {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  }

  /* ---------- input ---------- */
  tabs.forEach((t, i) => on(t, "click", () => go(i)));
  on(q("[data-rr-tabs]"), "keydown", (e) => {
    const map = { ArrowRight: want + 1, ArrowDown: want + 1, ArrowLeft: want - 1, ArrowUp: want - 1, Home: 0, End: 3 };
    if (!(e.key in map)) return;
    e.preventDefault();
    const j = (map[e.key] + 4) % 4;
    tabs[j].focus(); go(j, "key");
  });
  on(hitsG, "click", (e) => {
    const el = e.target.closest(".rr-hit"); if (!el) return;
    if (el.dataset.go != null) { go(+el.dataset.go); return; }
    // throwing a turnout by hand picks the platform that setting leads to
    const k = +el.dataset.pt, up = want < 2;
    if (k === 0) go(up ? 2 + (want % 2) : want % 2);
    else if (k === 1) go(want === 0 ? 1 : 0);
    else go(want === 2 ? 3 : 2);
  });

  host.__rr = { go: (i) => go(i), get index() { return want; }, get state() { return { phase, cur, want, sT, raf: !!raf, visible, s: cars.map((c) => +c.s.toFixed(1)), v: cars.map((c) => +c.v.toFixed(1)), T: T.map((t) => [t.th.toFixed(1), t.target, t.locked]) }; } };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  const yard = q("[data-rr-yard]");
  const ro = new ResizeObserver(() => { yard.setAttribute("viewBox", host.clientWidth < 560 ? "112 24 788 252" : "0 0 900 300"); });
  ro.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });

  lightRoute(cur); showPanel(cur); panel.classList.remove("is-in"); texts(); render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    [geo, trackG, routesG, trainG, pointsG, hitsG].forEach((g) => g.replaceChildren());
    host.querySelectorAll("[data-img]").forEach((el) => { el.style.backgroundImage = ""; });
    host.classList.remove("is-moving", "is-clunk");
    delete host.__rr;
  };
}
