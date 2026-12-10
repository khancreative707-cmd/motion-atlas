import { clamp, reduced } from "../../js/core.js";

// Ratchet Volume — a volume control that is a ratchet wheel, a spring pawl and a wound clock spring.
// Turning the wheel clockwise winds the spiral spring (τ = −K·(θ − θ₀)); the pawl tip is a damped mass on its own
// spring that rides each sawtooth ramp up and falls off the sharp face (a real free fall, landing with a click and
// a small bounce). Between clicks the clock spring pushes the wheel back until a tooth face lands on the pawl, so
// each click settles back onto its tooth. Turning backwards is blocked by contact, not by a rule. The release lever
// lifts the pawl: the spring unwinds the wheel through a fan governor (heavy viscous drag) for as long as you hold;
// let go and the pawl drops into the next tooth. A tap lifts it for exactly one tooth (an escapement).

const NS = "http://www.w3.org/2000/svg";
const TEETH = 24, P = (Math.PI * 2) / TEETH, MAXN = 16;
const CX = 138, CY = 170, R = 94, H = 12;                // wheel centre, root radius, tooth height
const PIV = { x: 232, y: 52 };                           // pawl pivot
const K = 7, TH0 = -0.35 * P;                            // clock spring rate, unwound angle (pre-load at zero)
const GOV = 5.5, I = 1;                                  // governor drag while unwinding, wheel inertia
const PK = 2600, PC = 26;                                // pawl spring, pawl damping (tip, radial units)
const frac = (x) => x - Math.floor(x);
const prof = (th) => R + H * (1 - frac(-th / P));        // tooth surface under the pawl for wheel angle θ

function createSynth() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  let ctx;
  try { ctx = new AC(); } catch { return null; }
  const master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate);
  const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const click = (t, s) => {
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 3400 + Math.random() * 700; f.Q.value = 2.2;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * s, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
    src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random() * 0.1); src.stop(t + 0.04);
    const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.setValueAtTime(1800, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.02);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.06 * s, t + 0.002); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.05);
  };
  return {
    click(s = 1) { if (ctx.state === "running") click(ctx.currentTime + 0.003, clamp(s, 0.15, 1)); },
    resume() { return ctx.resume ? ctx.resume() : Promise.resolve(); },
    suspend() { return ctx.suspend ? ctx.suspend() : Promise.resolve(); },
    close() { try { return ctx.close(); } catch { return Promise.resolve(); } },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-ratchet-volume");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const layer = q("[data-rv-layer]"), svg = q(".rv-svg"), hit = q("[data-rv-hit]"), leverHit = q("[data-rv-lever]");
  const numEl = q("[data-rv-num]"), barsEl = q("[data-rv-bars]"), metaEl = q("[data-rv-meta]"), live = q("[data-rv-live]");
  const relBtn = q("[data-rv-release]"), soundBtn = q("[data-rv-sound]"), soundLabel = q("[data-rv-sound-label]");
  const art = q("[data-rv-art]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };
  if (art) art.style.backgroundImage = `url("${new URL("../../assets/img/night-sm.webp", import.meta.url).href}")`;

  /* ---------- drawing ---------- */
  // sawtooth: in wheel coordinates the profile under the top (u = −π/2 − θ) is R + H·(1 − frac(−θ/P))
  let tp = "";
  const SUB = 10;
  for (let k = 0; k < TEETH; k++) {
    for (let i = 0; i <= SUB; i++) {
      const th = k * P + (i / SUB) * P * 0.999;          // wheel angles that put this point under the pawl
      const u = -Math.PI / 2 - th, r = prof(th + 1e-6);
      tp += (k || i ? " L" : "M") + (Math.cos(u) * r).toFixed(2) + " " + (Math.sin(u) * r).toFixed(2);
    }
  }
  mk("circle", { cx: CX, cy: CY, r: R + H + 10, class: "rv-ring" }, layer);
  const pinA = -Math.PI / 2 - (MAXN + 0.5) * P;
  const wheel = mk("g", {}, layer);
  mk("path", { d: tp + " Z", class: "rv-teeth" }, wheel);
  mk("circle", { r: R - 12, class: "rv-face" }, wheel);
  for (let n = 0; n <= MAXN; n++) {                       // printed scale: n reads at the pawl when n clicks are wound in
    const u = -Math.PI / 2 - n * P, big = n % 4 === 0, r1 = R - 20, r2 = R - (big ? 30 : 25);
    mk("line", { x1: Math.cos(u) * r1, y1: Math.sin(u) * r1, x2: Math.cos(u) * r2, y2: Math.sin(u) * r2, class: big ? "is-big" : "" }, wheel);
    if (big) { const t = mk("text", { x: (Math.cos(u) * (R - 40)).toFixed(2), y: (Math.sin(u) * (R - 40)).toFixed(2), class: "rv-n", transform: `rotate(${((u + Math.PI / 2) * 180 / Math.PI).toFixed(2)} ${(Math.cos(u) * (R - 40)).toFixed(2)} ${(Math.sin(u) * (R - 40)).toFixed(2)})` }, wheel); t.textContent = String(n); }
  }
  mk("circle", { cx: Math.cos(pinA) * (R - 6), cy: Math.sin(pinA) * (R - 6), r: 3, class: "rv-endpin" }, wheel);
  const spiral = mk("path", { class: "rv-spring" }, layer);           // clock spring: outer end on the frame, inner on the arbor
  mk("circle", { cx: CX, cy: CY, r: 13, class: "rv-arbor" }, layer);
  const arborMark = mk("line", { class: "rv-arbor-mark" }, layer);
  mk("circle", { cx: CX + 52, cy: CY - 8, r: 2.6, class: "rv-stud" }, layer);
  // pawl spring (from a frame post to the pawl) + pawl + release lever, as one body about PIV
  const coil = mk("path", { class: "rv-coil" }, layer);
  mk("rect", { x: 172, y: 18, width: 22, height: 8, rx: 3, class: "rv-post" }, layer);
  const pawl = mk("g", {}, layer);
  const L0 = Math.hypot(PIV.x - CX, PIV.y - (CY - R));
  mk("path", { d: `M0 -8 Q${-L0 * 0.5} -8 ${-L0 + 16} -3 L${-L0 + 1} 5 L${-L0 + 15} 9 Q${-L0 * 0.5} 11 0 8 Z`, class: "rv-pawl" }, pawl);
  mk("path", { d: `M2 -5 L40 -19 Q46 -20 47 -14 Q47 -9 42 -8 L4 6 Z`, class: "rv-lever" }, pawl);
  mk("circle", { cx: 44, cy: -14, r: 8, class: "rv-knob" }, pawl);
  mk("circle", { r: 8, class: "rv-pivot" }, pawl);
  mk("circle", { r: 2.4, class: "rv-pivot-dot" }, pawl);
  const flash = mk("circle", { cx: CX, cy: CY - R, r: 6, class: "rv-flash" }, layer);
  const bars = Array.from({ length: MAXN }, (_, i) => { const b = document.createElement("i"); b.style.setProperty("--h", String(0.28 + (i / (MAXN - 1)) * 0.72)); barsEl.append(b); return b; });

  /* ---------- state ---------- */
  let th = 6 * P, om = 0, y = prof(6 * P + 1e-4), vy = 0;  // wheel angle/vel; pawl tip radius/vel
  let lift = 0, escape = null, drag = null, aim = null, raf = 0, last = 0, visible = true, touched = false;
  let flashT = 0, shownN = -1, liveT = 0, synth = null, soundOn = false, holdT = 0;
  const level = () => clamp(Math.floor(th / P + 1e-4), 0, MAXN);
  const engaged = () => y < R + H * 0.5;

  const clickFx = (s) => { flashT = 1; if (soundOn && synth) synth.click(s); };

  /* ---------- render ---------- */
  let lastSpring = 99;
  const render = () => {
    wheel.setAttribute("transform", `translate(${CX} ${CY}) rotate(${((th * 180) / Math.PI).toFixed(3)})`);
    const sinA = (CY - y - PIV.y) / L0, A = Math.PI - Math.asin(clamp(sinA, -1, 1));
    pawl.setAttribute("transform", `translate(${PIV.x} ${PIV.y}) rotate(${(((A - Math.PI) * 180) / Math.PI).toFixed(3)})`);
    // pawl spring attaches 40 % along the pawl
    const ax = PIV.x + Math.cos(A) * L0 * 0.42, ay = PIV.y + Math.sin(A) * L0 * 0.42;
    let cd = `M183 26`; const nz = 7;
    for (let i = 1; i <= nz; i++) { const t = i / (nz + 1), x = 183 + (ax - 183) * t + (i % 2 ? 5 : -5), yy = 26 + (ay - 26) * t; cd += ` L${x.toFixed(2)} ${yy.toFixed(2)}`; }
    coil.setAttribute("d", cd + ` L${ax.toFixed(2)} ${ay.toFixed(2)}`);
    if (Math.abs(th - lastSpring) > 0.002) {
      lastSpring = th;
      const turns = 3.2 + (th - TH0) / (Math.PI * 2) * 1.0, r0 = 17, r1 = 48, outerA = -0.35;
      let d = "";
      for (let i = 0; i <= 120; i++) {
        const t = i / 120, a = outerA + (1 - t) * turns * Math.PI * 2 + (1 - t) * 0, r = r0 + (r1 - r0) * Math.pow(t, 0.85);
        d += (i ? " L" : "M") + (CX + Math.cos(a + Math.PI) * r).toFixed(2) + " " + (CY + Math.sin(a + Math.PI) * r).toFixed(2);
      }
      spiral.setAttribute("d", d);
      const ia = outerA + turns * Math.PI * 2 + Math.PI;
      arborMark.setAttribute("x1", (CX + Math.cos(ia) * 4).toFixed(2)); arborMark.setAttribute("y1", (CY + Math.sin(ia) * 4).toFixed(2));
      arborMark.setAttribute("x2", (CX + Math.cos(ia) * 12).toFixed(2)); arborMark.setAttribute("y2", (CY + Math.sin(ia) * 12).toFixed(2));
    }
    flash.setAttribute("opacity", flashT > 0 ? (flashT * 0.9).toFixed(3) : "0");
    const n = level();
    if (n !== shownN) {
      shownN = n;
      numEl.textContent = String(n).padStart(2, "0");
      bars.forEach((b, i) => b.classList.toggle("is-on", i < n));
      hit.setAttribute("aria-valuenow", String(n));
      hit.setAttribute("aria-valuetext", n === 0 ? "muted" : `${n} of ${MAXN}`);
      host.classList.toggle("is-muted", n === 0);
      clearTimeout(liveT);
      liveT = setTimeout(() => { if (live) live.textContent = n === 0 ? "Muted." : `Volume ${n} of ${MAXN}.`; }, 400);
      host.dispatchEvent(new CustomEvent("rv:change", { bubbles: true, detail: { volume: n / MAXN, clicks: n } }));
    }
    if (metaEl) metaEl.textContent = lift > 0.5 ? "pawl · lifted" : "pawl · engaged";
    host.classList.toggle("is-lifted", lift > 0.5);
  };

  /* ---------- simulation ---------- */
  const step = (h, prevTh) => {
    // wheel
    if (prevTh === undefined) prevTh = th;
    if (!drag) {
      let tq = -K * (th - TH0) - (lift > 0.5 ? GOV : 1.2) * om;
      if (aim !== null) tq = 260 * (aim - th) - 26 * om;     // keyboard "+1": a quick hand twist past the next tooth
      om += (tq / I) * h; th += om * h;
    }
    // hard stops: end pin at MAX, and the spring's own stop at zero
    if (th > (MAXN + 0.45) * P) { th = (MAXN + 0.45) * P; if (om > 0) om = -om * 0.2; }
    if (th < 0) { th = 0; if (om < -0.6) clickFx(Math.min(1, -om / 6)); om = Math.max(0, -om * 0.2); }
    guard(prevTh);                                          // a tooth face meets the pawl before the tip can be lifted by it
    // pawl: lifted by the lever, otherwise a spring presses it on the teeth
    const liftY = R + H + 9;
    const rest = lift > 0.5 ? liftY : R - 6;
    vy += (-PK * (y - rest) - PC * vy) * h; y += vy * h;
    const s = prof(th);
    if (y < s) {                                              // the ramp pushes the tip up; a fall onto it is a click
      const impact = vy;
      y = s; if (vy < 0) vy = impact < -60 ? -impact * 0.18 : 0;
      if (impact < -60) clickFx(Math.min(1, -impact / 900));
    }
    if (escape && th < escape.below) { lift = 0; escape = null; }
    flashT = Math.max(0, flashT - h * 5);
  };
  // when the tip is down at the root and the wheel tries to turn back past a tooth face, it's stopped at that face
  const guard = (prevTh) => {
    if (lift > 0.5) return;
    const k0 = Math.floor(prevTh / P + 1e-6), down = y < R + H * 0.5;
    if (down && th < k0 * P && prevTh >= k0 * P - 1e-6) { th = k0 * P + 1e-5; if (om < -0.8) clickFx(0.5); om = 0; }
  };

  const restful = () => !drag && !escape && aim === null && Math.abs(om) < 0.004 && Math.abs(vy) < 0.5 && flashT <= 0 && (lift > 0.5 ? th <= 1e-4 : true);
  const tick = (t) => {
    raf = 0;
    let dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    while (dt > 1e-6) {
      const hh = Math.min(dt, 1 / 480); step(hh); dt -= hh;
      if (aim !== null && Math.abs(aim - th) < 0.004 && Math.abs(om) < 0.3) aim = null;
    }
    render();
    if (restful() && Math.abs(y - Math.max(prof(th), lift > 0.5 ? R + H + 9 : 0)) < 0.2) { om = 0; vy = 0; return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (raf || !visible || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(tick);
  };
  const setLevel = (n) => { th = clamp(n, 0, MAXN) * P; om = 0; y = prof(th + 1e-4); vy = 0; render(); };

  /* ---------- controls ---------- */
  const touch = () => { if (!touched) { touched = true; host.classList.add("is-touched"); } };
  const up = () => {
    touch();
    if (RM) { setLevel(level() + 1); return; }
    const n = level(); if (n >= MAXN) { om = 0.5; kick(); return; }
    aim = (n + 1) * P + P * 0.12;                              // twist just past the next tooth; the spring settles it back on
    kick();
  };
  const downOne = () => {
    touch();
    if (RM) { setLevel(level() - 1); return; }
    const n = level(); if (n <= 0) return;
    lift = 1; escape = { below: (n - 1) * P + P * 0.55 };      // lift for one tooth, then let the pawl drop
    kick();
  };
  const press = () => {                                          // hold to release
    touch();
    if (RM) { holdT = setTimeout(() => { setLevel(0); }, 450); return; }
    escape = null; lift = 1; host.classList.add("is-holding"); kick();
  };
  const unpress = (short) => {
    clearTimeout(holdT);
    host.classList.remove("is-holding");
    if (RM) { if (short) setLevel(level() - 1); return; }
    if (short && level() > 0) { escape = { below: Math.max(0, level() - 1) * P + P * 0.55 }; kick(); return; }
    lift = 0; kick();
  };
  let pressAt = 0;
  const pDown = (el) => (e) => { if (e.button > 0) return; e.preventDefault(); pressAt = performance.now(); try { el.setPointerCapture(e.pointerId); } catch {} press(); };
  const pUp = (e) => { if (!pressAt) return; const short = performance.now() - pressAt < 180; pressAt = 0; unpress(short); };
  for (const el of [relBtn, leverHit]) {
    on(el, "pointerdown", pDown(el)); on(el, "pointerup", pUp); on(el, "pointercancel", pUp); on(el, "lostpointercapture", pUp);
  }
  on(relBtn, "keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); pressAt = performance.now(); press(); } });
  on(relBtn, "keyup", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); pUp(); } });
  on(relBtn, "click", (e) => e.preventDefault());

  on(hit, "keydown", (e) => {
    const k = e.key;
    if (k === "ArrowUp" || k === "ArrowRight") up();
    else if (k === "ArrowDown" || k === "ArrowLeft") downOne();
    else if (k === "Home" || k === "0") { touch(); if (RM) setLevel(0); else { lift = 1; escape = { below: P * 0.5 }; kick(); } }
    else if (k === "End") { touch(); if (RM) setLevel(MAXN); else { aim = MAXN * P + P * 0.12; kick(); } }
    else return;
    e.preventDefault();
  });

  // turn the wheel by hand (only clockwise gets anywhere: backwards lands on the pawl)
  const ang = (e) => { const m = svg.getScreenCTM(); if (!m) return null; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return Math.atan2(p.y - CY, p.x - CX); };
  on(hit, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); touch(); hit.focus({ preventScroll: true });
    try { hit.setPointerCapture(e.pointerId); } catch {}
    const a = ang(e); if (a === null) return;
    aim = null; om = 0; drag = { id: e.pointerId, a, t: performance.now(), v: 0 };
    host.classList.add("is-drag"); kick();
  });
  on(hit, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const a = ang(e); if (a === null) return;
    const now = performance.now(), dt = Math.max(1, now - drag.t) / 1000; drag.t = now;
    const da = Math.atan2(Math.sin(a - drag.a), Math.cos(a - drag.a)); drag.a = a;
    const prev = th;
    if (RM) {
      th = clamp(th + da, 0, (MAXN + 0.45) * P);
      if (th < prev && lift < 0.5) th = Math.max(th, Math.floor(prev / P + 1e-6) * P);
      y = prof(th + 1e-4); render(); return;
    }
    // substep so fast drags still ride every tooth
    const n = Math.max(1, Math.ceil(Math.abs(da) / 0.02));
    for (let i = 0; i < n; i++) { const pt = th; th += da / n; om = da / dt; step(1 / 480, pt); }
    drag.v = drag.v * 0.5 + ((th - prev) / dt) * 0.5;
    kick();
  });
  const endDrag = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    om = performance.now() - drag.t < 80 ? clamp(drag.v, -6, 12) : 0;
    try { hit.releasePointerCapture(drag.id); } catch {}
    drag = null; host.classList.remove("is-drag");
    if (RM) { th = Math.floor(th / P + 1e-6) * P; setLevel(th / P); return; }
    kick();
  };
  on(hit, "pointerup", endDrag); on(hit, "pointercancel", endDrag); on(hit, "lostpointercapture", endDrag);

  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn) {
      if (!synth) synth = createSynth();
      if (!synth) { soundOn = false; soundLabel.textContent = "No audio"; return; }
      synth.resume().then(() => { if (soundOn) synth.click(0.7); }).catch(() => {});
    } else if (synth) synth.suspend().catch(() => {});
    soundBtn.setAttribute("aria-checked", String(soundOn));
    soundLabel.textContent = soundOn ? "Sound on" : "Sound off";
  });

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT); clearTimeout(holdT);
    if (synth) { synth.close(); synth = null; }
    layer.replaceChildren(); barsEl.replaceChildren();
    if (art) art.style.backgroundImage = "";
    host.classList.remove("is-drag", "is-touched", "is-lifted", "is-holding", "is-muted");
    drag = null;
  };
}
