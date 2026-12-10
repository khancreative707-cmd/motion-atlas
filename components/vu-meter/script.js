import { clamp, reduced } from "../../js/core.js";

// VU Meter — a mic-check with a real moving-coil needle.
// The movement is a damped 2nd-order system x'' = ωn²(u − x) − 2ζωn·x' (ωn 13 rad/s, ζ 0.8: ~300 ms to 0 VU with a
// hair of overshoot, the IEC VU ballistics). u is the rectified programme level as a fraction of full scale, and the
// scale is voltage-true: deflection ∝ 10^(dB/20), so 0 VU sits at 71% of the swing and −20 is crammed at the left.
// Hard pins at both ends bounce the needle back (restitution 0.35). A peak lamp catches transients the slow needle
// can't show. The demo programme is synthesised (no microphone), and Web Audio is opt-in via the Monitor button.

const WN = 13, ZETA = 0.8;
const SWING = 46;                       // ± degrees of needle travel
const FULL = Math.pow(10, 3 / 20);      // +3 VU = full scale
const PIV = { x: 200, y: 258 };
const STEP = 1 / 120;
const DB_TICKS = [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3];
const STATES = [
  [-99, "barely a whisper", "Too quiet: turn the gain up."],
  [-10, "a little shy", "A little quiet."],
  [-3.5, "sitting pretty", "Level is good, sitting around zero."],
  [1.2, "too hot", "Too hot: peaking past zero, ease the gain off."],
];

const defl = (db) => Math.pow(10, db / 20) / FULL;           // dB → 0..1 of the swing
const toDb = (x) => (x <= 0.0005 ? -60 : 20 * Math.log10(x * FULL));
const ang = (x) => -SWING + 2 * SWING * x;
const polar = (r, a) => { const t = (a * Math.PI) / 180; return [PIV.x + r * Math.sin(t), PIV.y - r * Math.cos(t)]; };
const fmt = (v) => (v < 0 ? "−" : v > 0 ? "+" : "") + Math.abs(v);
const NS = "http://www.w3.org/2000/svg";

/* ---------- programme generators: return linear level, 1 = 0 VU ---------- */
function makeSource(kind, rnd) {
  if (kind === "drums") {
    let t = 0;
    const bpm = 112, beat = 60 / bpm;
    return (h) => {
      t += h;
      const b = t / beat, ib = Math.floor(b), fb = (b - ib) * beat;          // seconds since the beat
      const e8 = ((b * 2) % 1) * (beat / 2);                                    // since the 8th
      const kick = (ib % 4 === 0 || ib % 4 === 2 || (ib % 8 === 7 && b - ib > 0.5)) ? 1.05 * Math.exp(-fb / 0.11) : 0;
      const snare = (ib % 2 === 1) ? 0.95 * Math.exp(-fb / 0.13) : 0;
      const hat = 0.22 * Math.exp(-e8 / 0.035);
      return Math.min(2.2, kick + snare + hat + 0.05);
    };
  }
  if (kind === "room") {
    let n = 0;
    return (h) => { n += (rnd() - 0.5) * 0.02 - n * h * 2; return Math.pow(10, -19 / 20) * (1 + n); };
  }
  // voice: syllables with a speech-like rhythm, phrase pauses, and a little level drift
  let ph = 0, left = 0.2, dur = 0.2, amp = 0, inSyl = false, count = 0, wob = 0;
  return (h) => {
    left -= h;
    if (left <= 0) {
      if (inSyl) {
        inSyl = false; count++;
        if (count > 4 + rnd() * 5) { count = 0; left = 0.35 + rnd() * 0.6; } else left = 0.03 + rnd() * 0.12;
      } else {
        inSyl = true; dur = left = 0.09 + rnd() * 0.2; ph = 0;
        amp = Math.pow(10, (-2 + (rnd() + rnd() + rnd() - 1.5) * 4.2) / 20);
      }
    }
    if (!inSyl) return 0.02;
    ph += h; wob += (rnd() - 0.5) * 0.35 - wob * h * 18;
    const p = ph / dur;
    const env = p < 0.12 ? p / 0.12 : Math.pow(Math.sin(Math.PI * Math.min(1, 0.5 + (p - 0.12) / 1.76)), 0.7);
    return Math.max(0.02, amp * env * (1 + wob * 0.25));
  };
}

/* ---------- opt-in Web Audio monitor (no AudioContext until asked) ---------- */
function makeMonitor() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const master = ctx.createGain(); master.gain.value = 0.11; master.connect(ctx.destination);
  const env = ctx.createGain(); env.gain.value = 0; env.connect(master);
  // a muffled "voice": two detuned saws through a formant-ish band, plus breath noise
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1100; lp.Q.value = 3; lp.connect(env);
  const o1 = ctx.createOscillator(); o1.type = "sawtooth"; o1.frequency.value = 128;
  const o2 = ctx.createOscillator(); o2.type = "sawtooth"; o2.frequency.value = 193; o2.detune.value = 9;
  const og = ctx.createGain(); og.gain.value = 0.5; o1.connect(og); o2.connect(og); og.connect(lp);
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2400; bp.Q.value = 0.7;
  const ng = ctx.createGain(); ng.gain.value = 0.25; noise.connect(bp); bp.connect(ng); ng.connect(env);
  o1.start(); o2.start(); noise.start();
  let kind = "voice";
  return {
    ctx,
    set(kindNow, level, t) {
      if (kindNow !== kind) {
        kind = kindNow;
        og.gain.setTargetAtTime(kind === "voice" ? 0.5 : kind === "drums" ? 0.18 : 0, ctx.currentTime, 0.02);
        ng.gain.setTargetAtTime(kind === "voice" ? 0.25 : kind === "drums" ? 1 : 0.5, ctx.currentTime, 0.02);
        bp.frequency.setTargetAtTime(kind === "drums" ? 900 : 2400, ctx.currentTime, 0.02);
      }
      if (kind === "voice") o1.frequency.setTargetAtTime(118 + 30 * Math.sin(t * 2.3), ctx.currentTime, 0.05);
      env.gain.setTargetAtTime(Math.min(1.6, level), ctx.currentTime, 0.012);
    },
    mute() { env.gain.setTargetAtTime(0, ctx.currentTime, 0.03); },
    close() { try { o1.stop(); o2.stop(); noise.stop(); } catch {} ctx.close().catch(() => {}); },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-vu-meter");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const scale = q("[data-vu-scale]"), needle = q("[data-vu-needle]"), shadow = q("[data-vu-shadow]");
  const win = q("[data-vu-window]"), lamp = q(".vu-lamp");
  const numEl = q("[data-vu-num]"), stateEl = q("[data-vu-state]"), readout = q("[data-vu-readout]"), live = q("[data-vu-live]");
  const playBtn = q("[data-vu-play]"), soundBtn = q("[data-vu-sound]"), soundLabel = q("[data-vu-sound-label]");
  const gainIn = q("[data-vu-gain]"), gainOut = q("[data-vu-gain-out]");
  const srcBtns = [...host.querySelectorAll("[data-vu-src]")];
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  /* ---------- paint the scale once ---------- */
  const el = (tag, attrs, parent = scale) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
  const arcPath = (r, a0, a1) => { const [x0, y0] = polar(r, a0), [x1, y1] = polar(r, a1); return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
  el("path", { class: "vu-hotband", d: arcPath(193.5, ang(defl(0)), ang(1)) });
  el("path", { class: "vu-hotband-edge", d: arcPath(197, ang(defl(0)), ang(1)) });
  el("path", { class: "vu-arc", d: arcPath(190, -SWING, SWING) });
  el("path", { class: "vu-arc", d: arcPath(168, -SWING, SWING), opacity: ".45" });
  for (let db = -20; db <= 3; db += db < -10 ? 2 : db < -3 ? 1 : 0.5) {
    if (DB_TICKS.includes(db)) continue;
    const a = ang(defl(db)); const [x0, y0] = polar(190, a), [x1, y1] = polar(196, a);
    el("line", { class: "vu-tick is-minor", x1: x0, y1: y0, x2: x1, y2: y1 });
  }
  for (const db of DB_TICKS) {
    const a = ang(defl(db)); const [x0, y0] = polar(190, a), [x1, y1] = polar(201, a), [tx, ty] = polar(212, a);
    el("line", { class: "vu-tick", x1: x0, y1: y0, x2: x1, y2: y1 });
    const t = el("text", { class: "vu-lbl" + (db > 0 ? " is-hot" : ""), x: tx.toFixed(1), y: (ty + 4).toFixed(1), "text-anchor": "middle" });
    t.textContent = db === 0 ? "0" : fmt(db);
  }
  for (let p = 0; p <= 100; p += 20) {
    const a = ang(p / 100); const [x0, y0] = polar(168, a), [x1, y1] = polar(173, a), [tx, ty] = polar(158, a);
    el("line", { class: "vu-tick is-minor", x1: x0, y1: y0, x2: x1, y2: y1 });
    const t = el("text", { class: "vu-pct", x: tx.toFixed(1), y: (ty + 3).toFixed(1), "text-anchor": "middle" }); t.textContent = String(p);
  }

  /* ---------- state ---------- */
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let kind = host.dataset.source || "voice";
  let src = makeSource(kind, rnd);
  let gainDb = clamp(parseFloat(host.dataset.gain) || 0, -12, 12);
  let playing = false, fed = null;
  let x = 0, v = 0, avg = 0, peak = 0, peakHold = 0, simT = 0, lastLevel = 0;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0;
  let shownNum = null, shownState = -1, pendState = -1, pendSince = 0, textT = 0, lastSaid = -1;
  let monitor = null, soundOn = false;

  const stateOf = (db) => { let s = 0; for (let i = 0; i < STATES.length; i++) if (db >= STATES[i][0]) s = i; return s; };

  const render = () => {
    const a = ang(x);
    needle.setAttribute("transform", `rotate(${a.toFixed(2)} ${PIV.x} ${PIV.y})`);
    shadow.setAttribute("transform", `translate(4 5) rotate(${a.toFixed(2)} ${PIV.x} ${PIV.y})`);
    lamp.style.setProperty("--vu-lamp", peak.toFixed(3));
  };

  const text = (now, force) => {
    if (!force && now - textT < 120) return;
    textT = now;
    const db = Math.round(clamp(toDb(Math.max(0, x)), -20, 3));
    if (db !== shownNum) { shownNum = db; numEl.textContent = db <= -20 ? "−20" : fmt(db); if (readout) readout.textContent = `${db <= -20 ? "−∞" : fmt(db)} vu`; }
    const s = playing || fed !== null ? stateOf(toDb(avg)) : 0;
    if (s !== pendState) { pendState = s; pendSince = now; }
    if (s !== shownState && (force || now - pendSince > 650)) {
      shownState = s; stateEl.textContent = playing || fed !== null ? STATES[s][1] : "standing by";
      host.classList.toggle("is-hot", s === 3 && (playing || fed !== null));
      host.dispatchEvent(new CustomEvent("vu:level", { bubbles: true, detail: { vu: db, state: STATES[s][1] } }));
    }
    if (live && shownState === pendState && now - pendSince > 1300 && lastSaid !== shownState && (playing || fed !== null)) { lastSaid = shownState; live.textContent = STATES[shownState][2]; }
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    simT += h;
    let lvl = 0;
    if (fed !== null) lvl = fed;
    else if (playing) lvl = src(h);
    lvl *= Math.pow(10, gainDb / 20);
    lastLevel = lvl;
    const u = lvl / FULL;
    avg += (u - avg) * (1 - Math.exp(-h / (u > avg ? 0.12 : 1.4)));   // programme level: fast attack, slow release
    if (lvl > Math.pow(10, 3.5 / 20)) { peak = 1; peakHold = 0.45; }
    else if (peakHold > 0) peakHold -= h; else peak *= Math.exp(-h / 0.09);
    if (RM) { x += (Math.min(1, avg) - x) * (1 - Math.exp(-h / 0.35)); v = 0; return; }
    v += (WN * WN * (u - x) - 2 * ZETA * WN * v) * h;
    x += v * h;
    if (x > 1.04) { x = 1.04; if (v > 0) v = -v * 0.35; }
    if (x < -0.012) { x = -0.012; if (v < 0) v = -v * 0.35; }
  };

  const settled = () => !playing && fed === null && Math.abs(x) < 0.002 && Math.abs(v) < 0.01 && peak < 0.01;

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render(); text(t);
    if (soundOn && monitor) { if (playing) monitor.set(kind, lastLevel, simT); else monitor.mute(); }
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 6) { x = 0; v = 0; peak = 0; render(); text(t, true); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  /* ---------- controls ---------- */
  const setPlaying = (p) => {
    playing = p;
    playBtn.setAttribute("aria-pressed", String(p));
    playBtn.setAttribute("aria-label", p ? "Pause demo signal" : "Play demo signal");
    host.classList.toggle("is-on", p);
    if (!p) { if (monitor) monitor.mute(); avg = 0; }
    lastSaid = -1; shownState = -1;
    text(performance.now(), true);
    kick();
  };
  on(playBtn, "click", () => setPlaying(!playing));

  const setKind = (k, focus) => {
    kind = k; src = makeSource(k, rnd);
    srcBtns.forEach((b) => { const sel = b.dataset.vuSrc === k; b.setAttribute("aria-checked", String(sel)); b.tabIndex = sel ? 0 : -1; if (sel && focus) b.focus(); });
    lastSaid = -1;
    if (!playing) setPlaying(true);
  };
  srcBtns.forEach((b, i) => {
    on(b, "click", () => setKind(b.dataset.vuSrc));
    on(b, "keydown", (e) => {
      const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!d) return; e.preventDefault();
      setKind(srcBtns[(i + d + srcBtns.length) % srcBtns.length].dataset.vuSrc, true);
    });
  });

  const syncGain = () => {
    gainIn.value = String(gainDb);
    const s = (gainDb > 0 ? "+" : gainDb < 0 ? "−" : "+") + Math.abs(gainDb) + " dB";
    gainOut.textContent = s; gainIn.setAttribute("aria-valuetext", s.replace("−", "minus "));
    gainIn.style.setProperty("--vu-g", ((gainDb + 12) / 24 * 100).toFixed(1) + "%");
  };
  on(gainIn, "input", () => { gainDb = clamp(parseFloat(gainIn.value) || 0, -12, 12); syncGain(); lastSaid = -1; kick(); });

  const knock = (strength = 1) => {
    if (RM) return;
    v += (rnd() < 0.5 ? -1 : 1) * (1.6 + rnd() * 1.6) * strength;
    win.animate?.([{ transform: "translateY(0)" }, { transform: "translateY(1.5px)" }, { transform: "translateY(0)" }], { duration: 160, easing: "ease-out" });
    kick();
  };
  on(win, "pointerdown", (e) => { if (e.button > 0) return; knock(); });
  on(win, "keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); knock(); } });

  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn && !monitor) { monitor = makeMonitor(); if (!monitor) { soundOn = false; soundLabel.textContent = "No audio"; return; } }
    if (soundOn) monitor.ctx.resume().catch(() => {}); else if (monitor) monitor.mute();
    soundBtn.setAttribute("aria-pressed", String(soundOn));
    soundLabel.textContent = soundOn ? "Monitor on" : "Monitor off";
  });

  /* ---------- product hook: feed your own level ---------- */
  host.__vu = { feed(level) { fed = level == null ? null : Math.max(0, +level || 0); kick(); }, play: () => setPlaying(true), pause: () => setPlaying(false) };

  /* ---------- lifecycle ---------- */
  let booted = false;
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible) {
      if (!RM && !playing && !booted) { booted = true; setPlaying(true); }
      else if (!settled()) kick();
    } else if (monitor) monitor.mute();
  });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); else if (document.hidden && monitor) monitor.mute(); });

  syncGain(); render(); text(performance.now(), true);
  stateEl.textContent = "standing by";

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    if (monitor) { monitor.close(); monitor = null; }
    scale.replaceChildren();
    host.classList.remove("is-on", "is-hot");
    delete host.__vu;
  };
}
