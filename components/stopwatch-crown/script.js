import { reduced } from "../../js/core.js";

// Stopwatch Crown — a split-seconds (rattrapante) chronograph as a lap timer.
// Time comes from performance.now(); the hands show it through an escapement: the target angle only advances in
// 1/BEAT s steps, and each hand chases its target on a stiff, underdamped spring (θ'' = K(θ* − θ) − 2ζ√K·θ'), so
// every beat is a tiny flick with a ring-down. The split hand rides on the seconds hand until you press split, then
// stops dead; pressing again lets it snap back onto its twin through the same spring. Reset is the heart-cam hammer:
// each hand's target becomes zero by the SHORT way round, and the spring makes it bounce at twelve.

const HAND_K = 2600, HAND_ZETA = 0.42, HOME_K = 420, HOME_ZETA = 0.36, STEP = 1 / 480;
const NS = "http://www.w3.org/2000/svg";
const pad = (n, w = 2) => String(n).padStart(w, "0");
const fmt = (ms) => { const t = Math.max(0, ms) / 1000, m = Math.floor(t / 60), s = Math.floor(t % 60), d = Math.floor((t * 10) % 10); return { main: `${pad(m)}:${pad(s)}`, frac: `.${d}`, all: `${pad(m)}:${pad(s)}.${d}` }; };
const pol = (r, a) => { const t = (a * Math.PI) / 180; return [r * Math.sin(t), -r * Math.cos(t)]; };
const f2 = (n) => n.toFixed(2);

function makeTick() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const out = ctx.createGain(); out.gain.value = 0.18; out.connect(ctx.destination);
  const blip = (f, a, d) => { const t = ctx.currentTime + 0.002, o = ctx.createOscillator(), g = ctx.createGain(); o.type = "square"; o.frequency.value = f; g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.01); };
  return { ctx, tick: () => blip(5200, 0.05, 0.008), click: () => { blip(1800, 0.3, 0.02); blip(3400, 0.15, 0.012); }, close: () => ctx.close().catch(() => {}) };
}

export default function mount(root) {
  const host = root.querySelector(".ma-stopwatch-crown");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const face = q("[data-sw-face]"), defs = q("[data-sw-defs]"), dial = q("[data-sw-dial]");
  const secH = q("[data-sw-sec]"), splitH = q("[data-sw-splithand]"), minH = q("[data-sw-min]");
  const crown = q("[data-sw-start]"), splitP = q("[data-sw-split]"), resetP = q("[data-sw-reset]");
  const startB = q("[data-sw-start2]"), splitB = q("[data-sw-split2]"), resetB = q("[data-sw-reset2]"), soundBtn = q("[data-sw-sound]"), soundLabel = q("[data-sw-sound-label]");
  const timeEl = q("[data-sw-time]"), stateEl = q("[data-sw-state]"), lapsEl = q("[data-sw-laps]"), readout = q("[data-sw-readout]"), live = q("[data-sw-live]");
  const RM = reduced();
  const BEAT = Math.max(2, Math.min(10, parseInt(host.dataset.beat, 10) || 8));
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const mk = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };

  /* ---------- dial, once ---------- */
  const uid = "sw" + Math.random().toString(36).slice(2, 8);
  const steel = mk("linearGradient", { id: uid + "-case", x1: "0", y1: "0", x2: "1", y2: "1" }, defs);
  [["0", "#d9d6cc"], [".3", "#77746a"], [".55", "#2b2a26"], [".8", "#a9a69b"], ["1", "#4a4943"]].forEach(([o, c]) => mk("stop", { offset: o, "stop-color": c }, steel));
  const enamel = mk("radialGradient", { id: uid + "-dial", cx: "50%", cy: "40%", r: "65%" }, defs);
  [["0", "#fbf8ef"], [".85", "#efe8d4"], ["1", "#ddd5bd"]].forEach(([o, c]) => mk("stop", { offset: o, "stop-color": c }, enamel));
  mk("circle", { r: 118, fill: `url(#${uid}-case)` }, dial);
  mk("circle", { r: 108, fill: "#1b1a17" }, dial);
  mk("circle", { r: 105, fill: `url(#${uid}-dial)` }, dial);
  for (let i = 0; i < 300; i++) {
    const a = (i / 300) * 360, s5 = i % 25 === 0, s1 = i % 5 === 0;
    if (!s1 && i % 2) continue;                                    // fifths of a second, every other one
    const [x0, y0] = pol(103, a), [x1, y1] = pol(s5 ? 91 : s1 ? 96 : 100, a);
    mk("line", { x1: f2(x0), y1: f2(y0), x2: f2(x1), y2: f2(y1), class: "sw-tick" + (s5 ? " is-5" : "") }, dial);
  }
  for (let s = 5; s <= 60; s += 5) { const a = s * 6, [x, y] = pol(81, a); mk("text", { x: f2(x), y: f2(y + 3.2), "text-anchor": "middle", class: "sw-num" }, dial).textContent = String(s); }
  // 30-minute register at 6 o'clock
  const SUB = { x: 0, y: 44, r: 24 };
  mk("circle", { cx: SUB.x, cy: SUB.y, r: SUB.r, fill: "none", stroke: "#171714", "stroke-width": ".6" }, dial);
  for (let m = 0; m < 30; m++) { const a = m * 12, [x0, y0] = pol(SUB.r, a), [x1, y1] = pol(m % 5 ? SUB.r - 3 : SUB.r - 5.5, a); mk("line", { x1: f2(SUB.x + x0), y1: f2(SUB.y + y0), x2: f2(SUB.x + x1), y2: f2(SUB.y + y1), class: "sw-tick" + (m % 5 ? "" : " is-5") }, dial); }
  for (const m of [10, 20, 30]) { const a = (m % 30) * 12, [x, y] = pol(SUB.r - 11, a); mk("text", { x: f2(SUB.x + x), y: f2(SUB.y + y + 2), "text-anchor": "middle", class: "sw-subnum" }, dial).textContent = String(m); }
  mk("text", { x: 0, y: -40, "text-anchor": "middle", class: "sw-brand" }, dial).textContent = "Atlas";
  mk("text", { x: 0, y: -31, "text-anchor": "middle", class: "sw-small" }, dial).textContent = "RATTRAPANTE";
  minH.setAttribute("transform", `translate(${SUB.x} ${SUB.y})`);

  /* ---------- state ---------- */
  let running = false, base = 0, t0 = 0;               // elapsed = base + (now − t0) while running
  let splitAt = null, laps = [], lastLapTotal = 0;
  const H = { sec: { a: 0, v: 0, T: 0 }, spl: { a: 0, v: 0, T: 0 }, min: { a: 0, v: 0, T: 0 } };
  let homing = false, raf = 0, last = 0, acc = 0, visible = true, quiet = 0, lastBeatN = -1, synth = null, soundOn = false;

  const elapsed = () => base + (running ? performance.now() - t0 : 0);
  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const sfx = (k) => { if (soundOn && synth) synth[k](); };

  const targets = () => {
    if (homing) return;
    const e = elapsed() / 1000;
    const beats = Math.floor(e * BEAT);
    if (running && beats !== lastBeatN) { if (lastBeatN >= 0) sfx("tick"); lastBeatN = beats; }
    const secTotal = beats / BEAT;                                   // escapement: whole beats only
    H.sec.T = secTotal * 6;                                          // unwrapped degrees
    H.min.T = Math.floor(e / 60) * 12;                               // minute register jumps once a minute
    H.spl.T = splitAt !== null ? (Math.floor((splitAt / 1000) * BEAT) / BEAT) * 6 : H.sec.T;
  };

  const step = (h) => {
    for (const k of ["sec", "spl", "min"]) {
      const o = H[k];
      if (RM) { o.a = o.T; o.v = 0; continue; }
      const K = homing ? HOME_K : HAND_K, z = homing ? HOME_ZETA : HAND_ZETA;
      o.v += (K * (o.T - o.a) - 2 * z * Math.sqrt(K) * o.v) * h;
      o.a += o.v * h;
    }
  };
  const settledHands = () => ["sec", "spl", "min"].every((k) => Math.abs(H[k].T - H[k].a) < 0.02 && Math.abs(H[k].v) < 0.5);

  const render = () => {
    secH.setAttribute("transform", `rotate(${f2(H.sec.a)})`);
    splitH.setAttribute("transform", `rotate(${f2(H.spl.a)})`);
    minH.setAttribute("transform", `translate(${SUB.x} ${SUB.y}) rotate(${f2(H.min.a)})`);
    const f = fmt(elapsed());
    timeEl.firstChild.nodeValue = f.main; timeEl.lastChild.textContent = f.frac;
    face.setAttribute("aria-label", `${f.all} elapsed`);
  };

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    targets();
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    if (homing && settledHands()) {
      homing = false;
      for (const k in H) { H[k].a = H[k].T = 0; H[k].v = 0; }
      render();
    }
    quiet = !running && !homing && settledHands() ? quiet + 1 : 0;
    if (quiet > 4) return;
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  const press = (p) => { p.classList.add("is-down"); later(() => p.classList.remove("is-down"), 110); sfx("click"); };

  const status = () => {
    const word = running ? (splitAt !== null ? "split held, still running" : "running") : elapsed() > 0 ? "stopped" : "wound and waiting";
    stateEl.textContent = word;
    if (readout) readout.textContent = `${(BEAT * 3600).toLocaleString("en-US").replace(/,/g, " ")} vph · ${running ? "running" : elapsed() > 0 ? "stopped" : "ready"}`;
    startB.textContent = running ? "Stop" : elapsed() > 0 ? "Resume" : "Start";
    crown.setAttribute("aria-label", running ? "Stop" : "Start"); crown.setAttribute("aria-pressed", String(running));
    splitB.textContent = splitAt !== null ? "Rejoin" : "Split";
    splitP.setAttribute("aria-pressed", String(splitAt !== null));
    host.classList.toggle("is-split", splitAt !== null);
  };

  /* ---------- actions ---------- */
  const startStop = () => {
    if (homing) return;
    press(crown);
    if (running) { base = elapsed(); running = false; say(`Stopped at ${fmt(base).all}.`); host.dispatchEvent(new CustomEvent("sw:stop", { bubbles: true, detail: { total: base } })); }
    else { t0 = performance.now(); running = true; lastBeatN = -1; say("Running."); host.dispatchEvent(new CustomEvent("sw:start", { bubbles: true })); }
    status(); kick();
  };
  const renderLaps = () => {
    lapsEl.replaceChildren();
    if (!laps.length) { const li = document.createElement("li"); li.className = "sw-empty"; li.textContent = "no laps yet — press split mid-run"; lapsEl.append(li); return; }
    const best = laps.reduce((b, l, i) => (l.split < laps[b].split ? i : b), 0);
    laps.slice(-4).reverse().forEach((l) => {
      const i = laps.indexOf(l);
      const li = document.createElement("li"); if (i === best && laps.length > 1) li.className = "is-best";
      const n = document.createElement("span"); n.textContent = `Lap ${i + 1}`;
      const s = document.createElement("b"); s.textContent = fmt(l.split).all;
      const tt = document.createElement("span"); tt.textContent = fmt(l.total).all;
      li.append(n, s, tt); lapsEl.append(li);
    });
  };
  const split = () => {
    if (homing) return;
    press(splitP);
    if (splitAt !== null) { splitAt = null; status(); kick(); return; }          // rejoin: snap back onto its twin
    if (!running && elapsed() === 0) return;
    splitAt = elapsed();
    const lap = { split: splitAt - lastLapTotal, total: splitAt };
    lastLapTotal = splitAt; laps.push(lap); renderLaps();
    say(`Lap ${laps.length}: ${fmt(lap.split).all}.`);
    host.dispatchEvent(new CustomEvent("sw:lap", { bubbles: true, detail: { lap: laps.length, split: lap.split, total: lap.total } }));
    status(); kick();
  };
  const reset = () => {
    press(resetP);
    if (running) return;                          // like the real thing: reset is locked while running
    base = 0; splitAt = null; laps = []; lastLapTotal = 0; lastBeatN = -1; renderLaps();
    // heart cams: every hand goes home the short way
    for (const k in H) { const o = H[k]; const m = ((o.a % 360) + 360) % 360; o.a = m > 180 ? m - 360 : m; o.T = 0; }
    homing = !RM;
    if (RM) for (const k in H) H[k].a = 0;
    say("Reset."); host.dispatchEvent(new CustomEvent("sw:reset", { bubbles: true }));
    status(); kick();
  };

  on(crown, "click", startStop); on(startB, "click", startStop);
  on(splitP, "click", split); on(splitB, "click", split);
  on(resetP, "click", reset); on(resetB, "click", reset);
  on(face, "pointerdown", () => host.classList.remove("is-kbd"));
  on(face, "keydown", (e) => {
    if (e.target !== face) return;
    const k = e.key.toLowerCase();
    if (k === " " || k === "enter") { e.preventDefault(); host.classList.add("is-kbd"); startStop(); }
    else if (k === "l") { e.preventDefault(); host.classList.add("is-kbd"); split(); }
    else if (k === "r" || k === "escape") { e.preventDefault(); host.classList.add("is-kbd"); reset(); }
  });
  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn && !synth) { synth = makeTick(); if (!synth) { soundOn = false; soundLabel.textContent = "No audio"; return; } }
    if (soundOn) synth.ctx.resume().catch(() => {});
    soundBtn.setAttribute("aria-pressed", String(soundOn));
    soundLabel.textContent = soundOn ? "Tick on" : "Tick off";
  });

  host.__sw = { start: () => { if (!running) startStop(); }, stop: () => { if (running) startStop(); }, split, reset, elapsed };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });

  renderLaps(); status(); render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    if (synth) { synth.close(); synth = null; }
    dial.replaceChildren(); defs.replaceChildren(); lapsEl.replaceChildren();
    host.classList.remove("is-kbd", "is-split");
    delete host.__sw;
  };
}
