import { clamp, reduced } from "../../js/core.js";

// Ship's Telegraph Shuttle — an engine-order telegraph as a J/K/L shuttle control.
// The handle is a weighted lever: while dragged its angle chases a detent-shaped copy of the pointer angle
// (φ − a·sin(2πφ/S), so it sticks in each notch) through a stiff, slightly lagging spring; on release an
// underdamped spring clunks it into the nearest notch with an overshoot. The order is then "rung down": after a
// beat the engine room's answer pointer swings over on its own soft spring, the bell rings twice, and only then
// does the transport ramp toward the new rate with first-order inertia (τ ≈ 0.9 s). Sound is opt-in Web Audio.

const NS = "http://www.w3.org/2000/svg";
const P = { x: 220, y: 250 };
const N = 7, S = 22.857;                 // seven orders across ±80°
const NAMES = ["Full astern", "Half astern", "Slow astern", "Stop", "Slow ahead", "Half ahead", "Full ahead"];
const SHORT = ["FULL", "HALF", "SLOW", "STOP", "SLOW", "HALF", "FULL"];
const ANSWER_DELAY = 520, INERTIA = 0.9, PX_PER_SEC = 46, FRAME_W = 92;
const STEP = 1 / 120;

const polar = (r, a) => { const t = (a * Math.PI) / 180; return [P.x + r * Math.sin(t), P.y - r * Math.cos(t)]; };
const f2 = (n) => n.toFixed(2);
const wedge = (r0, r1, a0, a1) => { const [x0, y0] = polar(r1, a0), [x1, y1] = polar(r1, a1), [x2, y2] = polar(r0, a1), [x3, y3] = polar(r0, a0);
  return `M${f2(x0)} ${f2(y0)}A${r1} ${r1} 0 0 1 ${f2(x1)} ${f2(y1)}L${f2(x2)} ${f2(y2)}A${r0} ${r0} 0 0 0 ${f2(x3)} ${f2(y3)}Z`; };
const angOf = (i) => (i - 3) * S;
const rateTxt = (v) => (v === 0 ? "0×" : (v < 0 ? "−" : "") + Math.abs(v) + "×");
const IMGS = ["ocean", "dunes", "forest", "night", "stars", "concrete", "glass", "hall"];

function makeBell() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const out = ctx.createGain(); out.gain.value = 0.16; out.connect(ctx.destination);
  const strike = (t) => {
    for (const [f, a, d] of [[1760, 0.5, 1.4], [2680, 0.26, 0.9], [4150, 0.12, 0.45], [880, 0.1, 1.1]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05);
    }
  };
  const clunk = (t) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.09);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.14);
  };
  return { ctx, ring(n = 2) { const t = ctx.currentTime + 0.01; for (let i = 0; i < n; i++) strike(t + i * 0.2); }, clunk() { clunk(ctx.currentTime + 0.005); }, close() { ctx.close().catch(() => {}); } };
}

export default function mount(root) {
  const host = root.querySelector(".ma-ship-telegraph");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const dial = q("[data-st-dial]"), defs = q("[data-st-defs]"), face = q("[data-st-face]");
  const handle = q("[data-st-handle]"), answerEl = q("[data-st-answer]"), bell = q("[data-st-bell]");
  const nameEl = q("[data-st-name]"), rateEl = q("[data-st-rate]"), statusEl = q("[data-st-status]"), readout = q("[data-st-readout]");
  const strip = q("[data-st-strip]"), tcEl = q("[data-st-tc]"), speedEl = q("[data-st-speed]"), live = q("[data-st-live]");
  const soundBtn = q("[data-st-sound]"), soundLabel = q("[data-st-sound-label]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  const speeds = (host.dataset.speeds || "-4,-2,-1,0,1,2,4").split(",").map(Number).slice(0, N);
  while (speeds.length < N) speeds.push(0);

  /* ---------- build the face once (unique gradient ids per mount) ---------- */
  const uid = "st" + Math.random().toString(36).slice(2, 8);
  const mk = (tag, attrs, parent = face) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
  const paper = mk("radialGradient", { id: uid + "-paper", cx: "50%", cy: "100%", r: "100%" }, defs);
  mk("stop", { offset: "0", "stop-color": "#fdfaf0" }, paper); mk("stop", { offset: ".62", "stop-color": "#f1ecdc" }, paper); mk("stop", { offset: "1", "stop-color": "#d8d0b6" }, paper);
  const bez = mk("linearGradient", { id: uid + "-bez", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
  mk("stop", { offset: "0", "stop-color": "#3a3934" }, bez); mk("stop", { offset: "1", "stop-color": "#151513" }, bez);
  const semi = (r) => { const [x0, y0] = polar(r, -90), [x1, y1] = polar(r, 90); return `M${f2(x0)} ${f2(y0)}A${r} ${r} 0 0 1 ${f2(x1)} ${f2(y1)}Z`; };
  mk("path", { d: semi(210) + `M${P.x - 210} ${P.y}h420v36a4 4 0 0 1 -4 4h-412a4 4 0 0 1 -4 -4z`, fill: `url(#${uid}-bez)`, class: "st-bezel" });
  mk("path", { d: semi(197), fill: `url(#${uid}-paper)` });
  mk("path", { d: wedge(187, 197, -80, 0), class: "st-band-astern" });
  mk("path", { d: wedge(187, 197, 0, 80), class: "st-band-ahead" });
  const sectors = [], labels = [];
  for (let i = 0; i < N; i++) {
    const a = angOf(i);
    sectors.push(mk("path", { d: wedge(112, 186, a - S / 2 + 0.6, a + S / 2 - 0.6), class: "st-sector", "fill-opacity": "0" }));
  }
  for (let i = 0; i <= N; i++) { const a = -80 + i * S; const [x0, y0] = polar(112, a), [x1, y1] = polar(187, a); mk("line", { x1: f2(x0), y1: f2(y0), x2: f2(x1), y2: f2(y1), class: "st-hair" }); }
  mk("path", { d: wedge(80, 108, -80, 80), fill: "none", class: "st-hair" });
  for (let i = 0; i < N; i++) {
    const a = angOf(i), [x, y] = polar(150, a);
    const t = mk("text", { x: f2(x), y: f2(y + 4.5), "text-anchor": "middle", transform: `rotate(${f2(a)} ${f2(x)} ${f2(y)})`, class: "st-olbl" + (i === 3 ? " is-stop" : "") });
    t.textContent = SHORT[i]; labels.push(t);
    const [rx, ry] = polar(93, a);
    const r = mk("text", { x: f2(rx), y: f2(ry + 3), "text-anchor": "middle", transform: `rotate(${f2(a)} ${f2(rx)} ${f2(ry)})`, class: "st-rlbl" });
    r.textContent = rateTxt(speeds[i]);
  }
  mk("text", { x: 62, y: 236, "text-anchor": "middle", class: "st-side-lbl" }).textContent = "astern";
  mk("text", { x: 378, y: 236, "text-anchor": "middle", class: "st-side-lbl" }).textContent = "ahead";
  mk("text", { x: 400, y: 274, "text-anchor": "end", class: "st-plate-lbl" }).textContent = "ENGINE ROOM";
  mk("text", { x: 78, y: 274, class: "st-plate-lbl" }).textContent = "ANSWER";

  /* ---------- filmstrip ---------- */
  const frames = [];
  for (let k = 0; k < 2; k++) for (const n of IMGS) {
    const f = document.createElement("span"); f.className = "st-frame";
    const i = document.createElement("i"); i.style.backgroundImage = `url("${new URL(`../../assets/img/${n}-sm.webp`, import.meta.url).href}")`;
    f.append(i); frames.push(f);
  }
  strip.append(...frames);
  const loopW = IMGS.length * FRAME_W;

  /* ---------- state ---------- */
  let order = clamp(parseInt(host.dataset.order, 10) || 4, 0, N - 1);
  let th = angOf(order), w = 0, thTarget = th;            // handle
  let ans = angOf(order), aw = 0, ansTarget = ans, answered = order, waiting = false;
  let v = speeds[order], vt = speeds[order], pos = 0;     // transport
  let drag = null, raf = 0, last = 0, acc = 0, visible = true, quiet = 0, lit = -1, landed = true;
  let ansTimer = 0, synth = null, soundOn = false;

  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const sfx = (k, n) => { if (soundOn && synth) k === "ring" ? synth.ring(n) : synth.clunk(); };

  const tc = (sec) => {
    const total = Math.max(0, 84 + sec), fr = Math.floor((total % 1) * 24), s = Math.floor(total) % 60, m = Math.floor(total / 60) % 60, hh = Math.floor(total / 3600);
    const p2 = (n) => String(n).padStart(2, "0");
    return `${p2(hh)}:${p2(m)}:${p2(s)}:${p2(fr)}`;
  };

  const render = () => {
    handle.setAttribute("transform", `rotate(${th.toFixed(2)} ${P.x} ${P.y})`);
    answerEl.setAttribute("transform", `rotate(${ans.toFixed(2)} ${P.x} ${P.y})`);
    const near = clamp(Math.round(th / S) + 3, 0, N - 1);
    if (near !== lit) {
      if (lit >= 0) { sectors[lit].setAttribute("fill-opacity", "0"); sectors[lit].classList.remove("is-on"); }
      lit = near; sectors[lit].setAttribute("fill-opacity", "1"); sectors[lit].classList.add("is-on");
    }
    const off = -(((pos * PX_PER_SEC) % loopW) + loopW) % loopW;
    strip.style.transform = `translate3d(${off.toFixed(1)}px,0,0)`;
    tcEl.textContent = tc(pos);
    speedEl.textContent = (v < -0.004 ? "−" : "") + Math.abs(v).toFixed(2) + "×";
  };

  const texts = () => {
    nameEl.textContent = NAMES[order]; rateEl.textContent = rateTxt(speeds[order]);
    dial.setAttribute("aria-valuenow", String(order));
    dial.setAttribute("aria-valuetext", `${NAMES[order]}, ${rateTxt(speeds[order]).replace("−", "minus ")}${waiting ? ", waiting for the engine room" : ""}`);
    statusEl.textContent = waiting ? "ringing the engine room…" : "engine room answered";
    if (readout) readout.textContent = `${waiting ? "rung" : "answered"} · ${NAMES[order].toLowerCase()}`;
    host.classList.toggle("is-waiting", waiting);
  };

  /* ---------- orders ---------- */
  const commit = (i) => {
    i = clamp(i, 0, N - 1);
    thTarget = angOf(i);
    if (i === order && !waiting) return;
    order = i; waiting = true; texts();
    host.dispatchEvent(new CustomEvent("st:order", { bubbles: true, detail: { index: i, name: NAMES[i], speed: speeds[i] } }));
    clearTimeout(ansTimer); timers.delete(ansTimer);
    ansTimer = later(() => { ansTarget = angOf(order); if (RM) { ans = ansTarget; aw = 0; } kick(); }, ANSWER_DELAY);
    kick();
  };
  const doAnswer = () => {
    waiting = false; answered = order; vt = speeds[order];
    texts();
    bell.classList.remove("is-ringing"); void bell.getBBox?.(); if (!RM) requestAnimationFrame(() => bell.classList.add("is-ringing")); else bell.classList.add("is-ringing");
    later(() => bell.classList.remove("is-ringing"), 1100);
    sfx("ring", Math.abs(order - 3) === 3 ? 3 : 2);
    say(`Engine room answered: ${NAMES[order]}, ${rateTxt(speeds[order]).replace("−", "minus ")}.`);
    host.dispatchEvent(new CustomEvent("st:answer", { bubbles: true, detail: { index: order, name: NAMES[order], speed: speeds[order] } }));
    kick();
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    // handle
    let k, c;
    if (drag) { const phi = drag.phi, pd = phi - 0.32 * (S / (2 * Math.PI)) * Math.sin((2 * Math.PI * phi) / S); thTarget = pd; k = 700; c = 2 * 0.75 * Math.sqrt(k); }
    else { k = 380; c = 2 * 0.3 * Math.sqrt(k); }
    if (RM && !drag) { th = thTarget; w = 0; }
    else {
      w += (k * (thTarget - th) - c * w) * h; th += w * h;
      if (th > 84) { th = 84; w = -w * 0.3; } if (th < -84) { th = -84; w = -w * 0.3; }
    }
    if (!drag && !landed && Math.abs(th - thTarget) < 0.4) { landed = true; sfx("clunk"); }
    // answer pointer
    if (!RM) { const ka = 55, ca = 2 * 0.48 * Math.sqrt(ka); aw += (ka * (ansTarget - ans) - ca * aw) * h; ans += aw * h; }
    if (waiting && ansTarget === angOf(order) && Math.abs(ans - ansTarget) < 0.8 && Math.abs(aw) < 6) doAnswer();
    // transport
    v += (vt - v) * (1 - Math.exp(-h / (RM ? 0.15 : INERTIA)));
    if (Math.abs(v - vt) < 0.002) v = vt;
    pos += v * h;
  };
  const settled = () => !drag && !waiting && v === 0 && vt === 0 && Math.abs(th - thTarget) < 0.02 && Math.abs(w) < 0.05 && Math.abs(ans - ansTarget) < 0.02 && Math.abs(aw) < 0.05;

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 4) { th = thTarget; ans = ansTarget; w = aw = 0; render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  /* ---------- pointer ---------- */
  const angleAt = (e) => {
    const r = dial.getBoundingClientRect(), sc = r.width / 440;
    const dx = e.clientX - (r.left + P.x * sc), dy = e.clientY - (r.top + P.y * sc);
    return clamp((Math.atan2(dx, -dy) * 180) / Math.PI, -84, 84);
  };
  on(dial, "pointerdown", (e) => {
    if (e.button > 0) return;
    dial.focus({ preventScroll: true });
    host.classList.remove("is-kbd");
    drag = { id: e.pointerId, phi: angleAt(e) };
    landed = false;
    try { dial.setPointerCapture(e.pointerId); } catch {}
    dial.classList.add("is-drag");
    if (RM) { th = drag.phi; }
    kick();
  });
  on(dial, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.phi = angleAt(e);
    if (RM) { th = clamp(drag.phi, -80, 80); render(); }
    kick();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    try { dial.releasePointerCapture(drag.id); } catch {}
    drag = null; dial.classList.remove("is-drag");
    landed = false;
    commit(Math.round(th / S) + 3);
    kick();
  };
  on(dial, "pointerup", release); on(dial, "pointercancel", release); on(dial, "lostpointercapture", release);

  on(dial, "keydown", (e) => {
    let i = null;
    switch (e.key) {
      case "ArrowRight": case "ArrowUp": case "l": case "L": i = order + 1; break;
      case "ArrowLeft": case "ArrowDown": case "j": case "J": i = order - 1; break;
      case "k": case "K": case " ": i = 3; break;
      case "Home": i = 0; break;
      case "End": i = N - 1; break;
      default: return;
    }
    e.preventDefault();
    host.classList.add("is-kbd");
    landed = false;
    commit(i);
  });

  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn && !synth) { synth = makeBell(); if (!synth) { soundOn = false; soundLabel.textContent = "No audio"; return; } }
    if (soundOn) synth.ctx.resume().then(() => soundOn && synth && synth.ring(1)).catch(() => {});
    soundBtn.setAttribute("aria-pressed", String(soundOn));
    soundLabel.textContent = soundOn ? "Bell on" : "Bell off";
  });

  host.__st = { set: (i) => { landed = false; commit(i); }, answer: () => { ansTarget = angOf(order); ans = RM ? ansTarget : ans; kick(); } };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });

  texts(); render(); kick();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    if (synth) { synth.close(); synth = null; }
    face.replaceChildren(); defs.replaceChildren(); strip.replaceChildren();
    host.classList.remove("is-waiting", "is-kbd");
    delete host.__st;
  };
}
