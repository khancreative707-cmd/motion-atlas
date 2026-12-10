import { clamp, reduced } from "../../js/core.js";

// Envelope Open — an invitation that arrives as post. The envelope lies on the table, seen from above.
// The flap is a hinged leaf under gravity on a flat table (torque −G·cos φ, so it is bistable: it lies shut
// below 90° and falls open onto the table past it, bouncing as it lands). The sticker seal holds it with an
// adhesion spring: lifting the tip stretches the seal until the pull beats it, then it lets go with a pop.
// The letter slides out against the pocket's friction (a finger skin spring drags it), and once clear it is
// lifted and laid on top of the envelope in an arc, where its RSVP button becomes live.

const STEP = 1 / 240;
const G = 60;          // gravity torque on the flap (rad/s²)
const SEAL = 0.16;     // seal breaks past this lift (rad)

export default function mount(root) {
  const host = root.querySelector(".ma-envelope-open");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const table = q("[data-eo-table]"), env = q("[data-eo-env]"), flap = q("[data-eo-flap]"), flapSh = q(".eo-flap-sh"), letter = q("[data-eo-letter]");
  const strain = q(".eo-strain"), shadow = q(".eo-shadow"), nextBtn = q("[data-eo-next]"), rsvp = q("[data-eo-rsvp]");
  const readout = q("[data-eo-readout]"), live = q("[data-eo-live]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 440, H = 272, Hf = 168, travel = 280;
  let phi = 0, om = 0, sealed = true;
  let ly = 0, lv = 0, land = 0, landV = 0, landed = false;
  let mode = "sealed";            // sealed → open → out
  let drag = null, auto = null, reset = false;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 60); };

  const layout = () => {
    const r = table.getBoundingClientRect();
    if (!r.width) return;
    W = Math.round(Math.min(r.width * 0.92, 460)); H = Math.round(W * 0.6);
    host.style.setProperty("--eo-w", W + "px"); host.style.setProperty("--eo-h", H + "px");
    Hf = H * 0.62; travel = H * 1.0;
    render();
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    // flap: gravity on a table, contacts at shut (0) and lying open (π), seal adhesion, finger
    let tq = -G * Math.cos(phi) - 0.8 * om;
    let target = null;
    if (drag && drag.part === "flap") target = drag.phiT;
    else if (auto === "flap") target = Math.min(Math.PI, (auto0 += h * 5.5));
    else if (reset && mode !== "out" && ly < 2) target = 0;
    if (target !== null) tq += 260 * (target - phi) - 22 * om;
    if (sealed) {
      tq += -900 * phi - 40 * om;
      if (phi > SEAL) { sealed = false; om += 9; host.classList.add("is-unsealed"); say("Seal popped. Lift the flap the rest of the way."); }
    }
    om += tq * h; phi += om * h;
    if (phi < 0) { phi = 0; om = om < -1 ? -om * 0.22 : 0; if (reset && mode === "open") { sealed = true; host.classList.remove("is-unsealed"); setMode("sealed"); reset = false; } }
    if (phi > Math.PI) { phi = Math.PI; om = om > 1 ? -om * 0.25 : 0; }
    if (mode === "sealed" && phi > 2.3 && (!drag || drag.part !== "flap")) { setMode("open"); if (auto === "flap") auto = null; }
    if (mode === "open" && phi < 1.2 && !sealed && !reset) { mode = "sealed"; syncBtn(); }

    // letter: finger skin spring vs pocket friction (only once the flap is out of the way)
    if (mode !== "sealed" || ly > 0) {
      let F = 0;
      if (drag && drag.part === "letter") F = 300 * (drag.yT - ly);
      else if (auto === "letter") F = Math.min(1000, 300 * (travel + 20 - ly));   // a steady hand, not a yank
      else if (reset && mode === "open") F = 300 * (0 - ly);
      const inside = ly < travel ? 1 : 0;
      const fr = 220 * inside;
      let a = F - 3 * lv;
      if (Math.abs(lv) > 0.5) a -= Math.sign(lv) * fr;
      else if (Math.abs(F) < fr) { a = 0; lv = 0; }
      lv += a * h; ly += lv * h;
      if (ly < 0) { ly = 0; lv = 0; }
      if (ly > travel) { ly = travel; lv = Math.min(0, lv); }
      if (mode === "open" && ly >= travel - 1 && (!drag || drag.part !== "letter")) { setMode("out"); auto = null; }
    }
    // landing arc: lifted clear, laid on top
    const lt = mode === "out" && !reset ? 1 : 0;
    landV += (95 * (lt - land) - 2 * 0.62 * Math.sqrt(95) * landV) * h; land += landV * h;
    if (reset && mode === "out" && land < 0.04) { mode = "open"; syncBtn(); }
    if (reset && mode === "open" && ly < 1 && !sealed) { /* flap closes next (target 0 above) */ }
  };
  let auto0 = 0;

  /* ---------- render ---------- */
  let shownPct = -1;
  const render = () => {
    const tip = Math.cos(phi);
    flap.style.transform = `perspective(${(W * 2.4).toFixed(0)}px) rotateX(${phi.toFixed(4)}rad)`;
    flap.style.zIndex = phi < Math.PI / 2 ? "3" : "0";
    // light from the top of the frame: the flap darkens as it stands up, catches light lying open
    flapSh.style.opacity = (Math.sin(phi) * 0.28).toFixed(3);
    // seal strain: a stretched band of adhesive between flap tip and pocket
    if (sealed && phi > 0.002) { strain.style.opacity = "1"; strain.style.height = (Hf * (1 - tip) * 6 + 2).toFixed(1) + "px"; strain.style.transform = `translateY(${(-Hf * (1 - tip)).toFixed(2)}px) scaleX(${(1 - phi * 2).toFixed(3)})`; }
    else strain.style.opacity = "0";
    // letter: slide up (out of the pocket), then an arc onto the envelope
    const outY = -ly;
    const s = clamp(land, -0.2, 1.2);
    const restY = -H * 0.42, rx = W * 0.03;
    const y = outY + (restY - outY) * s, x = rx * s;
    const lift = Math.sin(Math.PI * clamp(s, 0, 1));
    const rot = -3 * s;
    letter.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(3)}deg) scale(${(1 + 0.05 * lift + 0.02 * s).toFixed(4)})`;
    letter.style.zIndex = land > 0.02 || mode === "out" ? "5" : "1";
    letter.style.boxShadow = `0 1px 1px rgba(0,0,0,.25), 0 ${(10 + 30 * lift).toFixed(1)}px ${(22 + 30 * lift).toFixed(1)}px -12px rgba(0,0,0,${(0.5 + 0.15 * lift).toFixed(2)})`;
    const pct = Math.round(mode === "out" ? 50 + 50 * Math.min(1, 0.6 + 0.4 * land) : 50 * (phi / Math.PI) * (mode === "sealed" ? 1 : 0) + (mode === "open" ? 50 + 30 * (ly / travel) : 0));
    if (pct !== shownPct) {
      shownPct = pct;
      env.setAttribute("aria-valuenow", String(clamp(pct, 0, 100)));
      env.setAttribute("aria-valuetext", mode === "sealed" ? (sealed ? "Sealed" : "Seal broken, flap lifting") : mode === "open" ? (ly < 2 ? "Flap open, letter inside" : "Letter sliding out") : "Letter out: dinner at ours, Saturday 19.12 at 20:00");
      if (readout) readout.textContent = mode === "sealed" ? (sealed ? "sealed" : "unsealed") : mode === "open" ? (ly < 2 ? "flap open" : `${Math.round((ly / travel) * 100)}% out`) : "read";
    }
  };

  const setMode = (m) => {
    if (mode === m) return;
    mode = m; syncBtn();
    if (m === "open" && !reset) say("Flap open. Pull the letter out.");
    if (m === "out") { landed = true; rsvp.tabIndex = 0; say("Letter out. You're invited: dinner at ours, Saturday 19.12 at 20:00. RSVP is on the letter."); host.dispatchEvent(new CustomEvent("eo:open", { bubbles: true })); }
    else { rsvp.tabIndex = -1; if (letter.contains(document.activeElement)) env.focus({ preventScroll: true }); }
    if (m === "sealed") say("Sealed again.");
  };
  const syncBtn = () => { nextBtn.textContent = mode === "sealed" ? "Open it" : mode === "open" ? "Take it out" : "Put it back"; };

  /* ---------- loop ---------- */
  const settled = () => !drag && !auto && !reset && Math.abs(om) < 0.002 && (phi === 0 || phi === Math.PI || Math.abs(Math.cos(phi)) > 0.999) && lv === 0 && Math.abs(landV) < 0.002 && Math.abs((mode === "out" ? 1 : 0) - land) < 0.002;
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (RM) { jump(); render(); return; }
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    if (reset && mode === "sealed" && phi === 0) reset = false;
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet < 8 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };
  // reduced motion: states change without travel
  const jump = () => {
    if (drag) return;
    if (reset) { phi = 0; ly = 0; land = 0; sealed = true; host.classList.remove("is-unsealed"); reset = false; auto = null; setMode("sealed"); return; }
    if (auto === "flap") { phi = Math.PI; sealed = false; host.classList.add("is-unsealed"); auto = null; setMode("open"); }
    else if (auto === "letter") { ly = travel; land = 1; auto = null; setMode("out"); }
    om = lv = landV = 0;
  };

  /* ---------- input ---------- */
  const local = (e) => { const r = env.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  on(env, "pointerdown", (e) => {
    if (e.button > 0 || e.target.closest("[data-eo-rsvp]")) return;
    e.preventDefault(); env.focus({ preventScroll: true, focusVisible: false });
    auto = null; reset = false;
    const p = local(e);
    const part = mode === "sealed" || (mode === "open" && phi < 2.3) ? "flap" : mode === "open" ? "letter" : null;
    if (!part) return;
    drag = { id: e.pointerId, part, y0: p.y, phi0: phi, ly0: ly, phiT: phi, yT: ly };
    try { env.setPointerCapture(e.pointerId); } catch {}
    env.classList.add("is-drag"); kick();
  });
  on(env, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = local(e), dy = drag.y0 - p.y;
    if (drag.part === "flap") {
      // the flap tip follows the finger: tip sits at Hf·cos φ below the hinge
      const tip0 = Hf * Math.cos(drag.phi0);
      drag.phiT = Math.acos(clamp((tip0 - dy) / Hf, -1, 1));
      if (RM) { phi = sealed && drag.phiT > SEAL ? (sealed = false, host.classList.add("is-unsealed"), drag.phiT) : sealed ? 0 : drag.phiT; }
    } else {
      drag.yT = clamp(drag.ly0 + dy, -10, travel + 30);
      if (RM) ly = clamp(drag.yT, 0, travel);
    }
    kick();
  });
  const up = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag; drag = null;
    try { env.releasePointerCapture(d.id); } catch {}
    env.classList.remove("is-drag");
    if (d.part === "flap" && Math.abs(d.phiT - d.phi0) < 0.03) next();               // a tap opens the next step
    else if (d.part === "letter" && Math.abs(d.yT - d.ly0) < 4) next();
    else if (d.part === "letter" && ly > travel * 0.55) auto = "letter";              // past halfway it slips out
    if (RM) { if (phi > Math.PI / 2 && mode === "sealed") { phi = Math.PI; setMode("open"); } else if (mode === "sealed") phi = 0; if (ly > travel * 0.55) { ly = travel; land = 1; setMode("out"); } else if (mode === "open") ly = 0; render(); }
    kick();
  };
  on(env, "pointerup", up); on(env, "pointercancel", up); on(env, "lostpointercapture", up);

  const next = () => {
    reset = false;
    if (mode === "sealed") { auto = "flap"; auto0 = phi; }
    else if (mode === "open") auto = "letter";
    else { reset = true; auto = null; }
    kick();
  };
  on(nextBtn, "click", next);
  on(env, "keydown", (e) => {
    if (e.target !== env) return;
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); next(); }
    else if (e.key === "Escape" || e.key === "Home") { e.preventDefault(); if (mode !== "sealed") { reset = true; auto = null; kick(); } }
  });
  on(rsvp, "click", (e) => {
    e.stopPropagation();
    const going = !rsvp.classList.contains("is-going");
    rsvp.classList.toggle("is-going", going);
    rsvp.textContent = going ? "Going ✓" : "RSVP";
    say(going ? "RSVP sent: you're going." : "RSVP withdrawn.");
    host.dispatchEvent(new CustomEvent("eo:rsvp", { bubbles: true, detail: { going } }));
  });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(layout); ro.observe(table);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  layout(); syncBtn();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    if (drag) { try { env.releasePointerCapture(drag.id); } catch {} drag = null; }
  };
}
