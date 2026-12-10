import { clamp, reduced } from "../../js/core.js";

// Boom Gate Rate Limit — a token bucket you can watch.
// Boom: rigid counterweighted arm, I·θ'' = τ − Gn·cos θ − c·θ', with τ = clamp(Kp·(θt − θ) − Kd·θ', ±TAU) while lifting
// and only a weak brake while closing, so it falls under gravity onto a rubber stop (restitution) and bounces.
// The long boom also whips: tip deflection δ'' = −kδ − cδ' − β·θ'' (a second spring-mass), drawn as a quadratic bend.
// Cars: 1D bodies on a stopping-distance controller (v_des = √(2·B·d), accel-limited) toward the stop line or the car
// ahead minus a gap. A queued car is admitted when a token is available; a car arriving at a full queue gets a 429
// and reverses out. Tokens refill continuously at `rate` up to `capacity`.

const NS = "http://www.w3.org/2000/svg";
const PIV = [620, 166], BL = 270, ROAD = 214, CAR_W = 96, CAR_H = 36, STOP = PIV[0] - 14, GAP = 16, EXIT = 1040, ENTER = -130;
const TAU = 26, CW = 0.82, KP = 70, KD = 11, OPEN = 1.22, STEP = 1 / 240;
const GN = 32 * (1 - CW) + 4;
const ACCEL = 520, BRAKE = 640, VMAX = 520;
const COLORS = ["#f2efe6", "#8d8a80", "#d8d0b6", "#b3b0a4", "#e4e1d6"];

export default function mount(root) {
  const host = root.querySelector(".ma-parking-boom-gate");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const art = q("[data-bg-art]"), sendB = q("[data-bg-send]"), burstB = q("[data-bg-burst]"), upB = q("[data-bg-upgrade]");
  const tokEl = q("[data-bg-tokens]"), passEl = q("[data-bg-passed]"), rejEl = q("[data-bg-rejected]");
  const readout = q("[data-bg-readout]"), meta = q("[data-bg-meta]"), live = q("[data-bg-live]");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const mk = (tag, attrs, parent = art) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };

  const base = { cap: clamp(parseInt(host.dataset.capacity, 10) || 4, 1, 8), rate: parseFloat(host.dataset.rate) || 0.5 };
  const QMAX = clamp(parseInt(host.dataset.queue, 10) || 3, 1, 6);
  let cap = base.cap, rate = base.rate, tokens = cap, lastT = performance.now();

  /* ---------- scene ---------- */
  mk("rect", { x: -10, y: ROAD, width: 920, height: 100, class: "bg-road" });
  mk("path", { d: `M0 ${ROAD + 28} H900`, class: "bg-lane" });
  mk("path", { d: `M${STOP + 4} ${ROAD} v76`, class: "bg-stopline" });
  mk("text", { x: 16, y: ROAD + 76, class: "bg-tag" }).textContent = "requests →";
  mk("text", { x: 884, y: ROAD + 76, "text-anchor": "end", class: "bg-tag" }).textContent = "→ 200 ok";
  const carsG = mk("g", {});
  // booth
  mk("rect", { x: 672, y: 70, width: 120, height: ROAD - 70, rx: 10, class: "bg-booth" });
  mk("rect", { x: 664, y: 62, width: 136, height: 14, rx: 5, class: "bg-roof" });
  mk("rect", { x: 686, y: 88, width: 92, height: 58, rx: 6, class: "bg-screen" });
  mk("text", { x: 694, y: 102, class: "bg-scrlbl" }).textContent = "TOKENS";
  const tokDots = [];
  for (let i = 0; i < 8; i++) {
    const g = mk("g", { transform: `translate(${700 + (i % 4) * 21} ${117 + Math.floor(i / 4) * 18})` });
    const bgc = mk("circle", { r: 7, class: "bg-tok-bg" }, g), arc = mk("circle", { r: 7, class: "bg-tok", pathLength: "1", transform: "rotate(-90)" }, g);
    tokDots.push({ g, bgc, arc });
  }
  const sign = mk("text", { x: 732, y: 178, "text-anchor": "middle", class: "bg-sign" }); sign.textContent = "WAIT";
  // post + boom
  mk("rect", { x: PIV[0] - 13, y: PIV[1] - 6, width: 26, height: ROAD - PIV[1] + 6, rx: 4, class: "bg-post" });
  const boomG = mk("g", {});
  const cw = mk("rect", { x: 10, y: -13, width: 46, height: 26, rx: 5, class: "bg-cw" }, boomG);
  const boom = mk("path", { d: "", class: "bg-boom" });
  const stripes = mk("path", { d: "", class: "bg-stripes", pathLength: "1" });
  const tipLamp = mk("circle", { r: 5, class: "bg-tip" });
  mk("circle", { cx: PIV[0], cy: PIV[1], r: 9, class: "bg-pivot" });
  const rest = mk("path", { d: `M${PIV[0] - BL + 22} ${PIV[1] + 8} v${ROAD - PIV[1] - 8} M${PIV[0] - BL + 12} ${PIV[1] + 8} h20`, class: "bg-rest" });

  /* ---------- state ---------- */
  let th = 0, w = 0, tht = 0, dl = 0, dv = 0, prevW = 0;
  const cars = [];
  let seq = 0, passed = 0, rejected = 0;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, refillT = 0;

  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const refill = () => { const t = performance.now(); tokens = Math.min(cap, tokens + ((t - lastT) / 1000) * rate); lastT = t; };
  const queued = () => cars.filter((c) => c.st === "queue");
  const ui = () => {
    tokEl.textContent = `${Math.floor(tokens + 1e-6)} / ${cap}`; passEl.textContent = String(passed); rejEl.textContent = String(rejected);
    tokDots.forEach((d, i) => {
      d.g.style.display = i < cap ? "" : "none";
      const f = clamp(tokens - i, 0, 1);
      d.arc.style.strokeDashoffset = String(1 - f); d.g.classList.toggle("is-full", f >= 1);
    });
    const open = th > OPEN * 0.85;
    sign.textContent = open ? "GO" : queued().length ? "WAIT" : "READY";
    sign.classList.toggle("is-go", open);
    if (readout) readout.textContent = `gate · ${open ? "open" : th > 0.05 ? (tht > 0 ? "lifting" : "falling") : "closed"} · ${queued().length} waiting`;
  };

  /* ---------- requests ---------- */
  const request = () => {
    refill();
    const id = ++seq;
    const waiting = Math.max(0, cars.filter((c) => c.st === "queue" && !c.ok).length - Math.floor(tokens));
    const tail = cars.length ? Math.min(...cars.map((c) => c.x)) : Infinity;
    const car = { id, x: waiting >= QMAX ? ENTER : Math.min(ENTER, tail - CAR_W - GAP), v: 0, st: "queue", ok: false, col: COLORS[id % COLORS.length], g: null, flag: null };
    if (waiting >= QMAX) car.st = "reject";
    const g = mk("g", { class: "bg-car" + (car.st === "reject" ? " is-rej" : "") }, carsG);
    mk("path", { d: `M${-CAR_W} ${-12} q4 -14 20 -16 l30 -8 q8 -2 18 0 l16 7 q10 1 12 8 v15 h${-CAR_W + 2} Z`, class: "bg-body", fill: car.col, transform: "translate(0 0)" }, g);
    mk("path", { d: `M${-CAR_W + 26} -26 l26 -7 q7 -1.5 14 0 l14 7 Z`, class: "bg-glass" }, g);
    mk("circle", { cx: -CAR_W + 20, cy: 3, r: 9, class: "bg-wheel" }, g); mk("circle", { cx: -20, cy: 3, r: 9, class: "bg-wheel" }, g);
    const flag = mk("g", { class: "bg-flag", transform: `translate(${-CAR_W / 2} -52)` }, g);
    mk("rect", { x: -24, y: -12, width: 48, height: 20, rx: 10, class: "bg-flag-bg" }, flag);
    mk("text", { y: 3, "text-anchor": "middle", class: "bg-flag-t" }, flag).textContent = car.st === "reject" ? "429" : "#" + id;
    car.g = g; car.flag = flag;
    cars.push(car);
    if (car.st === "reject") { rejected++; say(`Request ${id} refused: 429, queue full. Try again in ${(Math.max(0, 1 - tokens % 1) / rate).toFixed(1)} s.`); host.dispatchEvent(new CustomEvent("bg:reject", { bubbles: true, detail: { id } })); }
    else if (tokens < queued().length) say(`Request ${id} queued, next token in ${((1 - (tokens % 1)) / rate).toFixed(1)} s.`);
    if (RM) placeRM();
    ui(); kick();
  };
  const admit = () => {
    refill();
    const head = queued().find((c) => !c.ok);
    if (!head || tokens < 1) return;
    // only the car at the barrier can be admitted
    const first = queued()[0];
    if (head !== first || first.x < STOP - 40) return;
    tokens -= 1; head.ok = true; tht = OPEN;
    if (RM) { th = OPEN; w = 0; }
  };
  const placeRM = () => {
    // reduced motion: cars jump to their slot / out
    let limit = STOP;
    for (const c of cars) {
      if (c.st === "queue") { c.x = limit; limit = c.x - CAR_W - GAP; }
    }
  };

  /* ---------- physics ---------- */
  const drive = (c, target, h) => {
    const d = target - c.x, s = Math.sign(d);
    const vdes = s * Math.min(VMAX, Math.sqrt(2 * BRAKE * Math.abs(d)));
    const lim = (Math.abs(vdes) < Math.abs(c.v) ? BRAKE : ACCEL) * h;
    c.v += clamp(vdes - c.v, -lim, lim); c.x += c.v * h;
    if (Math.abs(d) < 0.3 && Math.abs(c.v) < 4) { c.x = target; c.v = 0; }
  };
  const step = (h) => {
    // boom
    const lifting = tht > 0;
    let tau = lifting ? clamp(KP * (tht - th) - KD * w, -TAU, TAU) : clamp(-3 * w, -4, 4);
    const a = tau - GN * Math.cos(th) - 0.6 * w;
    w += a * h; th += w * h;
    if (th < 0) { th = 0; if (w < -0.4) { w = -w * 0.32; dv -= 30; } else w = 0; }
    if (th > 1.32) { th = 1.32; w = Math.min(0, w) - 0.1; }
    const alpha = (w - prevW) / h; prevW = w;
    dv += (-260 * dl - 2 * 0.12 * Math.sqrt(260) * dv - 0.9 * alpha) * h; dl += dv * h;
    // cars
    let limit = Infinity, rlimit = 260;
    let firstQ = true;
    for (const c of cars) {
      let target;
      if (c.st === "go") target = EXIT + 200;
      else if (c.st === "back") { target = c.bx - 70; c.fade = Math.max(0, (c.fade ?? 1) - h * 1.6); c.g.style.opacity = c.fade.toFixed(2); }
      else {
        target = c.st === "queue" ? Math.min(limit, STOP) : rlimit;
        if (c.st === "queue" && c.ok && th > OPEN * 0.88 && firstQ) { c.st = "go"; target = EXIT + 200; }
      }
      if (c.st === "reject" && Math.abs(c.x - target) < 1 && Math.abs(c.v) < 3) { c.hold = (c.hold || 0) + h; if (c.hold > 0.7) { c.st = "back"; c.bx = c.x; } }
      drive(c, target, h);
      if (c.st === "reject") rlimit = c.x - CAR_W - GAP;
      if (c.st === "queue") { limit = c.x - CAR_W - GAP; firstQ = false; }
      if (c.st === "go" && c.x - CAR_W < PIV[0] + 20) limit = Math.min(limit, c.x - CAR_W - GAP);
    }
    // finished cars
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i];
      if ((c.st === "go" && c.x - CAR_W > 920) || (c.st === "back" && c.fade <= 0)) {
        if (c.st === "go") { passed++; say(`Request ${c.id} let through.`); host.dispatchEvent(new CustomEvent("bg:pass", { bubbles: true, detail: { id: c.id } })); }
        c.g.remove(); cars.splice(i, 1);
      }
    }
    // close once the passing car's tail has cleared the boom and nobody admitted is waiting
    const clearing = cars.some((c) => c.st === "go" && c.x - CAR_W < PIV[0] + 16);
    const waitingOk = cars.some((c) => c.st === "queue" && c.ok);
    if (tht > 0 && !clearing && !waitingOk && th > OPEN * 0.8) tht = 0;
    admit();
  };

  const render = () => {
    const ang = -th, dx = -Math.cos(ang), dy = Math.sin(ang);       // boom points left, rises with θ
    const nx = -dy, ny = dx;
    const pts = [];
    for (let i = 0; i <= 8; i++) { const s = (i / 8) * BL, bend = (s / BL) ** 2 * dl; pts.push([PIV[0] + dx * s + nx * bend * -1, PIV[1] + dy * s + ny * bend * -1]); }
    const d = "M" + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L");
    boom.setAttribute("d", d); stripes.setAttribute("d", d);
    const tp = pts[8]; tipLamp.setAttribute("cx", tp[0].toFixed(1)); tipLamp.setAttribute("cy", tp[1].toFixed(1));
    boomG.setAttribute("transform", `translate(${PIV[0]} ${PIV[1]}) rotate(${(th * 180 / Math.PI).toFixed(2)})`);
    for (const c of cars) c.g.setAttribute("transform", c.st === "reject" || c.st === "back" ? `translate(${c.x.toFixed(1)} ${ROAD + 30}) scale(1.04)` : `translate(${c.x.toFixed(1)} ${ROAD - 12})`);
    ui();
  };
  const settled = () => Math.abs(w) < 0.01 && Math.abs(dv) < 0.5 && Math.abs(dl) < 0.3 && (th === 0 || Math.abs(th - tht) < 0.01) && cars.every((c) => Math.abs(c.v) < 0.5 && c.st !== "go" && c.st !== "back" && !(c.st === "reject"));

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 6) { w = dv = 0; dl = 0; render(); idle(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  function kick() {
    quiet = 0; clearTimeout(refillT); timers.delete(refillT);
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  }
  // while parked, a cheap 8 Hz timer refills the bucket display and admits the waiting car when a token lands
  function idle() {
    clearTimeout(refillT); timers.delete(refillT);
    if (!visible || document.hidden || raf) return;
    refill(); ui();
    const hasQ = queued().length > 0;
    if (hasQ && tokens >= 1) { admit(); kick(); return; }
    if (tokens < cap || hasQ) refillT = later(idle, 125);
  }

  /* ---------- input ---------- */
  on(sendB, "click", () => request());
  on(burstB, "click", () => { for (let i = 0; i < 10; i++) later(request, i * (RM ? 0 : 140)); });
  on(upB, "click", () => {
    const up = upB.getAttribute("aria-pressed") !== "true";
    refill(); upB.setAttribute("aria-pressed", String(up));
    cap = up ? Math.min(8, base.cap * 2) : base.cap; rate = up ? base.rate * 4 : base.rate; tokens = Math.min(tokens, cap);
    upB.textContent = up ? "Downgrade" : "Upgrade · 4× rate";
    if (meta) meta.textContent = `${rate} tokens/s · queue ${QMAX}`;
    say(up ? `Upgraded: ${rate} tokens a second, bucket of ${cap}.` : `Back to ${rate} tokens a second.`);
    ui(); idle();
  });

  host.__bg = { request, setRate: (r, c) => { refill(); rate = r; if (c) cap = c; tokens = Math.min(tokens, cap); ui(); idle(); }, get state() { refill(); return { tokens: +tokens.toFixed(2), th: +th.toFixed(3), cars: cars.map((c) => c.st + (c.ok ? "+" : "") + "@" + Math.round(c.x)), passed, rejected }; } };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { if (!settled()) kick(); else idle(); } });
  io.observe(host);
  const svgEl = q("[data-bg-svg]");
  const ro = new ResizeObserver(() => svgEl.setAttribute("viewBox", host.clientWidth < 560 ? "250 -60 650 364" : "0 -70 900 384"));
  ro.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) { if (!settled()) kick(); else idle(); } });
  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    art.replaceChildren(); cars.length = 0;
    delete host.__bg;
  };
}
