import { clamp, reduced } from "../../js/core.js";

// Metronome Tempo — a BPM input that is a Maelzel metronome.
// The rod is an inverted compound pendulum: a fixed counterweight M at D below the pivot and a sliding weight m at
// r above it give ω² = g(M·D − m·r)/(M·D² + m·r²). Raising the weight slows the swing; the printed scale is solved
// from the same formula (bisection), so the marks crowd and spread exactly as on the real thing. An escapement kick
// at every centre crossing tops the swing up to its amplitude, and each crossing is one beat (BPM = 60·ω/π).
// Grab the weight and your hand stops the rod while you slide; let go and it's pushed off again.

const G = 9.81, MD = 0.2 * 0.05, MDD = 0.2 * 0.05 * 0.05, m = 0.01;   // 200 g bob 5 cm below, 10 g slider
const P = { x: 150, y: 330 };
const A0 = 22;                              // swing amplitude, degrees
const MARKS = [40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 63, 66, 69, 72, 76, 80, 84, 88, 92, 96, 100, 104, 108, 112, 116, 120, 126, 132, 138, 144, 152, 160, 168, 176, 184, 192, 200, 208];
const NAMES = [[40, "largo", "broadly"], [60, "larghetto", "a little broad"], [66, "adagio", "at ease"], [76, "andante", "at a walking pace"], [108, "moderato", "moderately"], [120, "allegro", "fast, bright"], [168, "presto", "very fast"], [200, "prestissimo", "as fast as you dare"]];
const STEP = 1 / 240;
const LABELLED = [40, 50, 60, 72, 84, 96, 108, 120, 138, 160, 184, 208];

const bpmOf = (r) => { const w2 = (G * (MD - m * r)) / (MDD + m * r * r); return w2 > 0 ? (60 * Math.sqrt(w2)) / Math.PI : 0; };
const rOf = (bpm) => { let lo = 0.0, hi = MD / m; for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (bpmOf(mid) > bpm) lo = mid; else hi = mid; } return (lo + hi) / 2; };
const R_LO = rOf(208), R_HI = rOf(40);
const PX_LO = 52, PX_HI = 260;               // weight height above the pivot at 208 and 40 BPM
const pxOf = (r) => PX_LO + ((r - R_LO) / (R_HI - R_LO)) * (PX_HI - PX_LO);
const rOfPx = (px) => R_LO + ((px - PX_LO) / (PX_HI - PX_LO)) * (R_HI - R_LO);
const nameOf = (b) => { let n = NAMES[0]; for (const x of NAMES) if (b >= x[0]) n = x; return n; };
const NS = "http://www.w3.org/2000/svg";

function makeClick() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const out = ctx.createGain(); out.gain.value = 0.22; out.connect(ctx.destination);
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
  return {
    ctx,
    tick(accent) {
      const t = ctx.currentTime + 0.003;
      const n = ctx.createBufferSource(); n.buffer = buf; const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2200;
      const ng = ctx.createGain(); ng.gain.value = accent ? 0.9 : 0.6; n.connect(hp); hp.connect(ng); ng.connect(out); n.start(t);
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = accent ? 1580 : 1040;
      g.gain.setValueAtTime(accent ? 0.6 : 0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (accent ? 0.09 : 0.05));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.12);
    },
    close() { ctx.close().catch(() => {}); },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-metronome-tempo");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const svg = q("[data-mt-svg]"), defs = q("[data-mt-defs]"), caseG = q("[data-mt-case]"), scaleG = q("[data-mt-scale]");
  const rod = q("[data-mt-rod]"), weight = q("[data-mt-weight]"), lamp = q("[data-mt-lamp]");
  const bpmEl = q("[data-mt-bpm]"), nameEl = q("[data-mt-name]"), glossEl = q("[data-mt-gloss]"), readout = q("[data-mt-readout]"), live = q("[data-mt-live]");
  const beatsEl = q("[data-mt-beats]"), playBtn = q("[data-mt-play]"), tapBtn = q("[data-mt-tap]"), soundBtn = q("[data-mt-sound]"), soundLabel = q("[data-mt-sound-label]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  /* ---------- build case + scale (unique ids per mount) ---------- */
  const uid = "mt" + Math.random().toString(36).slice(2, 8);
  const mk = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
  const wood = mk("linearGradient", { id: uid + "-case", x1: "0", y1: "0", x2: "1", y2: "0" }, defs);
  mk("stop", { offset: "0", "stop-color": "#1b1a17" }, wood); mk("stop", { offset: ".45", "stop-color": "#34332e" }, wood); mk("stop", { offset: "1", "stop-color": "#141412" }, wood);
  const plate = mk("linearGradient", { id: uid + "-plate", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
  mk("stop", { offset: "0", "stop-color": "#ebe5d2" }, plate); mk("stop", { offset: ".55", "stop-color": "#f6f2e6" }, plate); mk("stop", { offset: "1", "stop-color": "#ddd5bd" }, plate);
  mk("path", { d: "M120 36 L180 36 L262 372 L38 372 Z", fill: `url(#${uid}-case)`, class: "mt-casebody" }, caseG);
  mk("path", { d: "M120 36 L134 36 L60 372 L38 372 Z", class: "mt-sheen" }, caseG);
  mk("path", { d: "M110 56 L190 56 L214 304 L86 304 Z", fill: `url(#${uid}-plate)`, class: "mt-front" }, caseG);
  mk("rect", { x: 30, y: 370, width: 240, height: 22, rx: 4, class: "mt-base" }, caseG);
  const pxToY = (px) => P.y - px;
  const cur = mk("rect", { x: 96, y: 0, width: 52, height: 10, rx: 2, class: "mt-cur" }, scaleG);
  for (let i = 0; i < MARKS.length; i++) {
    const b = MARKS[i], y = pxToY(pxOf(rOf(b))), major = LABELLED.includes(b);
    mk("line", { x1: major ? 125 : 130, x2: 145, y1: y.toFixed(2), y2: y.toFixed(2), class: "mt-tick" + (major ? " is-major" : "") }, scaleG);
    if (major) mk("text", { x: 122, y: (y + 2.8).toFixed(2), "text-anchor": "end" }, scaleG).textContent = String(b);
  }
  for (const [b, n] of NAMES) {
    if (b >= 200 || b === 60) continue;
    const y = pxToY(pxOf(rOf(b)));
    mk("line", { x1: 155, x2: 162, y1: y.toFixed(2), y2: y.toFixed(2), class: "mt-tick" }, scaleG);
    mk("text", { x: 165, y: (y + 2.8).toFixed(2), class: "mt-it" }, scaleG).textContent = n;
  }

  /* ---------- beats ---------- */
  const beats = clamp(parseInt(host.dataset.beats, 10) || 4, 1, 12);
  const dots = [];
  for (let i = 0; i < beats; i++) { const li = document.createElement("li"); if (i === 0) li.className = "is-accent-slot"; dots.push(li); }
  beatsEl.append(...dots);

  /* ---------- state ---------- */
  let r = rOf(clamp(parseFloat(host.dataset.bpm) || 96, 40, 208)), rv = 0, rTarget = r;
  let th = 0, tv = 0, running = false, held = false, beat = -1, lampT = 0, rmPhase = 0;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, booted = false;
  let shownBpm = -1, shownName = "", drag = null, taps = [], synth = null, soundOn = false;

  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const omega = () => (Math.PI * bpmOf(r)) / 60;

  const onBeat = () => {
    beat = (beat + 1) % beats;
    lampT = 0.09;
    dots.forEach((d, i) => { d.classList.toggle("is-on", i === beat); d.classList.toggle("is-accent", i === beat && beat === 0); });
    if (soundOn && synth) synth.tick(beat === 0);
    host.dispatchEvent(new CustomEvent("mt:beat", { bubbles: true, detail: { beat: beat + 1, accent: beat === 0 } }));
  };

  const texts = () => {
    const b = Math.round(bpmOf(r));
    if (b !== shownBpm) {
      shownBpm = b; bpmEl.textContent = String(b);
      if (readout) readout.textContent = `♩ = ${b}`;
      const [, n, gl] = nameOf(b);
      svg.setAttribute("aria-valuenow", String(b)); svg.setAttribute("aria-valuetext", `${b} beats per minute, ${n}`);
      if (n !== shownName) { const first = shownName === ""; shownName = n; nameEl.textContent = n; glossEl.textContent = gl; if (!first) say(`${n}, ${b} beats per minute`); }
      host.dispatchEvent(new CustomEvent("mt:change", { bubbles: true, detail: { bpm: b, name: n } }));
    }
  };

  const render = () => {
    rod.setAttribute("transform", `rotate(${th.toFixed(2)} ${P.x} ${P.y})`);
    const y = pxToY(pxOf(r));
    weight.setAttribute("transform", `translate(0 ${y.toFixed(2)})`);
    cur.setAttribute("transform", `translate(0 ${(y - 5).toFixed(2)})`);
    lamp.classList.toggle("is-on", lampT > 0);
    texts();
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    if (RM) { r = rTarget; rv = 0; }
    else { const k = 140, c = 2 * 0.85 * Math.sqrt(k); rv += (k * (rTarget - r) - c * rv) * h; r += rv * h; }
    r = clamp(r, R_LO - 0.01, R_HI + 0.01);
    if (lampT > 0) lampT -= h;
    if (RM) {
      th = 0; tv = 0;
      if (running) { const p0 = rmPhase; rmPhase += (bpmOf(r) / 60) * h; if (Math.floor(rmPhase) !== Math.floor(p0)) onBeat(); }
      return;
    }
    const w = omega();
    const prev = th;
    if (held) { tv += (-160 * th - 24 * tv) * h; }
    else if (running) { tv += (-w * w * th - 0.25 * tv) * h; }
    else { tv += (-w * w * th - 2.4 * tv) * h; }
    th += tv * h;
    if (running && !held && (prev < 0) !== (th < 0) && prev !== 0) {
      // escapement: top the swing back up to amplitude A0 at the crossing, then tick
      const want = w * A0, sgn = Math.sign(tv) || 1;
      tv = sgn * (Math.abs(tv) + (want - Math.abs(tv)) * 0.55);
      onBeat();
    }
  };
  const settled = () => !running && !drag && Math.abs(th) < 0.03 && Math.abs(tv) < 0.05 && Math.abs(rTarget - r) < 1e-4 && Math.abs(rv) < 1e-3 && lampT <= 0;

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 4) { th = 0; tv = 0; r = rTarget; render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  const push = () => { if (!RM && running && !held && Math.abs(tv) < omega() * A0 * 0.5) tv = (th > 0 ? -1 : 1) * omega() * A0 * 0.9; };
  const setRunning = (p) => {
    running = p;
    playBtn.setAttribute("aria-pressed", String(p)); playBtn.setAttribute("aria-label", p ? "Stop metronome" : "Start metronome");
    if (p) { beat = -1; rmPhase = 0.999; if (!RM) { th = th || -0.01; push(); } }
    else dots.forEach((d) => d.classList.remove("is-on", "is-accent"));
    kick();
  };
  const setBpm = (b) => { rTarget = rOf(clamp(b, 40, 208)); kick(); };

  /* ---------- pointer: grab the weight ---------- */
  const pxAt = (e) => { const rc = svg.getBoundingClientRect(), sc = rc.width / 300; return P.y - (e.clientY - rc.top) / sc;  };
  on(svg, "pointerdown", (e) => {
    if (e.button > 0) return;
    svg.focus({ preventScroll: true }); host.classList.remove("is-kbd");
    drag = { id: e.pointerId };
    held = true;
    try { svg.setPointerCapture(e.pointerId); } catch {}
    svg.classList.add("is-drag");
    rTarget = clamp(rOfPx(pxAt(e)), R_LO, R_HI);
    kick();
  });
  on(svg, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    rTarget = clamp(rOfPx(pxAt(e)), R_LO, R_HI);
    kick();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    try { svg.releasePointerCapture(drag.id); } catch {}
    drag = null; held = false; svg.classList.remove("is-drag");
    if (!running && booted) setRunning(true); else push();
    kick();
  };
  on(svg, "pointerup", release); on(svg, "pointercancel", release); on(svg, "lostpointercapture", release);

  on(svg, "keydown", (e) => {
    const b = Math.round(bpmOf(rTarget));
    const idx = MARKS.findIndex((x) => x >= b);
    let nb = null;
    switch (e.key) {
      case "ArrowUp": case "ArrowRight": nb = MARKS.find((x) => x > b) ?? 208; break;
      case "ArrowDown": case "ArrowLeft": nb = [...MARKS].reverse().find((x) => x < b) ?? 40; break;
      case "PageUp": nb = MARKS[Math.min(MARKS.length - 1, (idx < 0 ? MARKS.length - 1 : idx) + 10)]; break;
      case "PageDown": nb = MARKS[Math.max(0, (idx < 0 ? 0 : idx) - 10)]; break;
      case "Home": nb = 40; break;
      case "End": nb = 208; break;
      case " ": case "Enter": e.preventDefault(); host.classList.add("is-kbd"); setRunning(!running); return;
      default: return;
    }
    e.preventDefault(); host.classList.add("is-kbd");
    setBpm(nb);
  });

  on(playBtn, "click", () => setRunning(!running));
  on(tapBtn, "click", () => {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
    taps.push(now); if (taps.length > 5) taps.shift();
    tapBtn.classList.add("is-hit"); later(() => tapBtn.classList.remove("is-hit"), 90);
    if (taps.length >= 2) {
      const iv = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
      setBpm(Math.round(60000 / iv));
      if (!running) setRunning(true);
    }
  });
  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn && !synth) { synth = makeClick(); if (!synth) { soundOn = false; soundLabel.textContent = "No audio"; return; } }
    if (soundOn) synth.ctx.resume().catch(() => {});
    soundBtn.setAttribute("aria-pressed", String(soundOn));
    soundLabel.textContent = soundOn ? "Click on" : "Click off";
  });

  host.__mt = { set: setBpm, start: () => setRunning(true), stop: () => setRunning(false) };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible && !booted) { booted = true; if (!RM) setRunning(true); }
    else if (visible && !settled()) kick();
  });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });

  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    if (synth) { synth.close(); synth = null; }
    caseG.replaceChildren(); scaleG.replaceChildren(); defs.replaceChildren(); beatsEl.replaceChildren();
    host.classList.remove("is-kbd");
    delete host.__mt;
  };
}
