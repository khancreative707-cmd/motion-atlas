import { clamp, reduced } from "../../js/core.js";

// Awning Crank — crank angle θ (rad), ω. Worm gear: extension e = θ / (2π·TURNS), self-locking:
// the fabric cannot back-drive, so with no hand the crank only coasts against friction and stops.
// Drag: angular spring from the hand; keys/button: a spring to the target angle (a steady winding hand).
// End stops at θ = 0 and θ = 2π·TURNS (clunk: rebound + card shake). Fabric pitch: rotateX(90° − e·72°).
// Valance: pendulum φ'' = −(g/l)·sin φ − c·φ' − a_bar/l, where a_bar is the front bar's acceleration.

const TURNS = 4, TMAX = Math.PI * 2 * TURNS;

export default function mount(root) {
  const host = root.querySelector(".ma-awning-crank");
  if (!host) return () => {};
  const $ = (s) => host.querySelector(s);
  const fabric = $("[data-aw-fabric]"), valance = $("[data-aw-valance]"), crank = $("[data-aw-crank]"), arm = $("[data-aw-arm]");
  const turnsEl = $("[data-aw-turns]"), metaEl = $("[data-aw-meta]"), live = $("[data-aw-live]"), toggle = $("[data-aw-toggle]"), under = $("[data-aw-under]");
  $("[data-aw-shop]").style.backgroundImage = `url(${new URL("../../assets/img/night.webp", import.meta.url).href})`;
  const RM = reduced();
  const offs = []; const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let th = 0, om = 0, mode = "rest", tgt = 0, phi = 0, phv = 0, prevBar = 0, prevBarV = 0, raf = 0, last = 0, visible = true, drag = null, shake = 0, shv = 0, lastSent = -1;
  const ext = () => th / TMAX;
  const bar = (e) => Math.sin((e * 58 * Math.PI) / 180); // front-bar projected drop, 0..~0.95

  const render = () => {
    const e = ext(), ang = 90 - e * 58;
    fabric.style.transform = `rotateX(${ang.toFixed(3)}deg)`;
    valance.style.transform = `rotateX(${(-ang + phi * 57.3).toFixed(3)}deg)`;
    host.style.setProperty("--aw-e", e.toFixed(4));
    arm.setAttribute("transform", `rotate(${((th * 180) / Math.PI).toFixed(2)})`);
    const pct = Math.round(e * 100);
    crank.setAttribute("aria-valuenow", String(pct)); crank.setAttribute("aria-valuetext", `${pct}% extended`);
    turnsEl.textContent = `${(th / (Math.PI * 2)).toFixed(1)} / ${TURNS} turns`;
    metaEl.textContent = `${pct < 1 ? "rolled" : pct > 99 ? "out" : "winding"} · ${pct}%`;
    host.querySelector(".aw-card").style.transform = shake ? `translate3d(${shake.toFixed(2)}px,0,0)` : "";
    const open = e > 0.6; if (under.getAttribute("aria-hidden") !== String(!open)) under.setAttribute("aria-hidden", String(!open));
  };
  const step = (h) => {
    let a;
    if (drag) a = 300 * (drag.hand - th) - 2 * Math.sqrt(300) * 0.85 * om;
    else if (mode === "key") a = 60 * (tgt - th) - 2 * Math.sqrt(60) * 0.9 * om;
    else a = -2.4 * om - (Math.abs(om) > 0.05 ? Math.sign(om) * 6 : 0);
    om += a * h; om = clamp(om, -22, 22); th += om * h;
    if (th < 0) { if (om < -3) shv -= Math.min(-om, 18) * 6; th = 0; om = om < 0 ? -om * 0.15 : om; }
    if (th > TMAX) { if (om > 3) shv += Math.min(om, 18) * 6; th = TMAX; om = om > 0 ? -om * 0.15 : om; }
    if (mode !== "key" && !drag && Math.abs(om) < 6 * h * 1.5) om = 0;
    const b = bar(ext()) * 120, bv = (b - prevBar) / h, ba = (bv - prevBarV) / h; prevBar = b; prevBarV = bv;
    phv += (-(9.8 / 0.03) * Math.sin(phi) * 0.06 - 3.2 * phv - clamp(ba, -6000, 6000) * 0.00045) * h; phi = clamp(phi + phv * h, -0.9, 0.9);
    shv += (-1500 * shake - 2 * Math.sqrt(1500) * 0.22 * shv) * h; shake += shv * h;
  };
  const tick = (now) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016); last = now;
    for (let k = 0; k < 4; k++) step(dt / 4);
    if (mode === "key" && Math.abs(tgt - th) < 0.01 && Math.abs(om) < 0.05) { th = tgt; om = 0; mode = "rest"; }
    render();
    const still = !drag && mode !== "key" && om === 0 && Math.abs(phi) < 0.002 && Math.abs(phv) < 0.01 && Math.abs(shake) < 0.05 && Math.abs(shv) < 0.5;
    if (still) { phi = phv = shake = shv = 0; mode = "rest"; render(); settled(); last = 0; return; }
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); };
  const settled = () => {
    const pct = Math.round(ext() * 100); toggle.textContent = pct > 50 ? "Roll it up" : "Open terrace";
    if (pct === lastSent) return; lastSent = pct;
    live.textContent = pct >= 100 ? "Awning fully out. Terrace details below." : pct <= 0 ? "Awning rolled up." : `Awning ${pct}% out.`;
    host.dispatchEvent(new CustomEvent("aw:change", { bubbles: true, detail: { extension: pct / 100 } }));
  };
  const goTo = (t) => {
    t = clamp(t, 0, TMAX);
    if (RM) { th = t; om = 0; render(); settled(); return; }
    tgt = t; mode = "key"; wake();
  };

  const ang = (e) => { const r = crank.querySelector("svg").getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
  on(crank, "pointerdown", (e) => {
    if (e.button > 0) return; drag = { id: e.pointerId, raw: ang(e), hand: th }; mode = "drag"; crank.classList.add("is-grab");
    try { crank.setPointerCapture(e.pointerId); } catch (_) {} wake();
  });
  on(crank, "pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return; const a = ang(e); let d = a - drag.raw; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    drag.raw = a; drag.hand = clamp(drag.hand + d, -0.3, TMAX + 0.3);
    if (RM) { th = clamp(drag.hand, 0, TMAX); render(); return; } wake();
  });
  const up = (e) => { if (!drag || drag.id !== e.pointerId) return; drag = null; mode = "free"; crank.classList.remove("is-grab"); if (RM) settled(); else wake(); };
  on(crank, "pointerup", up); on(crank, "pointercancel", up);
  on(crank, "keydown", (e) => {
    const base = mode === "key" ? tgt : th, q = Math.PI / 2;
    const m = { ArrowRight: q, ArrowUp: q, ArrowLeft: -q, ArrowDown: -q, PageUp: 4 * q, PageDown: -4 * q }[e.key];
    if (m) { e.preventDefault(); goTo(Math.round((base + m) / q) * q); }
    else if (e.key === "Home") { e.preventDefault(); goTo(0); } else if (e.key === "End") { e.preventDefault(); goTo(TMAX); }
  });
  on(toggle, "click", () => goTo(ext() > 0.5 || (mode === "key" && tgt > TMAX / 2) ? 0 : TMAX));

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) wake(); });
  th = TMAX * 0.3; prevBar = bar(ext()) * 120; render(); lastSent = 30;
  return () => { offs.forEach((f) => f()); io.disconnect(); cancelAnimationFrame(raf); raf = 0; host.querySelector(".aw-card").style.transform = ""; host.style.removeProperty("--aw-e"); };
}
