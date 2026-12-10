import { clamp, reduced } from "../../js/core.js";

// Barometer Theme — a theme switch read off an aneroid barometer.
// The true pressure P drifts toward the chosen forecast (first-order, τ = DRIFT). The needle n is a mass on the
// capsule's spring, n'' = K(P − n) − C·n', with Coulomb pivot friction: while stuck it stays put until the spring
// force beats STATIC, and once moving it is dragged by KINETIC — so a slowly changing P makes the needle advance in
// little stick-slip jerks and often stop short. Tapping the glass removes friction for a moment and gives it a kick,
// so it jumps true with an overshoot, exactly the habit sailors have. The theme follows the zone the NEEDLE reads.

const MIN = 950, MAX = 1060, A0 = -135, SPAN = 270;
const K = 60, C = 2 * 0.32 * Math.sqrt(60), STATIC = 3.2, KINETIC = 1.6, DRIFT = 1.1, STEP = 1 / 240;
const ZONES = [[950, 975, "Stormy", "ink"], [975, 1000, "Rain", "ink"], [1000, 1020, "Change", "dusk"], [1020, 1040, "Fair", "paper"], [1040, 1060, "Very dry", "paper"]];
const THEME_WORD = { ink: "ink", dusk: "dusk", paper: "paper" };
const GREET = { ink: "evening", dusk: "afternoon", paper: "morning" };
const NS = "http://www.w3.org/2000/svg";
const angOf = (p) => A0 + ((p - MIN) / (MAX - MIN)) * SPAN;
const zoneOf = (p) => ZONES.findIndex((z) => p < z[1]) < 0 ? ZONES.length - 1 : ZONES.findIndex((z) => p < z[1]);
const pol = (r, a) => { const t = (a * Math.PI) / 180; return [r * Math.sin(t), -r * Math.cos(t)]; };
const f2 = (n) => n.toFixed(2);

export default function mount(root) {
  const host = root.querySelector(".ma-barometer-forecast");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const dial = q("[data-bf-dial]"), defs = q("[data-bf-defs]"), face = q("[data-bf-face]"), cell = q("[data-bf-cell]");
  const needle = q("[data-bf-needle]"), setHand = q("[data-bf-set]"), glass = q("[data-bf-glass]");
  const zoneEl = q("[data-bf-zone]"), themeEl = q("[data-bf-theme]"), trendEl = q("[data-bf-trend]"), arrowEl = q("[data-bf-arrow]"), readout = q("[data-bf-readout]");
  const preview = q("[data-bf-preview]"), greet = q("[data-bf-greet]"), live = q("[data-bf-live]");
  const picks = [...host.querySelectorAll("[data-bf-pick]")];
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };

  /* ---------- face, once ---------- */
  const uid = "bf" + Math.random().toString(36).slice(2, 8);
  const brass = mk("linearGradient", { id: uid + "-brass", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
  [["0", "#e9d29b"], [".35", "#a8823c"], [".6", "#6b4f1f"], [".85", "#c9a55e"], ["1", "#7d5d26"]].forEach(([o, c]) => mk("stop", { offset: o, "stop-color": c }, brass));
  const paper = mk("radialGradient", { id: uid + "-paper", cx: "50%", cy: "42%", r: "62%" }, defs);
  [["0", "#fbf8ef"], [".8", "#efe8d4"], ["1", "#d8cfb4"]].forEach(([o, c]) => mk("stop", { offset: o, "stop-color": c }, paper));
  mk("circle", { r: 110, fill: `url(#${uid}-brass)` }, face);
  mk("circle", { r: 103, fill: "none", stroke: "oklch(0 0 0 / .35)", "stroke-width": 1.2 }, face);
  mk("circle", { r: 100.5, fill: `url(#${uid}-paper)` }, face);
  const bands = ZONES.map(([a, b]) => {
    const [x0, y0] = pol(91, angOf(a) + 0.8), [x1, y1] = pol(91, angOf(b) - 0.8);
    return mk("path", { d: `M${f2(x0)} ${f2(y0)}A91 91 0 0 1 ${f2(x1)} ${f2(y1)}`, class: "bf-zoneband" }, face);
  });
  for (let p = MIN; p <= MAX; p++) {
    const a = angOf(p), big = p % 10 === 0, mid = p % 5 === 0;
    const [x0, y0] = pol(87, a), [x1, y1] = pol(big ? 78 : mid ? 81 : 83.5, a);
    mk("line", { x1: f2(x0), y1: f2(y0), x2: f2(x1), y2: f2(y1), class: "bf-tick" + (big ? " is-10" : mid ? " is-5" : "") }, face);
    if (big) { const [tx, ty] = pol(71, a); mk("text", { x: f2(tx), y: f2(ty + 2.3), "text-anchor": "middle", class: "bf-num", transform: `rotate(${f2(a)} ${f2(tx)} ${f2(ty)})` }, face).textContent = String(p); }
  }
  const words = ZONES.map(([a, b, w]) => {
    const am = angOf((a + b) / 2), [tx, ty] = pol(54, am);
    const t = mk("text", { x: f2(tx), y: f2(ty + 3.5), "text-anchor": "middle", class: "bf-word", transform: `rotate(${f2(am)} ${f2(tx)} ${f2(ty)})` }, face);
    t.textContent = w; return t;
  });
  mk("text", { x: 0, y: 44, "text-anchor": "middle", class: "bf-maker" }, face).textContent = "ATLAS · ANEROID · HPA";
  [10, 15, 20, 25, 30].forEach((r) => mk("circle", { r }, cell));

  /* ---------- state ---------- */
  const p0 = clamp(parseFloat(host.dataset.pressure) || 1031, MIN, MAX);
  let PT = p0, P = p0, n = p0, v = 0, stuck = true, free = 0, set = p0, setT = p0;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, drag = null, stuckFor = 0, knocked = false;
  let shownZone = -1, shownTheme = "", wobble = 0, wob = 0, lastTrend = "";

  const say = (t) => { if (live) live.textContent = t; };

  const knock = (auto) => {
    if (RM) { n = P; v = 0; return; }
    free = 0.55; stuck = false;
    v += (P >= n ? 1 : -1) * (2.5 + Math.min(4, Math.abs(P - n) * 0.8));
    wobble = auto ? 0.6 : 1;
    host.classList.remove("is-stuck");
    kick();
  };

  const render = () => {
    needle.setAttribute("transform", `rotate(${f2(angOf(n))})`);
    setHand.setAttribute("transform", `rotate(${f2(angOf(set))})`);
    const s = 1 - (P - 1005) * 0.0016;
    cell.setAttribute("transform", `scale(${s.toFixed(4)})`);
    glass.style.transform = wob ? `translate(${(wob * 1.6).toFixed(2)}px, ${(wob * 0.6).toFixed(2)}px)` : "";
    const z = zoneOf(n);
    if (z !== shownZone) {
      if (shownZone >= 0) { bands[shownZone].classList.remove("is-on"); }
      shownZone = z; bands[z].classList.add("is-on");
      zoneEl.textContent = ZONES[z][2];
    }
    const theme = ZONES[z][3];
    if (theme !== shownTheme) {
      const first = !shownTheme; shownTheme = theme;
      themeEl.textContent = THEME_WORD[theme];
      preview.classList.remove("is-ink", "is-dusk", "is-paper"); preview.classList.add("is-" + theme);
      greet.textContent = GREET[theme];
      if (!first) { say(`${ZONES[z][2]}: ${theme} theme.`); host.dispatchEvent(new CustomEvent("bf:theme", { bubbles: true, detail: { theme, pressure: Math.round(n), zone: ZONES[z][2] } })); }
    }
    const tr = P > set + 1.5 ? "rising" : P < set - 1.5 ? "falling" : "steady";
    if (tr !== lastTrend) {
      lastTrend = tr;
      arrowEl.textContent = tr === "rising" ? "↗" : tr === "falling" ? "↘" : "→";
      trendEl.textContent = tr === "steady" ? "steady since you last looked" : `${tr} since you last looked`;
    }
    if (readout) readout.textContent = `${Math.round(n)} hPa · ${tr}`;
    const val = Math.round(PT);
    dial.setAttribute("aria-valuenow", String(val));
    dial.setAttribute("aria-valuetext", `${val} hectopascals, ${ZONES[zoneOf(PT)][2].toLowerCase()}, ${ZONES[zoneOf(PT)][3]} theme`);
    const pz = zoneOf(PT), pick = pz <= 1 ? 0 : pz === 2 ? 1 : 2;
    picks.forEach((b, i) => { const sel = i === pick; if ((b.getAttribute("aria-checked") === "true") !== sel) { b.setAttribute("aria-checked", String(sel)); b.tabIndex = sel ? 0 : -1; } });
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    P += (PT - P) * (1 - Math.exp(-h / (drag ? 0.25 : DRIFT)));
    set += (setT - set) * (1 - Math.exp(-h / 0.5));
    if (wobble > 0) { wobble = Math.max(0, wobble - h * 4); wob = Math.sin(wobble * 40) * wobble; } else wob = 0;
    if (RM) { P = PT; n = P; v = 0; set = setT; stuck = true; return; }
    const F = K * (P - n);
    if (free > 0) { free -= h; v += (F - C * v) * h; n += v * h; return; }
    if (stuck) {
      if (Math.abs(F) > K * STATIC) { stuck = false; } else { v = 0; return; }
    }
    const fr = K * KINETIC * Math.sign(v || F);
    const nv = v + (F - C * v - fr) * h;
    if (v !== 0 && Math.sign(nv) !== Math.sign(v) && Math.abs(F) <= K * STATIC) { v = 0; stuck = true; return; }
    v = nv; n += v * h;
    n = clamp(n, MIN - 2, MAX + 2);
  };
  const atRest = () => !drag && Math.abs(PT - P) < 0.05 && Math.abs(setT - set) < 0.05 && wobble <= 0 && free <= 0 && (stuck || RM) && (RM || knocked || zoneOf(n) === zoneOf(P));

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    // stuck short of the truth: hint, and knock it ourselves if it's showing the wrong weather
    const short = stuck && Math.abs(PT - P) < 0.3 && Math.abs(n - P) > 0.6 && !RM;
    if (short) { stuckFor += dt; if (stuckFor > 0.9 && zoneOf(n) !== zoneOf(P) && !knocked) { knocked = true; knock(true); } }
    else stuckFor = 0;
    host.classList.toggle("is-stuck", short && zoneOf(n) === zoneOf(P));
    render();
    quiet = atRest() ? quiet + 1 : 0;
    if (quiet > 4) { P = PT; set = setT; render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  function kick() {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  }

  const forecast = (p, mark = true) => {
    p = clamp(p, MIN, MAX);
    if (mark && Math.abs(p - PT) > 0.5) setT = n;       // the brass hand marks where you were
    PT = p; knocked = false;
    kick();
  };

  /* ---------- input ---------- */
  picks.forEach((b, i) => {
    on(b, "click", () => forecast(parseFloat(b.dataset.bfPick)));
    on(b, "keydown", (e) => {
      const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!d) return; e.preventDefault();
      const nb = picks[(i + d + picks.length) % picks.length]; nb.focus(); forecast(parseFloat(nb.dataset.bfPick));
    });
  });
  const pAt = (e) => {
    const r = dial.getBoundingClientRect();
    const a = (Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI;
    return MIN + ((clamp(a, A0, A0 + SPAN) - A0) / SPAN) * (MAX - MIN);
  };
  on(dial, "pointerdown", (e) => {
    if (e.button > 0) return;
    host.classList.remove("is-kbd");
    const r = dial.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    // near the centre (the glass) is a tap; out on the scale is a drag of the forecast
    if (Math.hypot(dx, dy) < r.width * 0.3) { knock(false); return; }
    drag = { id: e.pointerId };
    setT = n;
    try { dial.setPointerCapture(e.pointerId); } catch {}
    forecast(pAt(e), false);
  });
  on(dial, "pointermove", (e) => { if (drag && e.pointerId === drag.id) forecast(pAt(e), false); });
  const release = (e) => { if (!drag || (e && e.pointerId !== drag.id)) return; try { dial.releasePointerCapture(drag.id); } catch {} drag = null; kick(); };
  on(dial, "pointerup", release); on(dial, "pointercancel", release); on(dial, "lostpointercapture", release);
  on(dial, "keydown", (e) => {
    let p = null;
    const z = zoneOf(PT);
    switch (e.key) {
      case "ArrowRight": case "ArrowUp": p = PT + (e.shiftKey ? 10 : 1); break;
      case "ArrowLeft": case "ArrowDown": p = PT - (e.shiftKey ? 10 : 1); break;
      case "PageUp": p = (ZONES[Math.min(ZONES.length - 1, z + 1)][0] + ZONES[Math.min(ZONES.length - 1, z + 1)][1]) / 2; break;
      case "PageDown": p = (ZONES[Math.max(0, z - 1)][0] + ZONES[Math.max(0, z - 1)][1]) / 2; break;
      case "Home": p = MIN; break;
      case "End": p = MAX; break;
      case "Enter": case " ": e.preventDefault(); host.classList.add("is-kbd"); knock(false); return;
      default: return;
    }
    e.preventDefault(); host.classList.add("is-kbd");
    forecast(Math.round(p));
    // keys should land: a tap follows the drift so keyboard users get the exact reading
    knocked = false;
  });

  host.__bf = { set: (p) => forecast(+p), tap: () => knock(false) };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !atRest()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !atRest()) kick(); });

  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    face.replaceChildren(); defs.replaceChildren(); cell.replaceChildren();
    host.classList.remove("is-kbd", "is-stuck");
    delete host.__bf;
  };
}
