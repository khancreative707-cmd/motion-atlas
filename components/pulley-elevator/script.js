import { clamp, reduced } from "../../js/core.js";

// Pulley Elevator — section navigation as a hand-hauled freight lift. The cage hangs from a head sheave with a
// counterweight on the other fall, so the weight always moves opposite. Pull the hand rope down and the cage rises;
// feed it back up and the cage sinks under its own weight. The hand rope is a verlet chain (gravity, distance
// constraints, a heavy grip on the end) whose length is paid out by the sheave, so it sags when you give it slack
// and swings after you let go. On release (or from the buttons, via a speed-limited winch) the cage rides an
// underdamped spring toward the nearest floor; it overshoots, comes back, and the floor's brake pawl catches it
// on a slow pass with a clunk that jolts the cage and sets the ropes humming. Then the scissor gate concertinas open.

const N_FLOORS = 5;
const FY = Array.from({ length: N_FLOORS }, (_, i) => 446 - i * 84); // cage sill y per floor (svg units), 0 = ground
const BASE = FY[0];
const TOP_LIMIT = FY[N_FLOORS - 1] - 12, BOT_LIMIT = BASE;
const SHEAVE = { x: 184, y: 26, r: 26 }, WHEEL = { x: 282, y: 26, r: 14 };
const ROPE_X = 296, GRIP0 = 92;               // hand rope fall and grip height with the cage on the ground
const N = 16;                                 // hand-rope nodes
const G = 1100;                               // gravity on the hand rope (svg px / s²)
const STEP = 1 / 120;
const VMAX = 280;                             // winch speed (svg px / s)
const CATCH = 120;                            // the pawl only bites below this speed
const GATE_N = 9;

export default function mount(root) {
  const host = root.querySelector(".ma-pulley-elevator");
  if (!host) return () => {};
  const svg = host.querySelector(".pe-svg");
  const q = (s) => host.querySelector(s);
  const cage = q(".pe-cage"), cw = q(".pe-cw"), gate = q(".pe-gate"), cageNo = q("[data-pe-cageno]");
  const ropeCage = q(".pe-rope-cage"), ropeCw = q(".pe-rope-cw"), ropeHand = q(".pe-rope-hand"), grip = q(".pe-grip");
  const sheave = q(".pe-sheave"), wheel = q(".pe-wheel");
  const landings = q("[data-pe-landings]"), dialTicks = q("[data-pe-dialticks]"), needle = q(".pe-needle");
  const haul = q("[data-pe-haul]"), floorBtns = [...host.querySelectorAll("[data-go]")];
  const rooms = [...host.querySelectorAll(".pe-room")];
  const eyebrow = q("[data-pe-eyebrow]"), stateEl = q("[data-pe-state]"), readout = q("[data-pe-readout]"), live = q("[data-pe-live]");
  const upBtn = q("[data-pe-up]"), downBtn = q("[data-pe-down]");
  const RM = reduced();
  const NS = "http://www.w3.org/2000/svg";
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, a, p) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); p.append(e); return e; };
  const names = floorBtns.map((b) => b.textContent.replace(/^\s*\d+\s*/, "").trim()).reverse(); // index 0 = ground
  const pad = (n) => String(n).padStart(2, "0");

  /* ---------- static drawing ---------- */
  FY.forEach((y) => { mk("line", { x1: 14, y1: y, x2: 108, y2: y, class: "pe-slab" }, landings); mk("line", { x1: 224, y1: y, x2: 240, y2: y, class: "pe-slab pe-slab-r" }, landings); });
  for (let i = 0; i < N_FLOORS; i++) {
    const a = Math.PI + (i / (N_FLOORS - 1)) * Math.PI;
    mk("line", { x1: 48 + Math.cos(a) * 30, y1: 48 + Math.sin(a) * 30, x2: 48 + Math.cos(a) * 36, y2: 48 + Math.sin(a) * 36 }, dialTicks);
    const t = mk("text", { x: 48 + Math.cos(a) * 23, y: 48 + Math.sin(a) * 23 + 2.5 }, dialTicks); t.textContent = String(i + 1);
  }

  /* ---------- state ---------- */
  let L = BASE, v = 0;                         // cage sill y and velocity (svg px, px/s)
  let floor = 0, target = null, mode = "rest"; // rest | haul | seek
  let gateG = 1, gateV = 0, gateT = 1;         // scissor gate openness 0..1
  let sy = 0, sv = 0;                           // clunk jolt (cage on its hangers)
  let hum = 0, humT = 0;                        // main-rope vibration
  let pendingFloor = null, openAt = 0, simT = 0, lastSign = 0, released = false;
  let drag = null, raf = 0, last = 0, acc = 0, visible = true;
  const px = new Float32Array(N), py = new Float32Array(N), ox = new Float32Array(N), oy = new Float32Array(N);

  const gripY = () => GRIP0 + (BASE - L);
  const ropeLen = () => gripY() - SHEAVE.y;
  const resetRope = () => { for (let i = 0; i < N; i++) { const y = SHEAVE.y + (ropeLen() * i) / (N - 1); px[i] = ox[i] = ROPE_X; py[i] = oy[i] = y; } };
  const nearest = (y) => { let b = 0; FY.forEach((f, i) => { if (Math.abs(f - y) < Math.abs(FY[b] - y)) b = i; }); return b; };
  const floorPos = () => (BASE - L) / (FY[0] - FY[1]);   // continuous floor index

  /* ---------- rendering ---------- */
  const gatePath = (g) => {
    const x0 = 118, wOpen = 80 * (1 - g) + 10 * g, t = 382, b = 442;
    let d = "";
    const xs = Array.from({ length: GATE_N }, (_, i) => x0 + (wOpen * i) / (GATE_N - 1));
    xs.forEach((x) => { d += `M${x.toFixed(1)} ${t}L${x.toFixed(1)} ${b}`; });
    for (let i = 0; i < GATE_N - 1; i++) {
      const a = xs[i].toFixed(1), c = xs[i + 1].toFixed(1), m = (t + b) / 2;
      d += `M${a} ${t}L${c} ${m}L${a} ${b}M${c} ${t}L${a} ${m}L${c} ${b}`;
    }
    return d;
  };
  const ropeD = () => {
    let d = `M${px[0].toFixed(1)} ${py[0].toFixed(1)}`;
    for (let i = 1; i < N - 1; i++) { const mx = (px[i] + px[i + 1]) / 2, my = (py[i] + py[i + 1]) / 2; d += ` Q${px[i].toFixed(1)} ${py[i].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`; }
    return d + ` L${px[N - 1].toFixed(1)} ${py[N - 1].toFixed(1)}`;
  };
  let lastGate = -1;
  const render = () => {
    const dy = L - BASE + sy, top = L - 70 + sy;
    cage.setAttribute("transform", `translate(0 ${dy.toFixed(2)})`);
    cw.setAttribute("transform", `translate(0 ${(BASE - L).toFixed(2)})`);
    const w = hum * Math.sin(humT * 88);
    ropeCage.setAttribute("d", `M158 ${SHEAVE.y} Q${(158 + w).toFixed(2)} ${((SHEAVE.y + top) / 2).toFixed(1)} 158 ${top.toFixed(2)}`);
    const cwTop = 60 + (BASE - L);
    ropeCw.setAttribute("d", `M210 ${SHEAVE.y} Q${(210 - w * 0.7).toFixed(2)} ${((SHEAVE.y + cwTop) / 2).toFixed(1)} 210 ${cwTop.toFixed(2)}`);
    const travel = BASE - L;
    sheave.setAttribute("transform", `rotate(${((travel / SHEAVE.r) * 57.2958).toFixed(2)} ${SHEAVE.x} ${SHEAVE.y})`);
    wheel.setAttribute("transform", `rotate(${((travel / WHEEL.r) * 57.2958).toFixed(2)} ${WHEEL.x} ${WHEEL.y})`);
    ropeHand.setAttribute("d", ropeD());
    const ex = px[N - 1], ey = py[N - 1], ang = Math.atan2(px[N - 1] - px[N - 2], py[N - 1] - py[N - 2]);
    grip.setAttribute("transform", `translate(${(ex - ROPE_X).toFixed(2)} ${(ey - GRIP0).toFixed(2)}) rotate(${(-ang * 57.2958).toFixed(2)} ${ROPE_X} ${GRIP0})`);
    if (Math.abs(gateG - lastGate) > 0.002) { gate.setAttribute("d", gatePath(clamp(gateG, -0.05, 1.05))); lastGate = gateG; }
    const fp = clamp(floorPos(), -0.2, N_FLOORS - 0.8);
    needle.setAttribute("transform", `rotate(${(-90 + (fp / (N_FLOORS - 1)) * 180).toFixed(2)} 48 48)`);
    cageNo.textContent = pad(clamp(Math.round(fp), 0, N_FLOORS - 1) + 1);
  };

  const setState = (s) => { stateEl.textContent = s; };
  const showFloor = (f) => {
    const n = f + 1, name = names[f] || "";
    eyebrow.textContent = `Floor ${pad(n)} / ${pad(N_FLOORS)}`;
    if (readout) readout.textContent = `floor ${pad(n)} · ${name}`;
    rooms.forEach((r) => {
      const me = +r.dataset.floor === n;
      if (me && r.hidden) { r.hidden = false; if (!RM) { r.classList.remove("is-in"); void r.offsetWidth; r.classList.add("is-in"); } }
      else if (!me) { r.hidden = true; r.classList.remove("is-in"); }
    });
    floorBtns.forEach((b) => { const me = +b.dataset.go === n; b.classList.toggle("is-here", me); me ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"); });
    haul.setAttribute("aria-valuenow", String(n));
    haul.setAttribute("aria-valuetext", `Floor ${n}, ${name}`);
    upBtn.disabled = f >= N_FLOORS - 1; downBtn.disabled = f <= 0;
  };

  // the pawl bites: snap to the floor, jolt, hum, open the gate
  const arrive = (f, impact) => {
    L = FY[f]; v = 0; mode = "rest"; target = null; floor = f;
    host.classList.remove("is-moving"); host.classList.add("is-here");
    if (!RM) {
      sv += 60 + Math.min(260, Math.abs(impact) * 0.9);
      hum = 1.4 + Math.min(2.2, Math.abs(impact) / 80); humT = 0;
      px[N - 1] += (Math.random() < 0.5 ? -1 : 1) * (2 + Math.abs(impact) / 90);
      openAt = simT + 0.16; pendingFloor = f;
    } else { gateG = gateT = 1; gateV = 0; }
    showFloor(f);
    setState("gate open");
    if (live) live.textContent = `Floor ${f + 1}, ${names[f]}. Gate open.`;
    host.dispatchEvent(new CustomEvent("pe:floor", { bubbles: true, detail: { floor: f + 1, name: names[f] } }));
  };
  const depart = () => {
    gateT = 0; pendingFloor = null;
    host.classList.add("is-moving"); host.classList.remove("is-here");
    setState("in transit");
  };

  /* ---------- physics ---------- */
  const stepRope = (h) => {
    const len = ropeLen(), seg = len / (N - 1);
    for (let i = 1; i < N; i++) {
      if (i === N - 1 && drag) continue;
      const vx = (px[i] - ox[i]) * 0.992, vy = (py[i] - oy[i]) * 0.992;
      ox[i] = px[i]; oy[i] = py[i];
      px[i] += vx; py[i] += vy + G * h * h;
    }
    px[0] = ROPE_X; py[0] = SHEAVE.y;
    if (drag) { px[N - 1] = drag.x; py[N - 1] = drag.y; }
    for (let k = 0; k < 14; k++) {
      for (let i = 0; i < N - 1; i++) {
        const dx = px[i + 1] - px[i], dy = py[i + 1] - py[i], d = Math.hypot(dx, dy) || 1e-4;
        if (d < seg && !(drag && i === N - 2)) continue;          // a rope only pulls, it doesn't push
        const diff = (d - seg) / d;
        const wa = i === 0 ? 0 : 1, wb = i + 1 === N - 1 ? (drag ? 0 : 0.35) : 1;   // heavy grip, pinned top
        const s = wa + wb || 1;
        px[i] += dx * diff * (wa / s); py[i] += dy * diff * (wa / s);
        px[i + 1] -= dx * diff * (wb / s); py[i + 1] -= dy * diff * (wb / s);
      }
    }
  };

  const step = (h) => {
    simT += h;
    if (mode === "haul" && drag) {
      // the hand rope sets where the cage wants to be; taut rope pulls hard, slack lets the cage sink by weight
      const want = clamp(BASE - (drag.y - GRIP0), TOP_LIMIT, BOT_LIMIT);
      const k = want < L ? 260 : 120;
      v += (k * (want - L) - 22 * v) * h;
    } else if (mode === "seek" && gateT === 0 && gateG > 0.12 && !released) {
      v = 0;                                                     // the winch waits for the gate to close
    } else if (mode === "seek") {
      const tgt = FY[target];
      v += (80 * (tgt - L) - 9 * v) * h;
      v = clamp(v, -VMAX, VMAX);
      const sign = Math.sign(L - tgt);
      if (lastSign && sign && sign !== lastSign && Math.abs(v) < CATCH) { const imp = v; L = tgt; arrive(target, imp); }
      else if (Math.abs(tgt - L) < 0.4 && Math.abs(v) < 6) arrive(target, v);
      lastSign = sign || lastSign;
    }
    if (mode !== "rest") {
      L += v * h;
      if (L > BOT_LIMIT) { L = BOT_LIMIT; v = -v * 0.25; }        // buffer spring at the pit
      if (L < TOP_LIMIT) { L = TOP_LIMIT; v = -v * 0.25; }        // overtravel stop at the head
    }
    sv += (-1500 * sy - 24 * sv) * h; sy += sv * h;              // cage jolting on its hangers
    hum *= Math.exp(-5 * h); humT += h;
    if (pendingFloor !== null && simT >= openAt && mode === "rest") { gateT = 1; pendingFloor = null; }
    gateV += (95 * (gateT - gateG) - 12 * gateV) * h; gateG += gateV * h;
    stepRope(h);
  };

  const ropeQuiet = () => { for (let i = 1; i < N; i++) if (Math.abs(px[i] - ox[i]) > 0.01 || Math.abs(py[i] - oy[i]) > 0.01) return false; return true; };
  const settled = () => mode === "rest" && !drag && pendingFloor === null && Math.abs(gateT - gateG) < 0.002 && Math.abs(gateV) < 0.01 && Math.abs(sy) < 0.02 && Math.abs(sv) < 0.2 && hum < 0.02 && ropeQuiet();

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    if (settled()) { gateG = gateT; sy = 0; hum = 0; render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (RM) return;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  // reduced motion: everything lands where it would, without the trip
  const snapRM = (f) => { L = FY[f]; v = 0; resetRope(); arrive(f, 0); render(); };

  /* ---------- go to a floor (buttons, keys) ---------- */
  const goTo = (f) => {
    f = clamp(f, 0, N_FLOORS - 1);
    if (drag) return;
    if (f === floor && mode === "rest") { if (live) live.textContent = `Already on floor ${f + 1}, ${names[f]}.`; return; }
    if (RM) { snapRM(f); return; }
    depart();
    target = f; mode = "seek"; released = false; lastSign = Math.sign(L - FY[f]);
    px[N - 1] += (f > floor ? 3 : -3);                           // the winch jerks the rope
    if (live) live.textContent = `Going to floor ${f + 1}, ${names[f]}.`;
    kick();
  };
  const next = (d) => goTo((mode === "seek" && target !== null ? target : floor) + d);

  /* ---------- haul the rope ---------- */
  const svgPt = (e) => { const m = svg.getScreenCTM(); return m ? new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()) : null; };
  on(haul, "pointerdown", (e) => {
    if (e.button > 0) return;
    const p = svgPt(e); if (!p) return;
    e.preventDefault();
    haul.focus({ preventScroll: true });
    try { haul.setPointerCapture(e.pointerId); } catch {}
    drag = { id: e.pointerId, off: p.y - gripY(), x: px[N - 1], y: gripY() + 0 };
    drag.y = p.y - drag.off;
    host.classList.add("is-haul");
    depart();
    mode = "haul"; target = null;
    if (RM) return;
    kick();
  });
  on(haul, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = svgPt(e); if (!p) return;
    const lo = GRIP0 + (BASE - BOT_LIMIT) - 30, hi = GRIP0 + (BASE - TOP_LIMIT) + 10;
    drag.y = clamp(p.y - drag.off, lo, hi);
    drag.x = clamp(p.x, 252, 316);
    if (RM) { L = clamp(BASE - (drag.y - GRIP0), TOP_LIMIT, BOT_LIMIT); resetRope(); render(); }
    else kick();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    try { haul.releasePointerCapture(drag.id); } catch {}
    drag = null;
    host.classList.remove("is-haul");
    if (RM) { snapRM(nearest(L)); return; }
    target = clamp(nearest(L + v * 0.32), 0, N_FLOORS - 1);
    mode = "seek"; released = true; lastSign = Math.sign(L - FY[target]);
    if (live) live.textContent = `Riding to floor ${target + 1}, ${names[target]}.`;
    kick();
  };
  on(haul, "pointerup", release); on(haul, "pointercancel", release); on(haul, "lostpointercapture", release);

  on(haul, "keydown", (e) => {
    switch (e.key) {
      case "ArrowUp": case "ArrowRight": case "PageUp": next(1); break;
      case "ArrowDown": case "ArrowLeft": case "PageDown": next(-1); break;
      case "Home": goTo(0); break;
      case "End": goTo(N_FLOORS - 1); break;
      default: return;
    }
    e.preventDefault();
  });
  on(upBtn, "click", () => next(1));
  on(downBtn, "click", () => next(-1));
  floorBtns.forEach((b) => on(b, "click", () => goTo(+b.dataset.go - 1)));

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });

  resetRope();
  showFloor(floor);
  host.classList.add("is-here");
  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    landings.replaceChildren(); dialTicks.replaceChildren();
    host.classList.remove("is-haul", "is-moving", "is-here");
    drag = null;
  };
}
