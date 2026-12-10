import { clamp, reduced } from "../../js/core.js";

// Luggage Carousel — a ready-for-pickup list as a baggage belt seen from above.
// Belt: stadium path (two straights, two 110-u arcs). Motor: V' = (Vt − V)/τ (spin-up/coast-down).
// Chute: an item slides down under g·sin(incline) − drag; at the lip it waits until the belt slot below is clear,
// then topples: θ'' = (g/L)·sin θ (from a small push) until it lies flat (θ = π/2), bouncing (e 0.3).
// On the belt: s' = V (+ jostle push), lateral offset d: on an arc the needed centripetal accel V²/R beats the
// friction limit μg once moving, so d creeps outward (d'' = V²/R − μg·sgn(d') − c·d') until the rail at d = 20.
// Neighbouring items keep a minimum arc gap (soft contact push).

const NS = "http://www.w3.org/2000/svg";
const X0 = 150, X1 = 450, CY = 200, R = 110, STR = X1 - X0, ARC = Math.PI * R, LTOT = 2 * STR + 2 * ARC;
const BELT = 62, MU = 0.35, G = 9.81 * 12, GAP = 58, DROP_S = 150, RAIL = 20, PARK = 14000, STEP = 1 / 120;
const NAMES = [["tide-07.raw", 24.6], ["studio-wide.tif", 18.2], ["reel-cut-v3.mp4", 41.0], ["moodboard.pdf", 6.4], ["logo-final-final.svg", 0.2], ["invoice-1204.pdf", 0.3], ["scan-0091.jpg", 3.1], ["deck-q1.key", 12.8]];
const TONES = ["#f2efe6", "#2a2925", "#8a6a48", "#b3b0a4", "#3a4a5a", "#6f5a4a"];
const mb = (n) => (n < 1 ? Math.round(n * 1000) + " KB" : n.toFixed(1) + " MB");

// point, tangent angle and curvature at arc length s
const at = (s) => {
  s = ((s % LTOT) + LTOT) % LTOT;
  if (s < STR) return [X0 + s, CY - R, 0, 0];
  s -= STR;
  if (s < ARC) { const a = -Math.PI / 2 + s / R; return [X1 + R * Math.cos(a), CY + R * Math.sin(a), a + Math.PI / 2, 1 / R]; }
  s -= ARC;
  if (s < STR) return [X1 - s, CY + R, Math.PI, 0];
  s -= STR;
  const a = Math.PI / 2 + s / R; return [X0 + R * Math.cos(a), CY + R * Math.sin(a), a + Math.PI / 2, 1 / R];
};

export default function mount(root) {
  const host = root.querySelector(".ma-luggage-carousel");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const art = q("[data-lc-art]"), listEl = q("[data-lc-list]"), beltB = q("[data-lc-belt]");
  const readout = q("[data-lc-readout]"), meta = q("[data-lc-meta]"), live = q("[data-lc-live]");
  const RM = reduced();
  const EVERY = Math.max(0, parseInt(host.dataset.every, 10) || 0);
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const mk = (tag, attrs, parent = art) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };

  /* ---------- hall ---------- */
  const stadium = `M${X0} ${CY - R} H${X1} A${R} ${R} 0 0 1 ${X1} ${CY + R} H${X0} A${R} ${R} 0 0 1 ${X0} ${CY - R} Z`;
  mk("path", { d: stadium, class: "lc-rail-out" });
  mk("path", { d: stadium, class: "lc-belt" });
  const slats = mk("path", { d: stadium, class: "lc-slats" });
  mk("rect", { x: X0 - 6, y: CY - R + 34, width: STR + 12, height: 2 * R - 68, rx: 70, class: "lc-island" });
  mk("text", { x: 300, y: CY - 6, "text-anchor": "middle", class: "lc-island-big" }).textContent = "3";
  mk("text", { x: 300, y: CY + 20, "text-anchor": "middle", class: "lc-island-lbl" }).textContent = "EXPORTS · AT-707";
  const lamp = mk("circle", { cx: 300, cy: CY + 40, r: 5, class: "lc-lamp" });
  // chute coming in from the top onto the belt at DROP_S
  mk("path", { d: `M${X0 + DROP_S - 30} 0 H${X0 + DROP_S + 30} V${CY - R - 26} H${X0 + DROP_S - 30} Z`, class: "lc-chute" });
  mk("path", { d: `M${X0 + DROP_S - 30} ${CY - R - 26} H${X0 + DROP_S + 30}`, class: "lc-lip" });
  for (let y = 6; y < CY - R - 30; y += 9) mk("path", { d: `M${X0 + DROP_S - 26} ${y} H${X0 + DROP_S + 26}`, class: "lc-roller" });
  const itemsG = mk("g", {});

  /* ---------- state ---------- */
  const items = []; let seq = 0, claimed = 0, V = 0, Vt = 0, beltS = 0, running = true, lastAct = performance.now(), pool = 0;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, arriveT = 0;
  const say = (m) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = m; }, 30); };

  const ui = () => {
    const onBelt = items.filter((it) => it.st === "belt").length;
    if (meta) meta.textContent = `${onBelt} on belt · ${claimed} claimed`;
    if (readout) readout.textContent = `belt 3 · ${V > 2 ? (Vt ? "running" : "coasting") : "stopped"}`;
    beltB.setAttribute("aria-pressed", String(running)); beltB.textContent = running ? "Stop belt" : "Start belt";
    lamp.classList.toggle("is-on", V > 2);
  };
  const listUI = () => {
    const vis = items.filter((it) => it.st !== "gone");
    if (!vis.length) { listEl.innerHTML = '<li class="is-empty">nothing on the belt yet</li>'; return; }
    listEl.replaceChildren(...vis.map((it) => {
      const li = document.createElement("li");
      li.className = it.st === "belt" ? "" : "is-coming";
      const sw = document.createElement("i"); sw.style.background = it.tone;
      const n = document.createElement("span"); n.className = "lc-n"; n.textContent = it.name;
      const s = document.createElement("span"); s.className = "lc-s"; s.textContent = it.st === "belt" ? mb(it.size) : "on the chute";
      const b = document.createElement("button"); b.type = "button"; b.className = "lc-claim"; b.textContent = "Claim"; b.disabled = it.st !== "belt";
      b.setAttribute("aria-label", `Claim ${it.name}`);
      b.addEventListener("click", () => claim(it));
      li.append(sw, n, s, b); return li;
    }));
  };

  const add = (spec) => {
    const [nm, sz] = spec ? [spec.name, spec.size ?? 1] : NAMES[pool++ % NAMES.length];
    const id = ++seq, tone = TONES[id % TONES.length];
    const g = mk("g", { class: "lc-item" }, itemsG);
    const shadow = mk("rect", { class: "lc-shadow", x: -23, y: -15, width: 46, height: 30, rx: 7 }, g);
    const body = mk("rect", { class: "lc-bag", x: -22, y: -15, width: 44, height: 30, rx: 7, fill: tone }, g);
    const handle = mk("path", { class: "lc-handle", d: "M-8 -15 V-20 H8 V-15" }, g);
    const tag = mk("rect", { class: "lc-tag", x: 6, y: -6, width: 14, height: 12, rx: 2 }, g);
    const hit = mk("rect", { class: "lc-hit", x: -28, y: -24, width: 56, height: 46 }, g);
    const it = { id, name: nm, size: sz, tone, g, shadow, body, handle, tag, st: RM ? "belt" : "chute", y: 0, vy: 0, th: 0.12, w: 0, s: DROP_S, d: 0, dv: 0, yaw: (Math.random() - 0.5) * 0.5, lift: 0 };
    hit.addEventListener("click", () => claim(it));
    if (RM) { it.s = freeSlot(); it.th = Math.PI / 2; }
    items.push(it);
    say(RM ? `${nm} is on the belt.` : `${nm} is coming down the chute.`);
    if (!running) running = true;
    Vt = BELT; lastAct = performance.now();
    listUI(); ui(); kick();
    return id;
  };
  const freeSlot = () => { let s = DROP_S; for (let k = 0; k < 40; k++) { if (items.every((o) => o.st !== "belt" || Math.abs(((o.s - s + LTOT / 2) % LTOT + LTOT) % LTOT - LTOT / 2) > GAP)) return s; s -= GAP / 2; } return s; };
  const claim = (it) => {
    if (it.st !== "belt") return;
    it.st = "lift"; claimed++; lastAct = performance.now();
    say(`Claimed ${it.name}.`);
    host.dispatchEvent(new CustomEvent("lc:claim", { bubbles: true, detail: { name: it.name, size: it.size } }));
    if (RM) { it.st = "gone"; it.g.remove(); }
    listUI(); ui(); kick();
  };
  const slotClear = () => items.every((o) => o.st !== "belt" || (() => { const ds = ((o.s - DROP_S) % LTOT + LTOT) % LTOT; return ds > GAP * 0.9 && ds < LTOT - GAP * 0.9; })());

  /* ---------- physics ---------- */
  const step = (h) => {
    if (running && performance.now() - lastAct > PARK && items.every((o) => o.st === "belt" || o.st === "gone")) { running = false; Vt = 0; }
    V += (Vt - V) * (1 - Math.exp(-h / 0.8)); if (Math.abs(V - Vt) < 0.05) V = Vt;
    if (RM) V = Vt ? 22 : 0;
    beltS += V * h;
    const chuteLen = CY - R - 26 - 18;
    for (const it of items) {
      if (it.st === "chute") {
        it.vy += (G * 0.45 - 1.2 * it.vy) * h; it.y += it.vy * h;
        if (it.y >= chuteLen) { it.y = chuteLen; it.vy = 0; if (slotClear()) { it.st = "tip"; it.w = 1.2; } }
      } else if (it.st === "tip") {
        it.w += (14 * Math.sin(it.th) - 0.6 * it.w) * h; it.th += it.w * h;
        it.y += (CY - R - it.y) * Math.min(1, h * 9);
        if (it.th >= Math.PI / 2) { it.th = Math.PI / 2; if (it.w > 1.5) it.w = -it.w * 0.3; else { it.w = 0; it.st = "belt"; it.s = DROP_S + beltS * 0; it.base = 0; say(`${it.name} is on the belt.`); listUI(); } }
      } else if (it.st === "belt") {
        it.s += V * h;
        const k = at(it.s)[3];
        const need = V * V * k, lim = MU * G * 0.12;
        // sliding outward only while the needed centripetal accel beats static friction; kinetic friction + rail stop it
        const ad = need > lim ? need - lim * 0.8 - 3 * it.dv : -Math.min(Math.abs(it.dv) / h, lim * 3) * Math.sign(it.dv);
        it.dv += ad * h; it.d += it.dv * h;
        if (it.d > RAIL) { it.d = RAIL; it.dv = it.dv > 0 ? -it.dv * 0.3 : it.dv; }
        if (it.d < -RAIL) { it.d = -RAIL; it.dv = 0; }
        if (!k) it.d -= it.d * 0.25 * h;       // straights: slats slowly drag bags back toward the middle
      } else if (it.st === "lift") {
        it.lift += h * 2.4; it.s += V * h;
        if (it.lift >= 1) { it.st = "gone"; it.g.remove(); }
      }
    }
    // soft contact between neighbours on the belt
    const bs = items.filter((o) => o.st === "belt").sort((a, b) => a.s - b.s);
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i], b = bs[(i + 1) % bs.length]; if (a === b) break;
      let gap = ((b.s - a.s) % LTOT + LTOT) % LTOT;
      if (gap < GAP * 0.82) { const push = (GAP * 0.82 - gap) * 0.5 * Math.min(1, h * 20); a.s -= push; b.s += push; a.yaw += 0.02; b.yaw -= 0.02; }
    }
    for (let i = items.length - 1; i >= 0; i--) if (items[i].st === "gone") { items.splice(i, 1); listUI(); }
  };
  const render = () => {
    slats.style.strokeDashoffset = (-beltS).toFixed(1);
    for (const it of items) {
      let x, y, ang, sc = 1, op = 1, tipS = 1;
      if (it.st === "chute" || it.st === "tip") {
        x = X0 + DROP_S; y = it.y; ang = 0;
        tipS = Math.sin(it.th);                                 // footprint grows as the bag falls flat
      } else {
        const [px, py, a] = at(it.s), nx = Math.cos(a - Math.PI / 2), ny = Math.sin(a - Math.PI / 2);
        x = px + nx * it.d; y = py + ny * it.d; ang = a + it.yaw;
        if (it.st === "lift") { sc = 1 + it.lift * 0.5; op = 1 - it.lift; }
      }
      it.g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((ang * 180) / Math.PI).toFixed(1)}) scale(${sc.toFixed(3)} ${(sc * (0.32 + 0.68 * tipS)).toFixed(3)})`);
      it.g.style.opacity = op.toFixed(2);
      it.shadow.setAttribute("transform", `translate(${(4 + 10 * (1 - tipS) + it.lift * 14).toFixed(1)} ${(5 + 8 * (1 - tipS) + it.lift * 14).toFixed(1)})`);
    }
    ui();
  };
  const settled = () => V === 0 && Vt === 0 && items.every((o) => o.st === "belt" && Math.abs(o.dv) < 0.01);

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 3) { ui(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  function kick() {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  }

  /* ---------- arrivals ---------- */
  let arrivals = 0;
  const scheduleArrival = () => {
    clearTimeout(arriveT); timers.delete(arriveT);
    if (!EVERY || !visible || document.hidden || arrivals >= 5) return;
    arriveT = later(() => { if (items.length < 6) { arrivals++; add(); } scheduleArrival(); }, arrivals ? EVERY : 600);
  };

  on(beltB, "click", () => { running = !running; Vt = running ? BELT : 0; lastAct = performance.now(); if (running && arrivals >= 5) { arrivals = 2; scheduleArrival(); } ui(); kick(); });

  host.__lc = { add, claim: (name) => { const it = items.find((o) => o.name === name); if (it) claim(it); }, get state() { return { V: +V.toFixed(1), items: items.map((o) => `${o.st}@${Math.round(o.s)}/${o.d.toFixed(1)}`) }; } };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { kick(); scheduleArrival(); } });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) { kick(); scheduleArrival(); } });
  listUI(); render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    art.replaceChildren(); listEl.replaceChildren(); items.length = 0;
    delete host.__lc;
  };
}
