import { clamp, reduced } from "../../js/core.js";

// Pendulum Scheduler — a meeting-time picker run by a regulator clock. Drag the bob to set the swing and let go:
// the pendulum obeys θ'' = −(g/L)·sin θ − γ·θ' (symplectic Euler, fixed 240 Hz step). Every time the anchor's
// pallet clears ±LOCK on the far side, the escapement releases one tooth of the escape wheel and the minute hand
// jumps one 15-minute slot (taken slots are skipped), and each release costs the pendulum a little energy.
// Once the swing is too small to clear the pallets the escapement locks, extra friction lets it come to rest,
// and the chosen time is announced. Bigger swing → more quarters. Arrows step slots both ways.

const CX = 130, CY = 112;                 // dial centre (svg units)
const PX = 130, PY = 232;                 // pendulum pivot
const ROD = 170;                          // pivot → bob centre
const WX = 130, WY = 266, WR = 15;        // escape wheel
const TEETH = 15;
const MAX = (24 * Math.PI) / 180;         // drag limit
const W2 = (2 * Math.PI / 1.0) ** 2;      // g/L for a 1 s period (a tick every half-second)
const DAMP = 0.5;                         // air + suspension spring (1/s)
const LOCKED_DAMP = 3;                    // pallets resting on the wheel once it can no longer escape
const LOCK = (2 * Math.PI) / 180;         // pallet must clear 2° on the far side to release a tooth
const LOSS = 0.95;                        // velocity kept after each release
const STEP = 1 / 240;
const SLOT = 15;
const NS = "http://www.w3.org/2000/svg";

const toMin = (s) => { const [h, m] = String(s).split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const fmt = (min) => {
  const h = Math.floor(min / 60) % 24, m = min % 60, h12 = h % 12 || 12;
  return { hm: `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ap: h < 12 ? "am" : "pm" };
};
const mod = (a, n) => ((a % n) + n) % n;

export default function mount(root) {
  const host = root.querySelector(".ma-pendulum-scheduler");
  if (!host) return () => {};
  const clock = host.querySelector(".ps-clock");
  const svg = host.querySelector(".ps-svg");
  const grab = host.querySelector("[data-ps-grab]");
  const pend = svg.querySelector(".ps-pend");
  const handH = svg.querySelector(".ps-hand-h"), handM = svg.querySelector(".ps-hand-m");
  const slotArc = svg.querySelector(".ps-slot");
  const ticksG = svg.querySelector("[data-ps-ticks]"), beatG = svg.querySelector("[data-ps-beat]"), wheelG = svg.querySelector("[data-ps-wheel]");
  const stripEl = host.querySelector("[data-ps-strip]");
  const timeEl = host.querySelector("[data-ps-time]"), apEl = host.querySelector("[data-ps-ampm]");
  const readout = host.querySelector("[data-ps-readout]");
  const live = host.querySelector("[data-ps-live]");
  const holdBtn = host.querySelector("[data-ps-hold]");
  const backBtn = host.querySelector("[data-ps-back]"), fwdBtn = host.querySelector("[data-ps-fwd]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };

  /* ---------- the day ---------- */
  const start = toMin(clock.dataset.start || "08:00");
  const slots = clamp(parseInt(clock.dataset.slots, 10) || 48, 2, 96);
  const booked = new Set((clock.dataset.booked || "").split(/[\s,]+/).filter(Boolean).map((s) => (toMin(s) - start) / SLOT).filter((i) => Number.isInteger(i) && i >= 0 && i < slots));
  const free = (i) => !booked.has(i);
  const nextFree = (i, dir) => { for (let k = 1; k <= slots; k++) { const j = mod(i + dir * k, slots); if (free(j)) return j; } return i; };
  let idx = clamp(Math.round((toMin(clock.dataset.value || "10:30") - start) / SLOT), 0, slots - 1);
  if (!free(idx)) idx = nextFree(idx, 1);
  const minOf = (i) => start + i * SLOT;
  clock.setAttribute("aria-valuemax", String(slots - 1));

  /* ---------- static drawing (built once, removed in cleanup) ---------- */
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, q = i % 15 === 0, f = i % 5 === 0;
    const r1 = q ? 72 : f ? 77 : 81, r2 = 85;
    mk("line", { x1: CX + Math.sin(a) * r1, y1: CY - Math.cos(a) * r1, x2: CX + Math.sin(a) * r2, y2: CY - Math.cos(a) * r2, class: q ? "is-q" : f ? "is-f" : "" }, ticksG);
  }
  for (let d = -20; d <= 20; d += 4) {                       // beat scale under the bob
    const a = (d * Math.PI) / 180, r1 = ROD + 24, r2 = ROD + (d % 8 === 0 ? 31 : 28);
    mk("line", { x1: PX + Math.sin(a) * r1, y1: PY + Math.cos(a) * r1, x2: PX + Math.sin(a) * r2, y2: PY + Math.cos(a) * r2, class: Math.abs(d) <= 2 ? "is-lock" : "" }, beatG);
  }
  let wp = "";
  for (let i = 0; i < TEETH; i++) {                          // escape wheel: raked teeth
    const a0 = (i / TEETH) * Math.PI * 2, a1 = a0 + (Math.PI * 2) / TEETH * 0.62, a2 = a0 + (Math.PI * 2) / TEETH;
    const p = (a, r) => `${(WX + Math.sin(a) * r).toFixed(2)} ${(WY - Math.cos(a) * r).toFixed(2)}`;
    wp += (i ? " L" : "M") + p(a0, WR - 2.5) + " L" + p(a1, WR + 2.5) + " L" + p(a2, WR - 2.5);
  }
  mk("path", { d: wp + " Z", class: "ps-wheel-teeth" }, wheelG);
  mk("circle", { cx: WX, cy: WY, r: 3.5, class: "ps-wheel-hub" }, wheelG);
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; mk("line", { x1: WX + Math.sin(a) * 4, y1: WY - Math.cos(a) * 4, x2: WX + Math.sin(a) * (WR - 3), y2: WY - Math.cos(a) * (WR - 3), class: "ps-wheel-spoke" }, wheelG); }

  const cells = [];
  for (let i = 0; i < slots; i++) { const c = document.createElement("i"); if (!free(i)) c.className = "is-busy"; if (minOf(i) % 60 === 0) c.classList.add("is-hour"); stripEl.append(c); cells.push(c); }

  /* ---------- state ---------- */
  let th = 0, w = 0, side = 1;                   // pendulum angle (rad, + = bob right), angular velocity, last escaped side
  let hm = minOf(idx) % 720, hv = 0, hTarget = hm; // minute counter driving both hands (continuous, spring)
  let wa = 0, wv = 0, wTarget = 0;              // escape wheel angle (deg)
  let drag = null, raf = 0, last = 0, acc = 0, visible = true, announced = idx, held = false, touched = false, flipT = 0;

  const ampOf = () => Math.sqrt(th * th + (w * w) / W2);

  const render = () => {
    pend.setAttribute("transform", `rotate(${(-th * 180 / Math.PI).toFixed(3)} ${PX} ${PY})`);
    wheelG.setAttribute("transform", `rotate(${wa.toFixed(2)} ${WX} ${WY})`);
    handM.setAttribute("transform", `rotate(${(hm * 6).toFixed(2)} ${CX} ${CY})`);
    handH.setAttribute("transform", `rotate(${(hm * 0.5).toFixed(2)} ${CX} ${CY})`);
    slotArc.setAttribute("transform", `rotate(${(hm * 6).toFixed(2)} ${CX} ${CY})`);
  };

  const paintSlot = () => {
    const t = fmt(minOf(idx)), end = fmt(minOf(idx) + 30);
    timeEl.textContent = t.hm; apEl.textContent = t.ap;
    if (readout) readout.textContent = `30 min · ends ${end.hm}`;
    cells.forEach((c, i) => c.classList.toggle("is-pick", i === idx || (i === idx + 1 && free(i))));
    clock.setAttribute("aria-valuenow", String(idx));
    clock.setAttribute("aria-valuetext", `${t.hm.replace(/^0/, "")} ${t.ap} tomorrow`);
    held = false; host.classList.remove("is-held");
    holdBtn.textContent = `Hold ${t.hm}`;
    host.classList.remove("is-flip"); void timeEl.offsetWidth; if (!RM) host.classList.add("is-flip");
    clearTimeout(flipT); flipT = setTimeout(() => host.classList.remove("is-flip"), 260);
  };

  // move to a new slot; hands travel the short way round a 12-hour dial in the direction of travel
  const moveTo = (j, dir, teeth = 1) => {
    if (j === idx) return;
    const d = mod(minOf(j) - minOf(idx), 720), dm = dir > 0 ? d || 720 : -(mod(minOf(idx) - minOf(j), 720) || 720);
    hTarget += dm; wTarget += dir * teeth * (360 / TEETH);
    idx = j;
    paintSlot();
    if (RM) { hm = hTarget; hv = 0; wa = wTarget; wv = 0; }
  };
  const escape = () => moveTo(nextFree(idx, 1), 1);       // the escapement only ever runs the clock forward

  const announce = () => {
    if (announced === idx || !live) return;
    announced = idx;
    const t = fmt(minOf(idx));
    live.textContent = `${t.hm.replace(/^0/, "")} ${t.ap} selected.`;
    host.dispatchEvent(new CustomEvent("ps:change", { bubbles: true, detail: { minutes: minOf(idx), time: `${String(Math.floor(minOf(idx) / 60)).padStart(2, "0")}:${String(minOf(idx) % 60).padStart(2, "0")}`, slot: idx } }));
  };

  const pallet = () => { if (th * side < -LOCK) { side = -side; escape(); return true; } return false; };

  /* ---------- physics ---------- */
  const step = (h) => {
    if (!drag) {
      const locked = ampOf() < LOCK * 1.05;
      w += (-W2 * Math.sin(th) - (locked ? LOCKED_DAMP : DAMP) * w) * h;
      th += w * h;
      if (pallet()) w *= LOSS;
    }
    hv += (520 * (hTarget - hm) - 26 * hv) * h; hm += hv * h;   // a stiff, slightly springy hand
    wv += (700 * (wTarget - wa) - 30 * wv) * h; wa += wv * h;
  };
  const restful = () => !drag && Math.abs(th) < 0.0012 && Math.abs(w) < 0.004 && Math.abs(hTarget - hm) < 0.02 && Math.abs(hv) < 0.05 && Math.abs(wTarget - wa) < 0.05 && Math.abs(wv) < 0.2;

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    if (!drag && ampOf() < LOCK) announce();
    if (restful()) { th = 0; w = 0; hm = hTarget; hv = 0; wa = wTarget; wv = 0; render(); announce(); return; }
    render();
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (RM) { render(); return; }
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  // reduced motion: run the same pendulum off-screen to count its quarters, then show only the result
  const settleNow = () => {
    let n = 0, guard = 0;
    while (guard++ < 240 * 30) {
      const locked = ampOf() < LOCK * 1.05;
      w += (-W2 * Math.sin(th) - (locked ? LOCKED_DAMP : DAMP) * w) * STEP; th += w * STEP;
      if (th * side < -LOCK) { side = -side; n++; w *= LOSS; }
      if (locked && Math.abs(th) < 0.002 && Math.abs(w) < 0.01) break;
    }
    let j = idx; for (let k = 0; k < n; k++) j = nextFree(j, 1);
    th = 0; w = 0;
    if (j !== idx) { const dir = 1; const d = mod(minOf(j) - minOf(idx), 720) || 720; hTarget += d; wTarget += dir * n * (360 / TEETH); idx = j; paintSlot(); }
    hm = hTarget; wa = wTarget; render(); announce();
  };

  /* ---------- drag the bob ---------- */
  const svgPt = (e) => {
    const m = svg.getScreenCTM(); if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return p;
  };
  const angleAt = (e) => { const p = svgPt(e); if (!p) return th; return clamp(Math.atan2(p.x - PX, Math.max(30, p.y - PY)), -MAX, MAX); };
  const touch = () => { if (!touched) { touched = true; host.classList.add("is-touched"); } };

  on(grab, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    touch();
    clock.focus({ preventScroll: true });
    try { grab.setPointerCapture(e.pointerId); } catch {}
    const a = angleAt(e);
    drag = { id: e.pointerId, off: a - th, lastA: th, lastT: performance.now(), v: 0 };
    w = 0;
    host.classList.add("is-drag");
    kick();
  });
  on(grab, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now(), dt = Math.max(1, now - drag.lastT) / 1000;
    th = clamp(angleAt(e) - drag.off, -MAX, MAX);
    drag.v = drag.v * 0.55 + ((th - drag.lastA) / dt) * 0.45;
    drag.lastA = th; drag.lastT = now;
    pallet();                                   // swinging it by hand works the pallets too
    if (RM) render(); else kick();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const fresh = performance.now() - drag.lastT < 90;
    w = fresh ? clamp(drag.v, -5, 5) : 0;
    try { grab.releasePointerCapture(drag.id); } catch {}
    drag = null;
    host.classList.remove("is-drag");
    if (RM) settleNow(); else kick();
  };
  on(grab, "pointerup", release); on(grab, "pointercancel", release); on(grab, "lostpointercapture", release);

  /* ---------- keys + buttons ---------- */
  const stepSlots = (n) => {
    touch();
    const dir = Math.sign(n); let j = idx;
    for (let k = 0; k < Math.abs(n); k++) j = nextFree(j, dir);
    moveTo(j, dir, Math.abs(n));
    if (!RM) {                                  // a nudge you can see, kept too small to escape a second tooth
      w += 0.14 * dir;
      const a = ampOf(), cap = LOCK * 0.8;
      if (a > cap) { th *= cap / a; w *= cap / a; }
      side = th >= 0 ? 1 : -1;
      kick();
    } else announce();
  };
  on(clock, "keydown", (e) => {
    switch (e.key) {
      case "ArrowRight": case "ArrowUp": stepSlots(1); break;
      case "ArrowLeft": case "ArrowDown": stepSlots(-1); break;
      case "PageUp": stepSlots(4); break;
      case "PageDown": stepSlots(-4); break;
      case "Home": { let j = 0; if (!free(j)) j = nextFree(j, 1); moveTo(j, -1); kick(); announce(); break; }
      case "End": { let j = slots - 1; if (!free(j)) j = nextFree(j, -1); moveTo(j, 1); kick(); announce(); break; }
      case "Enter": hold(); break;
      default: return;
    }
    e.preventDefault();
  });
  on(backBtn, "click", () => stepSlots(-1));
  on(fwdBtn, "click", () => stepSlots(1));
  const hold = () => {
    held = !held;
    const t = fmt(minOf(idx));
    host.classList.toggle("is-held", held);
    holdBtn.textContent = held ? `Held · ${t.hm} ✓` : `Hold ${t.hm}`;
    if (live) live.textContent = held ? `Held ${t.hm.replace(/^0/, "")} ${t.ap} tomorrow for 30 minutes.` : "Hold released.";
    host.dispatchEvent(new CustomEvent("ps:hold", { bubbles: true, detail: { held, minutes: minOf(idx), slot: idx } }));
  };
  on(holdBtn, "click", hold);

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !restful()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !restful()) kick(); });

  paintSlot(); host.classList.remove("is-flip");
  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(flipT);
    ticksG.replaceChildren(); beatG.replaceChildren(); wheelG.replaceChildren(); stripEl.replaceChildren();
    host.classList.remove("is-drag", "is-held", "is-touched", "is-flip");
    drag = null;
  };
}
