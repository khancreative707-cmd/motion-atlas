import { clamp, reduced } from "../../js/core.js";

// Odometer Roll — a number input geared like a mechanical odometer.
// The shaft value V turns the tenths drum continuously: p₀ = (10·V) mod 10. Every higher drum is moved only by its
// transfer pinion while the drum below passes 9 → 0 (the last CARRY of its turn):
//   p_k = ⌊V / 10^(k−1)⌋ mod 10 + max(0, (p_{k−1} − (10 − 10·CARRY)) / (10·CARRY))
// so a roll-over is a cascade that all happens inside that last tenth. V itself is a flywheel: it chases its target
// through a near-critical spring (buttons/keys), or follows the hand and coasts on friction after a flick.
// Trip reset: each drum's heart cam drives it FORWARD to the next 0 on its own spring, staggered, then V = 0.

const CARRY = 0.1, MAXV = 99999.9, FRICTION = 3.4, STEP = 1 / 240;
const N = 6;                                   // drums: ×10⁴ … ×1, tenths

export default function mount(root) {
  const host = root.querySelector(".ma-odometer-roll");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const win = q("[data-od-window]"), drumsEl = q("[data-od-drums]"), readout = q("[data-od-readout]"), live = q("[data-od-live]");
  const bar = q("[data-od-bar]"), pct = q("[data-od-pct]"), resetBtn = q("[data-od-reset]");
  const adds = [...host.querySelectorAll("[data-od-add]")];
  const unit = host.dataset.unit || "km";
  const GOAL = 1500;
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  /* ---------- drums ---------- */
  const drums = [], cyls = [];
  for (let i = 0; i < N; i++) {
    const d = document.createElement("div"); d.className = "od-drum" + (i === N - 1 ? " is-tenths" : "");
    const c = document.createElement("div"); c.className = "od-cyl";
    for (let k = 0; k < 10; k++) { const s = document.createElement("span"); s.textContent = String(k); c.append(s); }
    d.append(c); drumsEl.append(d); drums.push(d); cyls.push(c);
  }
  let R = 60;
  const layout = () => {
    const h = drums[0].clientHeight || 76;
    R = (h / 2) / Math.tan(Math.PI / 10) * 0.98;
    cyls.forEach((c) => [...c.children].forEach((s, k) => { s.style.transform = `rotateX(${-k * 36}deg) translateZ(${R.toFixed(1)}px)`; }));
    render();
  };

  /* ---------- state ---------- */
  let V = clamp(parseFloat(host.dataset.value) || 0, 0, MAXV), vel = 0, T = null;
  let resetting = null;                         // per-drum positions while the heart cams act
  let drag = null, raf = 0, last = 0, acc = 0, visible = true, quiet = 0, lastSaid = null;

  const positions = (v) => {
    const p = new Array(N);
    const t = ((v * 10) % 10 + 10) % 10;
    p[N - 1] = t;
    let lower = t;
    for (let k = N - 2; k >= 0; k--) {
      const place = Math.pow(10, N - 2 - k);   // ×1, ×10, …
      const base = Math.floor(v / place + 1e-9) % 10;
      const c = Math.max(0, (lower - (10 - 10 * CARRY)) / (10 * CARRY));
      p[k] = base + c; lower = p[k];
    }
    return p;
  };
  const fmt = (v) => { const s = v.toFixed(1), [i, d] = s.split("."); return i.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "." + d; };

  const render = () => {
    const p = resetting ? resetting.map((r) => r.p) : positions(V);
    for (let i = 0; i < N; i++) {
      const pi = RM ? Math.round(p[i] * 10) / 10 : p[i];
      cyls[i].style.transform = `translateZ(${(-R).toFixed(1)}px) rotateX(${(pi * 36).toFixed(2)}deg)`;
    }
    const shown = resetting ? 0 : Math.round(V * 10) / 10;
    if (readout) readout.textContent = `${fmt(shown)} ${unit}`;
    win.setAttribute("aria-valuenow", shown.toFixed(1)); win.setAttribute("aria-valuetext", `${shown.toFixed(1)} ${unit === "km" ? "kilometres" : unit}`);
    const g = clamp(shown / GOAL, 0, 1);
    bar.style.setProperty("--od-p", (g * 100).toFixed(1) + "%");
    pct.textContent = shown >= GOAL ? "goal reached" : `${Math.floor(g * 100)}% of goal`;
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    if (resetting) {
      let all = true;
      resetting.forEach((r, i) => {
        if ((r.delay -= h) > 0) { all = false; return; }
        const k = 320, c = 2 * 0.5 * Math.sqrt(k);
        r.v += (k * (r.to - r.p) - c * r.v) * h; r.p += r.v * h;
        if (Math.abs(r.to - r.p) > 0.003 || Math.abs(r.v) > 0.05) all = false;
        void i;
      });
      if (all) { resetting = null; V = 0; vel = 0; T = null; }
      return;
    }
    if (drag) return;
    if (T !== null) {
      // long rolls run at a capped shaft speed, short ones on a near-critical spring
      const d = T - V, k = 60, c = 2 * 0.95 * Math.sqrt(k);
      vel += (k * d - c * vel) * h;
      vel = clamp(vel, -Math.max(4, Math.abs(d) * 2.6), Math.max(4, Math.abs(d) * 2.6));
      if (Math.abs(d) < 0.0005 && Math.abs(vel) < 0.002) { V = T; vel = 0; T = null; }
    } else {
      vel *= Math.exp(-FRICTION * h);
      if (Math.abs(vel) < 0.02) { vel = 0; }
    }
    V = clamp(V + vel * h, 0, MAXV);
    if ((V === 0 && vel < 0) || (V === MAXV && vel > 0)) vel = 0;
  };
  const settled = () => !drag && !resetting && T === null && vel === 0;

  const announce = () => {
    // coasting stops between tenths; let the tenths drum settle onto a figure
    const v = Math.round(V * 10) / 10;
    if (Math.abs(v - V) > 1e-6) { T = v; return false; }
    if (v !== lastSaid) {
      const first = lastSaid === null; lastSaid = v;
      if (!first) { if (live) live.textContent = `${v.toFixed(1)} ${unit}.`; host.dispatchEvent(new CustomEvent("od:change", { bubbles: true, detail: { value: v } })); }
    }
    return true;
  };

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    if (RM && !drag) {
      if (resetting) { resetting = null; V = 0; } else if (T !== null) { V = T; T = null; } vel = 0;
      render(); announce(); if (T !== null) { V = T; T = null; render(); announce(); }
      return;
    }
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 2) { if (announce()) return; quiet = 0; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  const setTarget = (v) => { if (resetting) return; T = clamp(Math.round(v * 10) / 10, 0, MAXV); kick(); };

  /* ---------- input ---------- */
  const pxPerTenth = () => (drums[0].clientHeight || 76);     // one digit per digit-height of drag
  on(win, "pointerdown", (e) => {
    if (e.button > 0 || resetting) return;
    win.focus({ preventScroll: true }); host.classList.remove("is-kbd");
    // you grab a drum: dragging it one digit-height moves that place by one (tenths drum = 0.1, hundreds = 100)
    let di = drums.findIndex((d) => { const r = d.getBoundingClientRect(); return e.clientX >= r.left - 3 && e.clientX <= r.right + 3; });
    if (di < 0) di = N - 1;
    drag = { id: e.pointerId, y: e.clientY, v0: V, ly: e.clientY, lt: performance.now(), sp: 0, place: Math.pow(10, N - 2 - di) };
    T = null; vel = 0;
    try { win.setPointerCapture(e.pointerId); } catch {}
    win.classList.add("is-drag");
    kick();
  });
  on(win, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    // dragging up rolls the drums forward, like a thumb on the tenths wheel
    V = clamp(drag.v0 + ((drag.y - e.clientY) / pxPerTenth()) * drag.place, 0, MAXV);
    const now = performance.now(), dt = Math.max(1, now - drag.lt) / 1000;
    drag.sp = drag.sp * 0.6 + (((drag.ly - e.clientY) / pxPerTenth()) * drag.place / dt) * 0.4;
    drag.ly = e.clientY; drag.lt = now;
    if (RM) render();
    kick();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    try { win.releasePointerCapture(drag.id); } catch {}
    vel = !RM && performance.now() - drag.lt < 80 ? clamp(drag.sp, -drag.place * 40, drag.place * 40) : 0;
    drag = null; win.classList.remove("is-drag");
    kick();
  };
  on(win, "pointerup", release); on(win, "pointercancel", release); on(win, "lostpointercapture", release);
  on(win, "keydown", (e) => {
    const base = T ?? V;
    let v = null;
    switch (e.key) {
      case "ArrowUp": case "ArrowRight": v = base + (e.shiftKey ? 1 : 0.1); break;
      case "ArrowDown": case "ArrowLeft": v = base - (e.shiftKey ? 1 : 0.1); break;
      case "PageUp": v = base + 10; break;
      case "PageDown": v = base - 10; break;
      case "Home": v = 0; break;
      default: return;
    }
    e.preventDefault(); host.classList.add("is-kbd");
    setTarget(v);
  });
  adds.forEach((b) => on(b, "click", () => setTarget((T ?? V) + parseFloat(b.dataset.odAdd))));
  on(resetBtn, "click", () => {
    if (resetting || (V === 0 && T === null)) return;
    T = null; vel = 0;
    const p = positions(V);
    resetting = p.map((x, i) => ({ p: x, v: 0, to: x < 0.001 ? 0 : 10, delay: (N - 1 - i) * 0.05 }));
    kick();
  });

  host.__od = { add: (n) => setTarget((T ?? V) + (+n || 0)), set: (v) => setTarget(+v || 0), value: () => V };

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(layout); ro.observe(drumsEl);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });

  layout(); announce();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    drumsEl.replaceChildren();
    host.classList.remove("is-kbd");
    delete host.__od;
  };
}
