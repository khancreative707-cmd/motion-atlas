import { clamp, reduced } from "../../js/core.js";

// Derailleur Stepper — a multi-step form whose progress is a bicycle cassette seen from behind. Each step is a cog
// (34t → 14t); "shift up" pulls the cable, and the derailleur's parallelogram swings its cage across on a spring
// (slightly under-damped, as cable housings are). But a chain only moves between cogs while it's turning: its
// lateral position follows the cage at a rate proportional to the pedalling speed, ramping up or dropping down the
// cog's profile when it crosses the gap. So each shift comes with a pedal stroke (a crank flywheel that coasts on
// friction), and if you shift without pedalling the cage waits out of line, chain grinding, until you do. Tooth
// marks scroll at chain speed (the same surface speed on every cog), and the step only changes once the chain lands.

const NS = "http://www.w3.org/2000/svg";
const N = 5, TEETH = [34, 28, 23, 18, 14], CYM = 150;
const CX = (i) => 100 + i * 46, RAD = (i) => TEETH[i] * 3.1;
const STEPS = [
  { q: "What should we call you?", l: "first name", p: "Khan" },
  { q: "How far do you usually ride?", l: "km per week", p: "60" },
  { q: "Which bike do you ride most?", l: "bike", p: "steel gravel, 2x11" },
  { q: "Pick a plan.", l: "plan", p: "club · ₹399 / month" },
  { q: "You're in. First group ride?", l: "date", p: "sat 14.12 · 06:30" },
];

export default function mount(root) {
  const host = root.querySelector(".ma-derailleur-stepper");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const layer = q("[data-ds-layer]"), hit = q("[data-ds-hit]"), svg = q(".ds-svg");
  const chips = [...host.querySelectorAll("[data-ds-chips] li")];
  const qEl = q("[data-ds-q]"), lblEl = q("[data-ds-lbl]"), input = q("[data-ds-input]"), panel = q("[data-ds-panel]");
  const metaEl = q("[data-ds-meta]"), live = q("[data-ds-live]"), nextBtn = q("[data-ds-next]"), backBtn = q("[data-ds-back]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };

  /* ---------- drawing ---------- */
  mk("line", { x1: 70, y1: CYM, x2: 330, y2: CYM, class: "ds-axle" }, layer);
  const cogs = TEETH.map((t, i) => {
    const r = RAD(i), x = CX(i);
    const g = mk("g", {}, layer);
    mk("rect", { x: x - 7, y: CYM - r, width: 14, height: 2 * r, rx: 7, class: "ds-cog" }, g);
    const teeth = mk("line", { x1: x - 7.5, y1: CYM - r + 6, x2: x - 7.5, y2: CYM + r - 6, class: "ds-teeth", "stroke-dasharray": "3 4" }, g);
    const teeth2 = mk("line", { x1: x + 7.5, y1: CYM - r + 6, x2: x + 7.5, y2: CYM + r - 6, class: "ds-teeth", "stroke-dasharray": "3 4" }, g);
    const lbl = mk("text", { x, y: CYM - r - 10, class: "ds-t" }, g); lbl.textContent = `${t}t`;
    return { g, teeth, teeth2, lbl, x, r };
  });
  const chainTop = mk("path", { class: "ds-chain" }, layer);
  const chainBot = mk("path", { class: "ds-chain" }, layer);
  const chainTopL = mk("path", { class: "ds-chain-links" }, layer);
  const chainBotL = mk("path", { class: "ds-chain-links" }, layer);
  // derailleur: knuckle on the frame, two parallel links, the cage with two jockey wheels
  const KN = { x: 392, y: 236 };
  mk("rect", { x: KN.x - 8, y: KN.y - 34, width: 26, height: 48, rx: 8, class: "ds-hanger" }, layer);
  const link1 = mk("line", { class: "ds-link" }, layer), link2 = mk("line", { class: "ds-link" }, layer);
  const cage = mk("g", {}, layer);
  mk("rect", { x: -10, y: -4, width: 20, height: 74, rx: 10, class: "ds-cage" }, cage);
  const jw1 = mk("g", {}, cage); mk("circle", { r: 9, class: "ds-jockey" }, jw1); mk("line", { x1: -6, y1: 0, x2: 6, y2: 0, class: "ds-jspoke" }, jw1);
  const jw2 = mk("g", {}, cage); mk("circle", { r: 9, class: "ds-jockey" }, jw2); mk("line", { x1: -6, y1: 0, x2: 6, y2: 0, class: "ds-jspoke" }, jw2);
  jw1.setAttribute("transform", "translate(0 8)"); jw2.setAttribute("transform", "translate(0 58)");
  const cable = mk("path", { class: "ds-cable" }, layer);
  const grind = mk("circle", { r: 13, class: "ds-grind" }, layer);
  // crank (front, small) at bottom-left
  const crank = mk("g", {}, layer);
  mk("circle", { r: 24, class: "ds-ring" }, crank);
  mk("path", { d: "M-3 0 L-2 -36 Q0 -39 2 -36 L3 0 Z", class: "ds-crank" }, crank);
  mk("rect", { x: -9, y: -44, width: 18, height: 8, rx: 3, class: "ds-pedal" }, crank);
  mk("circle", { r: 4, class: "ds-axle-dot" }, crank);
  const CR = { x: 46, y: 282 };
  const crankLbl = mk("text", { x: CR.x + 34, y: CR.y + 4, class: "ds-t is-l" }, layer); crankLbl.textContent = "pedal";

  /* ---------- state ---------- */
  let autopedal = false, target = 0, xd = CX(0), vd = 0, xc = CX(0), crankA = 0, om = 0, shown = -1, drag = null, raf = 0, last = 0, visible = true, liveT = 0, clickT = 0, touched = false;
  const posOf = (x) => clamp((x - CX(0)) / 46, 0, N - 1);
  // radius under a lateral chain position: on a cog it's that cog; in the gap it ramps (climb/drop) over the last third
  const radAt = (x) => {
    const p = posOf(x), i = Math.floor(p), f = p - i;
    if (i >= N - 1) return RAD(N - 1);
    const s = clamp((f - 0.35) / 0.3, 0, 1), e = s * s * (3 - 2 * s);
    return RAD(i) + (RAD(i + 1) - RAD(i)) * e;
  };
  const landed = () => { const p = posOf(xc), i = Math.round(p); return Math.abs(p - i) < 0.06 ? i : -1; };

  const render = () => {
    const r = radAt(xc), speedOff = (crankA * 24).toFixed(2);
    cogs.forEach((c, i) => { c.teeth.setAttribute("stroke-dashoffset", speedOff); c.teeth2.setAttribute("stroke-dashoffset", speedOff); c.g.classList.toggle("is-on", i === shown); c.g.classList.toggle("is-aim", i === target && i !== shown); });
    // chain: top run comes from the chainring (off toward the viewer, top), bottom run goes cog → jockeys
    const top = `M190 18 L${xc.toFixed(2)} ${(CYM - r).toFixed(2)}`;
    const j1y = 252, j2y = 302;
    const bot = `M${xc.toFixed(2)} ${(CYM + r).toFixed(2)} L${(xd - 9).toFixed(2)} ${j1y} M${(xd + 9).toFixed(2)} ${j1y} L${(xd - 9).toFixed(2)} ${j2y} M${(xd + 9).toFixed(2)} ${j2y} L190 314`;
    chainTop.setAttribute("d", top); chainBot.setAttribute("d", bot);
    chainTopL.setAttribute("d", top); chainBotL.setAttribute("d", bot);
    chainTopL.setAttribute("stroke-dashoffset", (-crankA * 24).toFixed(2)); chainBotL.setAttribute("stroke-dashoffset", (crankA * 24).toFixed(2));
    cage.setAttribute("transform", `translate(${xd.toFixed(2)} 244)`);
    jw1.setAttribute("transform", `translate(0 8) rotate(${(crankA * 400).toFixed(1)})`); jw2.setAttribute("transform", `translate(0 58) rotate(${(crankA * 400).toFixed(1)})`);
    link1.setAttribute("x1", KN.x); link1.setAttribute("y1", KN.y - 22); link1.setAttribute("x2", xd.toFixed(2)); link1.setAttribute("y2", 238);
    link2.setAttribute("x1", KN.x); link2.setAttribute("y1", KN.y + 6); link2.setAttribute("x2", xd.toFixed(2)); link2.setAttribute("y2", 262);
    cable.setAttribute("d", `M${KN.x + 18} ${KN.y - 10} Q 440 160 420 40`);
    const off = Math.abs(xd - xc);
    grind.setAttribute("cx", xc.toFixed(2)); grind.setAttribute("cy", (CYM + r).toFixed(2));
    grind.setAttribute("opacity", off > 10 && Math.abs(om) < 0.5 ? "0.9" : "0");
    crank.setAttribute("transform", `translate(${CR.x} ${CR.y}) rotate(${((crankA * 180) / Math.PI).toFixed(2)})`);
    const l = landed();
    if (l >= 0 && l !== shown) setShown(l);
  };
  const setShown = (i) => {
    const first = shown < 0;
    shown = i;
    chips.forEach((c, k) => { c.classList.toggle("is-done", k < i); c.classList.toggle("is-on", k === i); if (k === i) c.setAttribute("aria-current", "step"); else c.removeAttribute("aria-current"); });
    qEl.textContent = STEPS[i].q; lblEl.textContent = STEPS[i].l; input.placeholder = STEPS[i].p; input.value = "";
    if (!first && !RM) { panel.classList.remove("is-in"); void panel.offsetWidth; panel.classList.add("is-in"); }
    if (metaEl) metaEl.textContent = `gear ${i + 1} / ${N} · ${TEETH[i]}t`;
    nextBtn.textContent = i === N - 1 ? "finish ✓" : "shift up ›";
    backBtn.disabled = i === 0 && target === 0;
    if (!first) {
      clearTimeout(liveT); liveT = setTimeout(() => { if (live) live.textContent = `Step ${i + 1} of ${N}: ${STEPS[i].q}`; }, 120);
      host.dispatchEvent(new CustomEvent("ds:step", { bubbles: true, detail: { step: i } }));
      clickT = 1;
    }
  };

  /* ---------- simulation ---------- */
  const step = (h) => {
    const xt = CX(target);
    vd += (420 * (xt - xd) - 28 * vd) * h; xd += vd * h;               // cable + return spring through the parallelogram
    // the rider keeps turning the cranks until a shift they asked for has landed
    if (!drag && autopedal) { if (Math.abs(xc - CX(target)) < 0.5) autopedal = false; else om += (5.5 - om) * 6 * h; }
    if (!drag) { const fr = 2.2 * om + Math.sign(om) * 0.8; om = Math.abs(om) < Math.abs(fr * h) ? 0 : om - fr * h; }
    crankA += om * h;
    // the chain walks toward the cage only while it's moving
    const rate = Math.abs(om) * 0.55;
    xc += clamp(xd - xc, -rate * h * 46, rate * h * 46);
    clickT = Math.max(0, clickT - h * 4);
  };
  const restful = () => !drag && !autopedal && Math.abs(om) < 0.01 && Math.abs(vd) < 0.05 && Math.abs(CX(target) - xd) < 0.05 && clickT <= 0;
  const tick = (t) => {
    raf = 0;
    let dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    while (dt > 1e-6) { const hh = Math.min(dt, 1 / 240); step(hh); dt -= hh; }
    render();
    if (restful()) { om = 0; vd = 0; xd = CX(target); render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (RM) { xd = CX(target); xc = xd; om = 0; vd = 0; render(); return; }
    if (raf || !visible || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(tick);
  };

  /* ---------- controls ---------- */
  const touch = () => { if (!touched) { touched = true; host.classList.add("is-touched"); } };
  const shift = (d) => {
    touch();
    if (d > 0 && target === N - 1 && shown === N - 1) {
      if (live) live.textContent = "Done. See you on Saturday.";
      host.classList.add("is-finished"); nextBtn.textContent = "done ✓";
      host.dispatchEvent(new CustomEvent("ds:finish", { bubbles: true }));
      om = Math.max(om, 6); kick(); return;
    }
    target = clamp(target + d, 0, N - 1);
    host.classList.remove("is-finished");
    om = Math.max(om, 5.2); autopedal = true;                           // a pedal stroke comes with every shift
    backBtn.disabled = target === 0 && shown === 0;
    kick();
  };
  on(nextBtn, "click", () => shift(1));
  on(backBtn, "click", () => shift(-1));
  on(input, "keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); shift(1); } });
  on(host, "keydown", (e) => {
    if (e.target === input) return;
    if (e.key === "ArrowRight") { shift(1); e.preventDefault(); } else if (e.key === "ArrowLeft") { shift(-1); e.preventDefault(); }
  });

  // drag anywhere on the drivetrain to pedal (vertical or horizontal motion turns the crank)
  on(hit, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); touch();
    try { hit.setPointerCapture(e.pointerId); } catch {}
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), v: 0 }; autopedal = false;
    kick();
  });
  on(hit, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now(), dt = Math.max(1, now - drag.t) / 1000; drag.t = now;
    const d = (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y)) / 40; drag.x = e.clientX; drag.y = e.clientY;
    crankA += d; om = d / dt; drag.v = drag.v * 0.5 + om * 0.5;
    if (RM) { xc = xd; render(); } else kick();
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    om = performance.now() - drag.t < 90 ? clamp(drag.v, 0, 14) : 0;
    try { hit.releasePointerCapture(drag.id); } catch {}
    drag = null; kick();
  };
  on(hit, "pointerup", end); on(hit, "pointercancel", end); on(hit, "lostpointercapture", end);

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !restful()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !restful()) kick(); });
  render(); panel.classList.remove("is-in");

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    layer.replaceChildren();
    chips.forEach((c) => { c.classList.remove("is-done", "is-on"); c.removeAttribute("aria-current"); });
    host.classList.remove("is-touched", "is-finished");
    drag = null;
  };
}
