import { clamp, reduced } from "../../js/core.js";

// Dimmer Knob Theme — knob angle θ (deg, 0..270), ω (deg/s).
//  free:   α = −c·ω − Coulomb − Kd·sin(2πθ/STEP)            (detent every 27°, 11 levels, hard stops at 0 and 270)
//  drag:   α = Kp·(θ_hand − θ) − c_p·ω − ½·Kd·sin(…)          (the notches stay under your fingers)
//  keys:   a spring to the chosen detent
//  lamp:   first-order filament, warms fast (τ ≈ 0.11 s) and cools slow (τ ≈ 0.45 s); --dk-t follows the filament.

const STEP = 27, MAX = 270, LEVELS = 10;
const NAMES = ["blackout", "night", "night", "night", "dusk", "dusk", "dusk", "day", "day", "day", "noon"];
const theme = (l, on) => (!on || l <= 3 ? "night" : l <= 6 ? "dusk" : "day");
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
const INK = hex("#171714"), PAPER = hex("#f6f4ef"), NIGHT_BG = hex("#121210"), NIGHT_FG = hex("#efede4");

export default function mount(root) {
  const host = root.querySelector(".ma-dimmer-knob-theme");
  if (!host) return () => {};
  const $ = (s) => host.querySelector(s);
  const knob = $("[data-dk-knob]"), plate = host.querySelector(".dk-plate"), scale = $("[data-dk-scale]"), levelEl = $("[data-dk-level]"), nameEl = $("[data-dk-name]");
  const metaEl = $("[data-dk-meta]"), live = $("[data-dk-live]"), conEl = $("[data-dk-contrast]"), lampEl = $("[data-dk-lamp]");
  const RM = reduced();
  const offs = []; const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  // scale: ticks + numbers + lime arc showing the level
  const pol = (deg, r) => { const a = ((deg - 135 - 90) * Math.PI) / 180; return [(Math.cos(a) * r).toFixed(2), (Math.sin(a) * r).toFixed(2)]; };
  let sv = "";
  for (let l = 0; l <= LEVELS; l++) { const [x1, y1] = pol(l * STEP, 76), [x2, y2] = pol(l * STEP, l % 5 ? 81 : 84), [nx, ny] = pol(l * STEP, 92); sv += `<line class="dk-tick" data-l="${l}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`; if (l % 5 === 0) sv += `<text class="dk-num" x="${nx}" y="${ny}">${l}</text>`; }
  sv += `<path class="dk-arc" data-dk-arc d=""/>`;
  scale.innerHTML = sv;
  const ticks = [...scale.querySelectorAll(".dk-tick")], arc = scale.querySelector("[data-dk-arc]");

  let th = 3 * STEP, om = 0, mode = "rest", tgt = th, isOn = true, lamp = (3 * STEP) / MAX, press = 0, pressV = 0;
  let raf = 0, last = 0, visible = true, drag = null, shown = -1, wasOn = true;
  const KD = 2600, C = 30;
  const level = () => clamp(Math.round(th / STEP), 0, LEVELS);

  const arcPath = (deg) => { if (deg < 0.5) return ""; const [x0, y0] = pol(0, 70), [x1, y1] = pol(deg, 70); return `M${x0} ${y0} A70 70 0 ${deg > 180 ? 1 : 0} 1 ${x1} ${y1}`; };
  const render = () => {
    knob.style.setProperty("--dk-a", `${(th - 135).toFixed(2)}deg`);
    knob.style.setProperty("--dk-s", (1 - press * 0.06).toFixed(4));
    const f = clamp((lamp - 0.3) / 0.22, 0, 1), fs = f * f * (3 - 2 * f); host.style.setProperty("--dk-t", lamp.toFixed(4)); host.style.setProperty("--dk-f", fs.toFixed(4)); host.style.setProperty("--dk-lamp", lamp.toFixed(4));
    arc.setAttribute("d", isOn ? arcPath(th) : "");
    const l = level();
    if (l !== shown || shown === -2) {
      shown = l; ticks.forEach((t, i) => t.classList.toggle("on", isOn && i <= l));
      levelEl.textContent = isOn ? String(l).padStart(2, "0") : "off"; nameEl.textContent = isOn ? NAMES[l] : "switched off";
      knob.setAttribute("aria-valuenow", String(l)); knob.setAttribute("aria-valuetext", isOn ? `Level ${l}, ${NAMES[l]}` : `Off (level ${l} remembered)`);
      metaEl.textContent = isOn ? `level ${String(l).padStart(2, "0")} · ${theme(l, true)}` : "switched off";
    }
    const mix = (a, b, t) => a.map((v, i) => v * t + b[i] * (1 - t));
    const bg = lum(mix(PAPER, NIGHT_BG, lamp)), fg = lum(mix(INK, NIGHT_FG, fs));
    conEl.textContent = `${((Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05)).toFixed(1)}:1`;
    lampEl.textContent = `${Math.round(lamp * 100)}%`;
  };
  let lastSent = "3|1";
  const emit = () => {
    const l = level(), key = `${l}|${isOn ? 1 : 0}`; if (key === lastSent) return; lastSent = key;
    live.textContent = isOn ? `Level ${l}, ${NAMES[l]}.` : "Lights off.";
    host.dispatchEvent(new CustomEvent("dk:change", { bubbles: true, detail: { level: l, on: isOn, theme: theme(l, isOn) } }));
  };

  const step = (h) => {
    let a;
    const det = -KD * Math.sin((2 * Math.PI * th) / STEP);
    if (drag) a = 520 * (drag.hand - th) - 2 * Math.sqrt(520) * 0.8 * om + det * 0.45;
    else if (mode === "key") a = 320 * (tgt - th) - 2 * Math.sqrt(320) * 0.72 * om;
    else a = -C * om - (Math.abs(om) > 1 ? Math.sign(om) * 60 : 0) + det;
    om += a * h; th += om * h;
    if (th < 0) { th = 0; if (om < 0) om = -om * 0.3; }
    if (th > MAX) { th = MAX; if (om > 0) om = -om * 0.3; }
    const b = isOn ? th / MAX : 0, tau = b > lamp ? 0.11 : 0.45;
    lamp += (b - lamp) * (1 - Math.exp(-h / tau));
    pressV += (-900 * press - 2 * 30 * 0.7 * pressV) * h; press += pressV * h;
  };
  const tick = (now) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016); last = now;
    for (let k = 0; k < 4; k++) step(dt / 4);
    if (mode === "key" && Math.abs(tgt - th) < 0.3 && Math.abs(om) < 4) mode = "free";
    render();
    const near = Math.abs(th - Math.round(th / STEP) * STEP) < 0.25, b = isOn ? th / MAX : 0;
    const still = !drag && Math.abs(om) < 1.5 && near && Math.abs(lamp - b) < 0.002 && Math.abs(press) < 0.002 && Math.abs(pressV) < 0.05;
    if (still) { th = Math.round(th / STEP) * STEP; om = 0; lamp = b; press = pressV = 0; mode = "rest"; render(); emit(); last = 0; return; }
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); };
  const snapRM = () => { th = Math.round(th / STEP) * STEP; om = 0; lamp = isOn ? th / MAX : 0; press = 0; shown = -2; render(); emit(); };

  const goLevel = (l) => {
    l = clamp(l, 0, LEVELS); if (!isOn) { isOn = true; shown = -2; }
    tgt = l * STEP; if (RM) { th = tgt; snapRM(); return; } mode = "key"; wake();
  };
  const toggle = () => {
    isOn = !isOn; shown = -2;
    if (RM) { snapRM(); return; }
    pressV = 9; wake();
  };

  // pointer: angle about the knob centre, unwrapped
  const ang = (e) => { const r = knob.getBoundingClientRect(); return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI; };
  on(plate, "pointerdown", (e) => {
    if (e.button > 0) return; const a = ang(e); knob.focus({ preventScroll: true });
    wasOn = isOn; drag = { id: e.pointerId, raw: a, hand: th, moved: 0, t0: performance.now() }; knob.classList.add("is-grab");
    try { plate.setPointerCapture(e.pointerId); } catch (_) {}
    if (!isOn) { isOn = true; shown = -2; }
    wake();
  });
  on(plate, "pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return; const a = ang(e);
    let d = a - drag.raw; if (d > 180) d -= 360; if (d < -180) d += 360; drag.raw = a; drag.moved += Math.abs(d);
    drag.hand = clamp(drag.hand + d, -12, MAX + 12);
    if (RM) { th = clamp(drag.hand, 0, MAX); lamp = th / MAX; render(); return; }
    wake();
  });
  const up = (e) => {
    if (!drag || drag.id !== e.pointerId) return; const tap = drag.moved < 3 && performance.now() - drag.t0 < 300; drag = null; knob.classList.remove("is-grab");
    if (tap) { if (wasOn) toggle(); else { shown = -2; if (RM) snapRM(); else { pressV = 9; wake(); } } return; }
    if (RM) { snapRM(); return; } mode = "free"; wake();
  };
  on(plate, "pointerup", up); on(plate, "pointercancel", up);
  on(plate, "wheel", (e) => {
    e.preventDefault(); if (!isOn) { isOn = true; shown = -2; }
    if (RM) { th = clamp(th + (e.deltaY < 0 ? STEP : -STEP), 0, MAX); snapRM(); return; }
    const l0 = mode === "key" ? Math.round(tgt / STEP) : level(); goLevel(l0 + (e.deltaY < 0 ? 1 : -1));
  }, { passive: false });
  on(knob, "keydown", (e) => {
    const l = mode === "key" ? Math.round(tgt / STEP) : level();
    const m = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 3, PageDown: -3 }[e.key];
    if (m) { e.preventDefault(); goLevel(l + m); }
    else if (e.key === "Home") { e.preventDefault(); goLevel(0); }
    else if (e.key === "End") { e.preventDefault(); goLevel(LEVELS); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
  });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && mode !== "rest") wake(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && mode !== "rest") wake(); });
  render();
  return () => { offs.forEach((f) => f()); io.disconnect(); cancelAnimationFrame(raf); raf = 0; scale.innerHTML = ""; host.style.removeProperty("--dk-t"); host.style.removeProperty("--dk-lamp"); host.style.removeProperty("--dk-f"); };
}
