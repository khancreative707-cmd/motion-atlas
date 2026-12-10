import { clamp, reduced } from "../../js/core.js";

// Thermometer Progress — a goal meter that is a real liquid-in-glass thermometer. The value you set is the heat;
// the liquid answers through thermal lag (a first-order heat stage, fast to warm and slow to cool) driving an
// under-damped column, so a burst of progress runs a little hot and settles back, while a drop cools down slowly.
// The meniscus is concave for alcohol (convex for mercury) and flattens as the column advances / deepens as it
// recedes (contact-angle hysteresis); the bulb glows while heat flows in, and a glint runs up the glass at the goal.
// One canvas (DPR ≤ 1.5); the loop runs only while something is still moving, and pauses offscreen / hidden.

const VMAX = 1.1;            // the scale runs 10% past the goal
const TAU_HEAT = 0.1;        // s, lag while warming
const TAU_COOL = 1.3;        // s, lag while cooling
const K = 20;                // column stiffness (1/s²): sets how slowly the liquid answers
const ZETA_UP = 0.45, ZETA_DOWN = 1.15; // warming rings a little (runs hot), cooling creeps
const STEP = 1 / 120;
const MARKS = [0, 0.25, 0.5, 0.75, 1];

export default function mount(root) {
  const host = root.querySelector(".ma-thermometer-progress");
  if (!host) return () => {};
  const card = host.querySelector("[data-tp]");
  const tube = host.querySelector(".tp-tube");
  const canvas = host.querySelector(".tp-canvas");
  const scaleEl = host.querySelector("[data-tp-scale]");
  const amountEl = host.querySelector("[data-tp-amount]");
  const goalEl = host.querySelector("[data-tp-goal]");
  const pctEl = host.querySelector("[data-tp-pct]");
  const stateEl = host.querySelector("[data-tp-state]");
  const readout = host.querySelector("[data-tp-readout]");
  const live = host.querySelector("[data-tp-live]");
  const heatBtn = host.querySelector("[data-tp-heat]");
  const coolBtn = host.querySelector("[data-tp-cool]");
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  const goal = Math.max(1, parseFloat(card.dataset.goal) || 100000);
  const cur = card.dataset.currency ?? "₹";
  const locale = card.dataset.locale || undefined;
  const mercury = card.dataset.liquid === "mercury";
  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  let cf;
  try { cf = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }); } catch { cf = nf; }
  const money = (v) => cur + nf.format(Math.round((v * goal) / 100) * 100);

  let T = clamp(parseFloat(card.dataset.value) || 0, 0, VMAX);   // the truth (the heat you put in)
  let q = RM ? T : 0, L = RM ? T : 0, Lv = 0, H = 0;               // lagged heat, column level, its velocity, bulb glow
  let holding = false, holdT = 0, sweep = -1, wasGoal = T >= 1;
  let drag = null, raf = 0, last = 0, acc = 0, visible = true, alive = true;
  let cw = 0, ch = 0, dpr = 1, g = null, colors = { fg: "#f2f1ea", line: "#2a2a26" };
  let lastAnnounced = Math.floor(T * 4), shown = { amount: "", pct: "", state: "", reading: "" };

  /* ---------- geometry + colours ---------- */
  const readColors = () => {
    const cs = getComputedStyle(host);
    colors = { fg: cs.getPropertyValue("--ma-fg").trim() || "#f2f1ea", line: cs.getPropertyValue("--ma-border-strong").trim() || "#3a3a35" };
  };
  const layout = () => {
    cw = tube.clientWidth; ch = tube.clientHeight;
    if (!cw || !ch) return;
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    const s = cw / 132;
    const cx = cw * 0.5, tr = 15 * s, bore = 5.5 * s, br = 25 * s;
    const bulbCy = ch - br - 30 * s, capY = 14 * s + tr;
    const joinY = bulbCy - Math.sqrt(br * br - tr * tr);
    const y0 = bulbCy - br - 8 * s, y1 = capY + 10 * s;
    g = { s, cx, tr, bore, br, bulbCy, capY, joinY, y0, y1, yOf: (v) => y0 - (v / VMAX) * (y0 - y1) };
    // DOM labels, aligned to the drawn graduations
    scaleEl.replaceChildren(...MARKS.map((m) => {
      const el = document.createElement("span");
      el.textContent = m === 1 ? cur + cf.format(goal) : m === 0 ? "0" : cur + cf.format(goal * m);
      if (m === 1) el.className = "is-goal";
      el.style.top = `${((g.yOf(m) / ch) * 100).toFixed(2)}%`;
      return el;
    }));
    draw();
  };

  /* ---------- drawing ---------- */
  const tubePath = (c, inset = 0) => {
    const { cx, tr, br, bulbCy, capY } = g;
    const t = tr - inset, b = br - inset;
    const jy = bulbCy - Math.sqrt(b * b - t * t);
    const aR = Math.atan2(jy - bulbCy, t), aL = Math.atan2(jy - bulbCy, -t);
    c.beginPath();
    c.moveTo(cx - t, jy); c.lineTo(cx - t, capY);
    c.arc(cx, capY, t, Math.PI, 0);
    c.lineTo(cx + t, jy);
    c.arc(cx, bulbCy, b, aR, aL + Math.PI * 2);
    c.closePath();
  };

  const draw = () => {
    if (!g || !ctx) return;
    const c = ctx, { s, cx, tr, bore, br, bulbCy, capY, y0, y1, yOf } = g;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, cw, ch);
    const lime = mercury ? "#cfd3d6" : "#d0ff41";

    // bulb glow (heat flowing in)
    const glow = clamp(H, 0, 1);
    if (glow > 0.01) {
      const rg = c.createRadialGradient(cx, bulbCy, br * 0.4, cx, bulbCy, br * 2.4);
      rg.addColorStop(0, mercury ? `rgba(255,255,255,${0.35 * glow})` : `rgba(208,255,65,${0.5 * glow})`);
      rg.addColorStop(1, "rgba(208,255,65,0)");
      c.fillStyle = rg; c.fillRect(0, 0, cw, ch);
    }

    // graduations, printed beside the glass
    const xr = cx - tr - 5 * s;
    c.strokeStyle = colors.fg;
    for (let p = 0; p <= Math.round(VMAX * 100); p += 5) {
      const y = Math.round(yOf(p / 100)) + 0.5, major = p % 25 === 0, isGoal = p === 100;
      c.globalAlpha = isGoal ? 1 : major ? 0.75 : 0.35;
      c.strokeStyle = colors.fg;
      c.lineWidth = isGoal ? 2 : 1;
      c.beginPath(); c.moveTo(xr - (isGoal ? 18 : major ? 12 : 6) * s, y); c.lineTo(xr, y); c.stroke();
    }
    c.globalAlpha = 1;

    // glass body
    tubePath(c);
    c.fillStyle = colors.fg; c.globalAlpha = 0.045; c.fill();
    c.globalAlpha = 0.5; c.strokeStyle = colors.fg; c.lineWidth = 1; c.stroke();
    c.globalAlpha = 1;
    // the empty capillary
    c.fillStyle = colors.fg; c.globalAlpha = 0.09;
    c.fillRect(cx - bore, capY - tr * 0.3, bore * 2, bulbCy - capY);
    c.globalAlpha = 1;

    // liquid: bulb + column with a meniscus
    const ly = yOf(clamp(L, 0, VMAX + 0.02));
    const vel = clamp(Lv * 6, -1, 1);
    const m0 = (mercury ? -3.2 : 4.2) * s;
    const m = m0 * (1 - 0.55 * vel);             // advancing flattens, receding deepens
    const lg = c.createLinearGradient(cx - bore, 0, cx + bore, 0);
    if (mercury) { lg.addColorStop(0, "#6b7075"); lg.addColorStop(0.45, "#f4f6f7"); lg.addColorStop(1, "#5a5f63"); }
    else { lg.addColorStop(0, "#86a81a"); lg.addColorStop(0.42, "#e9ff9a"); lg.addColorStop(0.6, "#d0ff41"); lg.addColorStop(1, "#7a9a12"); }
    c.fillStyle = lg;
    c.beginPath();
    c.moveTo(cx - bore, bulbCy);
    c.lineTo(cx - bore, ly - m);
    c.quadraticCurveTo(cx, ly + m, cx + bore, ly - m);
    c.lineTo(cx + bore, bulbCy);
    c.closePath(); c.fill();
    // meniscus catch-light
    c.strokeStyle = "rgba(255,255,255,.7)"; c.lineWidth = 1;
    c.beginPath(); c.moveTo(cx - bore + 0.5, ly - m); c.quadraticCurveTo(cx, ly + m, cx + bore - 0.5, ly - m); c.stroke();
    // bulb reservoir
    const bg = c.createRadialGradient(cx - br * 0.35, bulbCy - br * 0.35, br * 0.1, cx, bulbCy, br);
    if (mercury) { bg.addColorStop(0, "#ffffff"); bg.addColorStop(0.5, "#b9bec2"); bg.addColorStop(1, "#4d5256"); }
    else { bg.addColorStop(0, `rgba(240,255,190,1)`); bg.addColorStop(0.5, lime); bg.addColorStop(1, "#6f8c10"); }
    c.fillStyle = bg;
    c.beginPath(); c.arc(cx, bulbCy, br - 4 * s, 0, Math.PI * 2); c.fill();
    if (glow > 0.01 && !mercury) { c.fillStyle = `rgba(255,255,230,${0.35 * glow})`; c.fill(); }

    // glass glints (fixed light from the upper left) + the goal sweep
    c.save(); tubePath(c, 1); c.clip();
    let hg = c.createLinearGradient(0, capY, 0, bulbCy);
    hg.addColorStop(0, "rgba(255,255,255,.55)"); hg.addColorStop(0.7, "rgba(255,255,255,.18)"); hg.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = hg; c.fillRect(cx - tr + 3.5 * s, capY - tr * 0.4, 2.2 * s, bulbCy - capY - br * 0.6);
    c.globalAlpha = 0.35; c.fillRect(cx + tr - 5 * s, capY + tr, 1.2 * s, (bulbCy - capY) * 0.6);
    c.globalAlpha = 1;
    if (sweep >= 0) {
      const sy = y0 + (y1 - y0 - 60 * s) * sweep;
      hg = c.createLinearGradient(0, sy + 40 * s, 0, sy - 40 * s);
      hg.addColorStop(0, "rgba(255,255,255,0)"); hg.addColorStop(0.5, `rgba(255,255,255,${0.55 * Math.sin(Math.PI * sweep)})`); hg.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = hg; c.fillRect(cx - tr, sy - 40 * s, tr * 2, 80 * s);
    }
    c.restore();
    c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = 1.6 * s;
    c.beginPath(); c.arc(cx, bulbCy, br - 3 * s, Math.PI * 1.08, Math.PI * 1.42); c.stroke();
  };

  /* ---------- text + aria ---------- */
  const paintText = () => {
    const amount = money(T), pct = `${Math.round(T * 100)}%`;
    const state = T >= 1 ? "goal met" : holding ? "heating up" : Math.abs(L - T) > 0.006 ? (L > T ? "cooling down" : "warming up") : `${money(Math.max(0, 1 - T))} to go`;
    const reading = `reading ${String(Math.round(clamp(L, 0, 2) * 100)).padStart(2, "0")}%`;
    if (amount !== shown.amount) {
      amountEl.textContent = amount;
      tube.setAttribute("aria-valuenow", String(Math.round(T * 100)));
      tube.setAttribute("aria-valuetext", `${amount} raised, ${pct} of the goal`);
    }
    if (pct !== shown.pct) pctEl.textContent = `${pct} of goal`;
    if (state !== shown.state) stateEl.textContent = state;
    if (reading !== shown.reading && readout) readout.textContent = reading;
    shown = { amount, pct, state, reading };
    host.classList.toggle("is-goal", T >= 1);
  };
  const announce = () => {
    const band = Math.min(4, Math.floor(T * 4 + 1e-6));
    if (band > lastAnnounced && live) {
      live.textContent = band >= 4 ? `Goal met: ${money(T)} raised.` : `${band * 25}% of the goal: ${money(T)} raised.`;
    }
    lastAnnounced = band;
    if (T >= 1 && !wasGoal) { if (!RM) sweep = 0; host.dispatchEvent(new CustomEvent("tp:goal", { bubbles: true, detail: { value: T } })); }
    wasGoal = T >= 1;
  };
  const changed = () => host.dispatchEvent(new CustomEvent("tp:change", { bubbles: true, detail: { value: T, amount: Math.round(T * goal) } }));

  const setT = (v, quiet) => {
    T = clamp(v, 0, VMAX);
    if (RM) { q = L = T; Lv = 0; }
    announce(); paintText();
    if (!quiet) changed();
    kick();
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    if (holding) {
      holdT += h;
      T = clamp(T + (0.05 + Math.min(0.2, holdT * 0.09)) * h, 0, VMAX); // donations pour in faster the longer you hold
      announce();
    }
    if (RM) { q = L = T; Lv = 0; H = 0; return; }
    q += (T - q) * (1 - Math.exp(-h / (T >= q ? TAU_HEAT : TAU_COOL)));
    const zeta = T >= q - 1e-4 ? ZETA_UP : ZETA_DOWN;   // heat still flowing in vs. the source gone cold
    Lv += (K * (q - L) - 2 * zeta * Math.sqrt(K) * Lv) * h;
    L += Lv * h;
    const heatIn = (holding ? 1 : 0) + clamp((T - q) * 6, 0, 0.8);
    H += (heatIn - H) * (1 - Math.exp(-h / (heatIn > H ? 0.25 : 0.9)));
    if (sweep >= 0) { sweep += h / 1.1; if (sweep >= 1) sweep = -1; }
  };
  const settled = () => !holding && !drag && sweep < 0 && Math.abs(T - q) < 0.0015 && Math.abs(q - L) < 0.0015 && Math.abs(Lv) < 0.003 && H < 0.01;

  const tick = (t) => {
    raf = 0;
    if (!alive) return;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    if (settled()) { q = L = T; Lv = 0; H = 0; draw(); paintText(); return; }
    draw(); paintText();
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (raf || !visible || document.hidden || !alive) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  /* ---------- hold to heat ---------- */
  const startHold = () => { if (holding) return; holding = true; holdT = 0; heatBtn.classList.add("is-held"); kick(); };
  const endHold = () => {
    if (!holding) return;
    holding = false; heatBtn.classList.remove("is-held");
    if (live && T < 1) live.textContent = `${money(T)} raised, ${Math.round(T * 100)}% of the goal.`;
    changed(); kick();
  };
  on(heatBtn, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    try { heatBtn.setPointerCapture(e.pointerId); } catch {}
    heatBtn.focus({ preventScroll: true, focusVisible: false });
    startHold();
  });
  on(heatBtn, "pointerup", endHold); on(heatBtn, "pointercancel", endHold); on(heatBtn, "lostpointercapture", endHold);
  on(heatBtn, "contextmenu", (e) => e.preventDefault());
  on(heatBtn, "keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) startHold(); } });
  on(heatBtn, "keyup", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); endHold(); } });
  on(heatBtn, "blur", endHold);
  on(coolBtn, "click", () => setT(Math.round((T - 0.1) * 1000) / 1000));

  /* ---------- the tube is the slider ---------- */
  const valueAt = (e) => {
    const r = tube.getBoundingClientRect();
    const y = ((e.clientY - r.top) / r.height) * ch;
    return clamp((g.y0 - y) / (g.y0 - g.y1) * VMAX, 0, VMAX);
  };
  on(tube, "pointerdown", (e) => {
    if (e.button > 0 || !g) return;
    tube.focus({ preventScroll: true, focusVisible: false });
    drag = { id: e.pointerId };
    try { tube.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
    setT(valueAt(e), true);
  });
  on(tube, "pointermove", (e) => { if (drag && e.pointerId === drag.id) setT(valueAt(e), true); });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    try { tube.releasePointerCapture(drag.id); } catch {}
    drag = null; changed(); kick();
  };
  on(tube, "pointerup", release); on(tube, "pointercancel", release); on(tube, "lostpointercapture", release);
  on(tube, "keydown", (e) => {
    let v = null;
    switch (e.key) {
      case "ArrowUp": case "ArrowRight": v = T + (e.shiftKey ? 0.1 : 0.01); break;
      case "ArrowDown": case "ArrowLeft": v = T - (e.shiftKey ? 0.1 : 0.01); break;
      case "PageUp": v = T + 0.1; break;
      case "PageDown": v = T - 0.1; break;
      case "Home": v = 0; break;
      case "End": v = 1; break;
      default: return;
    }
    e.preventDefault();
    setT(Math.round(v * 100) / 100);
  });
  // programmatic: host.dispatchEvent(new CustomEvent("tp:set", { detail: { value: 0.8 } }))
  on(host, "tp:set", (e) => { const v = parseFloat(e.detail && e.detail.value); if (Number.isFinite(v)) setT(v, true); });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(() => { if (tube.clientWidth !== cw || tube.clientHeight !== ch) layout(); });
  ro.observe(tube);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) endHold(); else if (!settled()) kick(); });
  const mo = new MutationObserver(() => { readColors(); draw(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive) layout(); }, () => {});

  goalEl.textContent = cur + nf.format(goal);
  readColors();
  layout();
  paintText();
  kick();

  return () => {
    alive = false;
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect(); mo.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    holding = false; drag = null;
    host.classList.remove("is-goal");
    scaleEl.replaceChildren();
  };
}
