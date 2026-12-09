import { clamp, reduced } from "../../js/core.js";

// Abacus Counter — a quantity input counted out on a soroban. Three rods (hundreds, tens, ones), each with one
// five-bead above the beam and four one-beads below. Beads are 1D bodies on their rod: springs pull each toward the
// slot its rod's state says, contacts keep them a bead apart (so a shove travels down the stack and a fast one
// clacks), and on release friction "decides" which slot a bead stays in. One role=spinbutton drives it all.

const BH = 26;              // bead pitch (px), matches .ac-bead height
const PAD = 12;             // frame inner padding top/bottom
const ROD_X = [51, 121, 191];
const K = 900, ZETA = 0.55; // bead spring
const STEP = 1 / 120;
const TAP_SLOP = 4;

const H_UP = PAD + BH / 2;                    // five-bead resting away from the beam
const H_ON = PAD + BH * 1.5;                  // five-bead against the beam
const BEAM_Y = PAD + BH * 2;                  // beam top
const E0 = BEAM_Y + 12 + BH / 2;              // first earth slot centre (just under the beam)
const eOn = (j) => E0 + j * BH;               // earth bead j counted (pushed up to the beam)
const eOff = (j) => E0 + (j + 1) * BH;        // earth bead j resting low

export default function mount(root) {
  const host = root.querySelector(".ma-abacus-counter");
  if (!host) return () => {};
  const frame = host.querySelector("[data-ac-frame]");
  const rodsEl = frame.querySelector(".ac-rods");
  const beam = frame.querySelector(".ac-beam");
  const numEl = host.querySelector("[data-ac-num]");
  const unitEl = host.querySelector("[data-ac-unit]");
  const totalEl = host.querySelector("[data-ac-total]");
  const readout = host.querySelector("[data-ac-readout]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  const max = clamp(parseInt(frame.dataset.max, 10) || 999, 1, 999);
  const rate = +frame.dataset.rate || 0;
  const unit = frame.dataset.unit || "";
  const one = unit.replace(/s$/, "");
  const fmt = (n) => "$" + n.toLocaleString("en-US");

  beam.style.top = BEAM_Y + "px";

  // rods[r] = { h, k, beads: [heaven, e0, e1, e2, e3] }, r = 0 hundreds … 2 ones
  const rods = ROD_X.map((x) => {
    const rod = document.createElement("span"); rod.className = "ac-rod"; rod.style.left = x + "px"; rodsEl.append(rod);
    const beads = [0, 1, 2, 3, 4].map((i) => {
      const el = document.createElement("span"); el.className = "ac-bead";
      rodsEl.append(el);
      const lo = i === 0 ? H_UP : eOn(i - 1), hi = i === 0 ? H_ON : eOff(i - 1);
      return { el, i, lo, hi, y: lo, v: 0, t: lo, onState: false };
    });
    return { x, h: 0, k: 0, beads };
  });

  let value = 0, drag = null, raf = 0, last = 0, acc = 0, visible = true, quiet = 0, limitTimer = 0, moving = false;

  /* ---------- state ↔ targets ---------- */
  const targetsFor = (rod) => {
    rod.beads.forEach((b) => {
      const isOn = b.i === 0 ? rod.h === 1 : b.i - 1 < rod.k;
      b.t = b.i === 0 ? (isOn ? H_ON : H_UP) : (isOn ? eOn(b.i - 1) : eOff(b.i - 1));
      if (b.onState !== isOn) { b.onState = isOn; b.el.classList.toggle("is-on", isOn); }
    });
  };
  const digitOf = (rod) => rod.h * 5 + rod.k;
  const readValue = () => rods.reduce((n, rod) => n * 10 + digitOf(rod), 0);

  const announce = () => {
    numEl.textContent = String(value);
    if (unitEl) unitEl.textContent = value === 1 ? one : unit;
    if (totalEl && rate) totalEl.textContent = fmt(value * rate);
    frame.setAttribute("aria-valuenow", String(value));
    frame.setAttribute("aria-valuetext", `${value} ${value === 1 ? one : unit}${rate ? `, ${fmt(value * rate)}` : ""}`);
  };

  const bump = () => {
    frame.classList.remove("is-limit"); void frame.offsetWidth; frame.classList.add("is-limit");
    clearTimeout(limitTimer); limitTimer = setTimeout(() => frame.classList.remove("is-limit"), 400);
  };

  const setValue = (v, { snap = false, quietLimit = false } = {}) => {
    const want = Math.round(v);
    const next = clamp(want, 0, max);
    if (next !== want && !quietLimit) bump();
    const changed = next !== value;
    value = next;
    const digits = String(value).padStart(3, "0").split("").map(Number);
    rods.forEach((rod, r) => { rod.h = digits[r] >= 5 ? 1 : 0; rod.k = digits[r] % 5; targetsFor(rod); });
    if (snap) rods.forEach((rod) => rod.beads.forEach((b) => { b.y = b.t; b.v = 0; }));
    announce();
    if (changed) frame.dispatchEvent(new CustomEvent("ac:change", { bubbles: true, detail: { value } }));
    kick();
  };

  /* ---------- physics ---------- */
  const C = 2 * ZETA * Math.sqrt(K);
  const contacts = (rod, fixed) => {
    const e = rod.beads; // e[1..4] earth, kept a bead apart and inside their ranges
    const push = (a, b) => { // b must sit at least BH below a
      if (b.y < a.y + BH) {
        if (b === fixed) { a.y = b.y - BH; a.v = Math.min(a.v, b.v); }
        else { b.y = a.y + BH; if (b.v < a.v) { const m = (a.v + b.v) / 2; a.v = m; b.v = m; } }
      }
    };
    if (fixed && fixed.i > 0) {
      for (let j = fixed.i + 1; j <= 4; j++) push(e[j - 1], e[j]);
      for (let j = fixed.i - 1; j >= 1; j--) push(e[j], e[j + 1]);
    } else {
      for (let j = 2; j <= 4; j++) push(e[j - 1], e[j]);
      for (let j = 3; j >= 1; j--) push(e[j], e[j + 1]);
    }
    for (const b of e) if (b.y < b.lo) { b.y = b.lo; if (b.v < 0) b.v = -b.v * 0.25; } else if (b.y > b.hi) { b.y = b.hi; if (b.v > 0) b.v = -b.v * 0.25; }
  };
  const step = (h) => {
    for (const rod of rods) {
      for (const b of rod.beads) {
        if (drag && drag.bead === b) continue;
        b.v += (K * (b.t - b.y) - C * b.v) * h;
        b.y += b.v * h;
      }
      contacts(rod, drag && drag.rod === rod ? drag.bead : null);
    }
  };

  const render = () => {
    for (const rod of rods) for (const b of rod.beads) b.el.style.transform = `translate(${rod.x}px, ${b.y.toFixed(2)}px)`;
  };

  const settled = () => {
    if (drag) return false;
    for (const rod of rods) for (const b of rod.beads) if (Math.abs(b.v) > 0.5 || Math.abs(b.t - b.y) > 0.3) return false;
    return true;
  };
  const setMoving = (m) => { if (m !== moving) { moving = m; if (readout) readout.textContent = m ? "3 rods · counting" : "3 rods · at rest"; } };

  /* ---------- loop: only while beads move, visible, in a visible tab ---------- */
  const frameTick = (t) => {
    raf = 0;
    if (RM) {
      for (const rod of rods) for (const b of rod.beads) if (!(drag && drag.bead === b)) { b.y = b.t; b.v = 0; }
      if (drag) contacts(drag.rod, drag.bead);
      render(); setMoving(false);
      return;
    }
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet >= 12) { for (const rod of rods) for (const b of rod.beads) { b.y = b.t; b.v = 0; } render(); setMoving(false); return; }
    setMoving(true);
    if (visible && !document.hidden) raf = requestAnimationFrame(frameTick);
  };
  function kick() {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(frameTick);
  }

  /* ---------- pointer: tap flicks a bead across, drag slides it (and shoves its neighbours) ---------- */
  const localY = (e) => e.clientY - frame.getBoundingClientRect().top;
  on(frame, "pointerdown", (e) => {
    const el = e.target.closest?.(".ac-bead");
    if (!el || e.button > 0) return;
    e.preventDefault();
    frame.focus({ preventScroll: true });
    let rod = null, bead = null;
    for (const r of rods) for (const b of r.beads) if (b.el === el) { rod = r; bead = b; }
    if (!bead) return;
    drag = { id: e.pointerId, rod, bead, y0: localY(e), by: bead.y, moved: false, lastY: bead.y, lastT: performance.now(), vy: 0 };
    try { frame.setPointerCapture(e.pointerId); } catch {}
    el.classList.add("is-drag");
    kick();
  });
  on(frame, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = localY(e) - drag.y0;
    if (Math.abs(dy) > TAP_SLOP) drag.moved = true;
    if (!drag.moved) return;
    const b = drag.bead, now = performance.now();
    b.y = clamp(drag.by + dy, b.lo, b.hi);
    const dt = Math.max(1, now - drag.lastT) / 1000;
    drag.vy = (b.y - drag.lastY) / dt; drag.lastY = b.y; drag.lastT = now;
    b.v = 0;
    contacts(drag.rod, b);
    // live colour feedback: what would count if you let go here
    const near = Math.abs(b.y - b.lo) < Math.abs(b.y - b.hi);
    const nearOn = b.i === 0 ? !near : near;
    b.el.classList.toggle("is-on", nearOn);
    kick();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const { rod, bead, moved, vy } = drag;
    bead.el.classList.remove("is-drag");
    try { frame.releasePointerCapture(drag.id); } catch {}
    drag = null;
    let h = rod.h, k = rod.k;
    if (bead.i === 0) {
      // five-bead counts when it is down against the beam; a flick's velocity carries it
      const onNow = moved ? (bead.y + vy * 0.06 > (H_UP + H_ON) / 2) : rod.h === 0;
      h = onNow ? 1 : 0;
    } else {
      const j = bead.i - 1;
      const counted = moved ? (bead.y + vy * 0.06 < (eOn(j) + eOff(j)) / 2) : !(j < rod.k);
      k = counted ? j + 1 : j;
    }
    bead.v = moved ? clamp(vy, -900, 900) : 0;
    const r = rods.indexOf(rod), digits = String(value).padStart(3, "0").split("").map(Number);
    digits[r] = h * 5 + k;
    setValue(+digits.join(""));
  };
  on(frame, "pointerup", release); on(frame, "pointercancel", release); on(frame, "lostpointercapture", release);

  on(frame, "keydown", (e) => {
    const big = e.shiftKey ? 10 : 1;
    let v = null;
    switch (e.key) {
      case "ArrowUp": case "ArrowRight": v = value + big; break;
      case "ArrowDown": case "ArrowLeft": v = value - big; break;
      case "PageUp": v = value + 100; break;
      case "PageDown": v = value - 100; break;
      case "Home": v = 0; break;
      case "End": v = max; break;
      default: return;
    }
    e.preventDefault();
    setValue(v);
  });

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });

  setValue(clamp(parseInt(frame.dataset.value, 10) || 0, 0, max), { snap: true, quietLimit: true });
  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(limitTimer);
    rodsEl.replaceChildren();
    drag = null;
  };
}
