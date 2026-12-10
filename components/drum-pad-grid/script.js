import { clamp, reduced } from "../../js/core.js";

// Drum Pad Grid — a pattern editor on sixteen rubber pads.
// Each pad: press depth z (z'' = −K(z − hold) − 2ζ√K·z', ζ 0.3 so a strike rings back) plus a Poisson bulge mode b
// (squash one way, swell the other, ω ≈ 2.2× the press mode) and a small lateral nudge toward the strike point.
// All pads sit in one rubber sheet: a strike couples SHEET of its impulse into the 4-neighbours.
// Velocity = where you hit: 127·(1 − 0.62·d²) with d the normalised distance from centre (rim = ghost notes),
// or the pointer's real pressure on pens / force touch. The step light runs at 16ths; pads thump on their own notes.

const K = 900, ZETA = 0.3, KB = 4300, ZB = 0.16, SHEET = 0.22;
const STEP = 1 / 240;
const LANES = [["kick", "Kick"], ["snare", "Snare"], ["hat", "Hat"], ["clap", "Clap"]];
const KEYS = ["1", "2", "3", "4", "q", "w", "e", "r", "a", "s", "d", "f", "z", "x", "c", "v"];
const START = {
  kick: [118, 0, 0, 0, 0, 0, 0, 74, 104, 0, 0, 0, 0, 0, 0, 0],
  snare: [0, 0, 0, 0, 112, 0, 0, 0, 0, 0, 0, 0, 120, 0, 0, 38],
  hat: [70, 0, 44, 0, 72, 0, 40, 0, 68, 0, 46, 0, 74, 0, 52, 30],
  clap: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 96, 0, 0, 0],
};

function makeKit() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const out = ctx.createGain(); out.gain.value = 0.32; out.connect(ctx.destination);
  const nbuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate); const nd = nbuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const noise = (t, dur, type, f, q, g) => {
    const s = ctx.createBufferSource(); s.buffer = nbuf; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const e = ctx.createGain(); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(fl); fl.connect(e); e.connect(out); s.start(t); s.stop(t + dur + 0.02);
  };
  return {
    ctx,
    hit(lane, vel) {
      const t = ctx.currentTime + 0.005, v = vel / 127;
      if (lane === "kick") {
        const o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
        e.gain.setValueAtTime(v, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.32); o.connect(e); e.connect(out); o.start(t); o.stop(t + 0.34);
      } else if (lane === "snare") { noise(t, 0.16, "bandpass", 1800, 0.8, v * 0.8); const o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.value = 190; e.gain.setValueAtTime(v * 0.4, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.09); o.connect(e); e.connect(out); o.start(t); o.stop(t + 0.1); }
      else if (lane === "hat") noise(t, 0.045, "highpass", 7000, 0.7, v * 0.45);
      else { for (let k = 0; k < 3; k++) noise(t + k * 0.011, 0.05 + (k === 2 ? 0.08 : 0), "bandpass", 1200, 1.2, v * 0.6); }
    },
    close() { ctx.close().catch(() => {}); },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-drum-pad-grid");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const grid = q("[data-pd-grid]"), lanesEl = q("[data-pd-lanes]"), velEl = q("[data-pd-vel]"), velBox = q(".pd-vel"), stepEl = q("[data-pd-step]");
  const playBtn = q("[data-pd-play]"), clearBtn = q("[data-pd-clear]"), soundBtn = q("[data-pd-sound]"), soundLabel = q("[data-pd-sound-label]"), bpmEl = q("[data-pd-bpm]"), live = q("[data-pd-live]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const bpm = clamp(parseFloat(host.dataset.bpm) || 112, 40, 240);
  bpmEl.textContent = `${bpm} bpm`;
  const lanes = Object.fromEntries(LANES.map(([k]) => [k, START[k].slice()]));
  let lane = "hat", focusI = 0;

  /* ---------- build ---------- */
  const pads = Array.from({ length: 16 }, (_, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "pd-pad"; b.tabIndex = i === 0 ? 0 : -1;
    b.innerHTML = `<span class="pd-led" aria-hidden="true"></span><span class="pd-rub" aria-hidden="true"><span class="pd-glow"></span><span class="pd-num">${String(i + 1).padStart(2, "0")}</span><span class="pd-velt"></span><span class="pd-dots">${LANES.map(() => "<i></i>").join("")}</span></span>`;
    grid.append(b);
    return { i, el: b, rub: b.querySelector(".pd-rub"), velt: b.querySelector(".pd-velt"), dots: [...b.querySelectorAll(".pd-dots i")],
      z: 0, zv: 0, b: 0, bv: 0, nx: 0, ny: 0, hold: 0, fl: 0, shown: "" };
  });
  LANES.forEach(([k, label]) => {
    const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio"); b.dataset.k = k;
    b.innerHTML = `<i aria-hidden="true"></i>${label}`; lanesEl.append(b);
    on(b, "click", () => setLane(k));
  });
  const laneBtns = [...lanesEl.querySelectorAll("button")];
  const laneLabel = (k) => LANES.find((l) => l[0] === k)[1];

  function paint() {
    const arr = lanes[lane];
    pads.forEach((p, i) => {
      const v = arr[i];
      p.el.classList.toggle("is-on", v > 0);
      p.el.setAttribute("aria-pressed", String(v > 0));
      p.el.setAttribute("aria-label", `Step ${i + 1}, ${laneLabel(lane)}${v > 0 ? `, velocity ${v}` : ", empty"}`);
      p.rub.style.setProperty("--v", v > 0 ? (0.35 + 0.65 * (v / 127)).toFixed(3) : "0");
      p.velt.textContent = v > 0 ? String(v) : "";
      LANES.forEach(([k], j) => p.dots[j].classList.toggle("is-on", lanes[k][i] > 0));
    });
  }
  function setLane(k) {
    lane = k; laneBtns.forEach((b) => { const onB = b.dataset.k === k; b.setAttribute("aria-checked", String(onB)); b.tabIndex = onB ? 0 : -1; }); paint();
  }
  on(lanesEl, "keydown", (e) => {
    const i = LANES.findIndex((l) => l[0] === lane), d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return; e.preventDefault(); const k = LANES[(i + d + 4) % 4][0]; setLane(k); laneBtns.find((b) => b.dataset.k === k).focus();
  });

  /* ---------- physics ---------- */
  let raf = 0, last = 0, acc = 0, visible = true, alive = true, kit = null;
  function strike(p, vel, hx = 0, hy = 0, couple = true) {
    if (RM) { p.fl = 1; flashT.push([p, performance.now() + 140]); kick(); return; }
    const s = vel / 127;
    p.zv += 7 + 16 * s; p.bv += (hx * 2 - 1 >= 0 ? 1 : -1) * (6 + 22 * s) * (0.6 + Math.abs(hx - 0.5));
    p.nx += (hx - 0.5) * 3 * s; p.ny += (hy - 0.5) * 3 * s; p.fl = Math.max(p.fl, 0.4 + 0.6 * s);
    if (couple) {
      const r = (p.i / 4) | 0, c = p.i % 4;
      [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(([rr, cc]) => { if (rr >= 0 && rr < 4 && cc >= 0 && cc < 4) pads[rr * 4 + cc].zv += (7 + 16 * s) * SHEET; });
    }
    kick();
  }
  const flashT = [];
  function step(dt) {
    let busy = false;
    for (const p of pads) {
      p.zv += (-K * (p.z - p.hold) - 2 * ZETA * Math.sqrt(K) * p.zv) * dt; p.z += p.zv * dt;
      if (p.z < -0.35) { p.z = -0.35; p.zv *= -0.3; }
      p.bv += (-KB * p.b - 2 * ZB * Math.sqrt(KB) * p.bv) * dt; p.b += p.bv * dt;
      p.nx *= Math.exp(-dt * 9); p.ny *= Math.exp(-dt * 9); p.fl *= Math.exp(-dt * 7);
      if (Math.abs(p.z - p.hold) > 0.002 || Math.abs(p.zv) > 0.02 || Math.abs(p.b) > 0.002 || Math.abs(p.bv) > 0.02 || p.fl > 0.01 || Math.abs(p.nx) > 0.05) busy = true;
    }
    return busy;
  }
  function render() {
    for (const p of pads) {
      const key = `${p.z.toFixed(3)}|${p.b.toFixed(3)}|${p.nx.toFixed(1)}|${p.ny.toFixed(1)}|${p.fl.toFixed(2)}`;
      if (key === p.shown) continue; p.shown = key;
      const s = p.rub.style;
      s.setProperty("--z", p.z.toFixed(3)); s.setProperty("--b", p.b.toFixed(3));
      s.setProperty("--nx", p.nx.toFixed(2) + "px"); s.setProperty("--ny", p.ny.toFixed(2) + "px"); s.setProperty("--fl", p.fl.toFixed(2));
    }
  }

  /* ---------- sequencer ---------- */
  let playing = false, stepIdx = -1, stepClock = 0, shownStep = -1;
  const stepDur = 60 / bpm / 4;
  function fire(i) {
    stepIdx = i;
    pads.forEach((p, j) => p.el.classList.toggle("is-now", j === i));
    stepEl.textContent = `step ${String(i + 1).padStart(2, "0")} / 16`;
    const v = lanes[lane][i];
    if (v > 0) strike(pads[i], v * 0.7, 0.5, 0.5, false);
    if (kit) LANES.forEach(([k]) => { if (lanes[k][i] > 0) kit.hit(k, lanes[k][i]); });
    host.dispatchEvent(new CustomEvent("pad:step", { detail: { step: i, hits: Object.fromEntries(LANES.map(([k]) => [k, lanes[k][i]])) } }));
  }
  function setPlaying(v) {
    playing = v; playBtn.setAttribute("aria-pressed", String(v)); playBtn.setAttribute("aria-label", v ? "Pause pattern" : "Play pattern");
    if (v) { stepClock = stepDur; stepIdx = (stepIdx + 15) % 16; kick(); } else pads.forEach((p) => p.el.classList.remove("is-now"));
  }
  on(playBtn, "click", () => setPlaying(!playing));

  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    if (playing) { stepClock += dt; while (stepClock >= stepDur) { stepClock -= stepDur; fire((stepIdx + 1) % 16); } }
    let busy = false;
    if (!RM) { acc += dt; while (acc >= STEP) { busy = step(STEP) || busy; acc -= STEP; } render(); }
    else { const t = performance.now(); for (let k = flashT.length - 1; k >= 0; k--) if (t > flashT[k][1]) { flashT[k][0].fl = 0; flashT[k][0].rub.style.setProperty("--fl", "0"); flashT.splice(k, 1); } else flashT[k][0].rub.style.setProperty("--fl", "1"); busy = flashT.length > 0; }
    if (busy || playing || pads.some((p) => p.hold > 0)) kick(); else { last = 0; acc = 0; }
  }
  function kick() { if (!raf && visible && !document.hidden && alive) raf = requestAnimationFrame(tick); }
  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };

  /* ---------- editing ---------- */
  let sayT = 0, velT = 0;
  const say = (m) => { clearTimeout(sayT); sayT = setTimeout(() => { if (alive) live.textContent = m; }, 250); };
  function showVel(v) { velEl.textContent = String(v); if (!playing) stepEl.textContent = `vel ${v}`; velBox.classList.add("is-hit"); clearTimeout(velT); velT = setTimeout(() => { if (alive) velBox.classList.remove("is-hit"); }, 420); }
  function edit(i, vel, hx, hy) {
    const arr = lanes[lane];
    if (arr[i] > 0) { arr[i] = 0; say(`${laneLabel(lane)} step ${i + 1} cleared.`); }
    else { arr[i] = vel; say(`${laneLabel(lane)} step ${i + 1}, velocity ${vel}.`); }
    showVel(vel); strike(pads[i], vel, hx, hy); paint();
    if (kit) kit.hit(lane, vel);
    host.dispatchEvent(new CustomEvent("pad:change", { detail: { lane, step: i, velocity: arr[i], lanes: JSON.parse(JSON.stringify(lanes)) } }));
  }
  function focusPad(i) { pads[focusI].el.tabIndex = -1; focusI = i; pads[i].el.tabIndex = 0; pads[i].el.focus(); }
  pads.forEach((p) => {
    let pid = null;
    on(p.el, "pointerdown", (e) => {
      if (e.button > 0 || pid !== null) return;
      pid = e.pointerId; p.el.setPointerCapture(pid); e.preventDefault();
      const r = p.el.getBoundingClientRect(), hx = clamp((e.clientX - r.left) / r.width, 0, 1), hy = clamp((e.clientY - r.top) / r.height, 0, 1);
      const d = Math.min(1, Math.hypot(hx - 0.5, hy - 0.5) / 0.5);
      const hasPressure = e.pointerType === "pen" || (e.pressure > 0 && e.pressure !== 0.5 && e.pressure < 1);
      const vel = Math.round(clamp(hasPressure ? 20 + e.pressure * 107 : 127 * (1 - 0.62 * d * d), 12, 127));
      p.rub.style.setProperty("--hx", (hx * 100).toFixed(1) + "%"); p.rub.style.setProperty("--hy", (hy * 100).toFixed(1) + "%");
      pads[focusI].el.tabIndex = -1; focusI = p.i; p.el.tabIndex = 0; p.el.focus({ preventScroll: true });
      p.hold = RM ? 0 : 0.55 + 0.45 * (vel / 127);
      edit(p.i, vel, hx, hy);
    });
    const up = (e) => { if (e.pointerId !== pid) return; pid = null; p.hold = 0; kick(); };
    on(p.el, "pointerup", up); on(p.el, "pointercancel", up);
    on(p.el, "click", (e) => { if (e.detail === 0) edit(p.i, 100, 0.5, 0.5); });   // keyboard / AT activation
  });
  on(grid, "focusin", (e) => { const p = pads.find((pp) => pp.el === e.target); if (p && p.i !== focusI) { pads[focusI].el.tabIndex = -1; focusI = p.i; p.el.tabIndex = 0; } });
  on(grid, "keydown", (e) => {
    const k = e.key.toLowerCase(), ki = KEYS.indexOf(k);
    if (ki >= 0 && !e.metaKey && !e.ctrlKey) { e.preventDefault(); if (!e.repeat) { focusPad(ki); edit(ki, e.shiftKey ? 127 : 100, 0.5, 0.5); } return; }
    const r = (focusI / 4) | 0, c = focusI % 4;
    let n = null;
    if (e.key === "ArrowRight") n = r * 4 + ((c + 1) % 4); else if (e.key === "ArrowLeft") n = r * 4 + ((c + 3) % 4);
    else if (e.key === "ArrowDown") n = ((r + 1) % 4) * 4 + c; else if (e.key === "ArrowUp") n = ((r + 3) % 4) * 4 + c;
    else if (e.key === "Home") n = 0; else if (e.key === "End") n = 15;
    else if ((e.key === " " || e.key === "Enter") && e.shiftKey) { e.preventDefault(); edit(focusI, 127, 0.5, 0.5); return; }
    if (n === null) return; e.preventDefault(); focusPad(n);
  });
  on(clearBtn, "click", () => { lanes[lane].fill(0); paint(); say(`${laneLabel(lane)} lane cleared.`); host.dispatchEvent(new CustomEvent("pad:change", { detail: { lane, lanes: JSON.parse(JSON.stringify(lanes)) } })); });
  on(soundBtn, "click", () => {
    if (kit) { kit.close(); kit = null; } else { kit = makeKit(); if (kit && kit.ctx.state === "suspended") kit.ctx.resume(); }
    soundBtn.setAttribute("aria-pressed", String(!!kit)); soundLabel.textContent = kit ? "Sound on" : "Sound off";
  });

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(host);
  const onVis = () => { if (document.hidden) stop(); else kick(); };
  document.addEventListener("visibilitychange", onVis);
  setLane(lane);

  host.__pad = { lanes, play: () => setPlaying(true), pause: () => setPlaying(false), setLane };
  return () => {
    alive = false; stop(); clearTimeout(sayT); clearTimeout(velT); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    offs.forEach((u) => u()); grid.textContent = ""; lanesEl.textContent = "";
    if (kit) kit.close(); kit = null; delete host.__pad;
  };
}
