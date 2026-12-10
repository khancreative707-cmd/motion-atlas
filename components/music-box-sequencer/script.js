import { clamp, reduced } from "../../js/core.js";

// Music Box Sequencer — a 16-step × 8-note step sequencer that is a music-box movement. Steps are pin rows around a
// cylinder (orthographic front view: y = cy − R·cos a, depth = sin a, pins foreshorten and shade with depth); notes
// are tines of a steel comb that rest on the cylinder's crest. A pin coming over the crest lifts its tine, and when
// it slips past, the tine is released from that deflection and rings as a damped oscillator (x'' = −ω²x − c·x'),
// low tines slower than high. The drum is a flywheel: the spring motor drives it toward tempo through a governor,
// pause lets it coast down on friction, and you can crank it by dragging (backwards too). Tap the drum or the flat
// score to place pins. Sound is synthesised only after the Sound switch is pressed.

const STEPS = 16, NOTES = 8, STEP = (Math.PI * 2) / STEPS;
const FREQ = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];   // C-major pentatonic, C5–E6
const NAMES = ["C", "D", "E", "G", "A", "high C", "high D", "high E"];
const START = [[0, 0], [0, 4], [2, 2], [4, 3], [6, 4], [8, 1], [8, 5], [10, 3], [12, 6], [13, 5], [14, 4]];
const LIFT_W = 0.16;                                   // how far before the crest a pin starts lifting its tine (rad)
const wrapPi = (x) => { x = ((x + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return x; };

function createSynth() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  let ctx;
  try { ctx = new AC(); } catch { return null; }
  const master = ctx.createGain(); master.gain.value = 0.32;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4;
  master.connect(comp); comp.connect(ctx.destination);
  const pluck = (t, f, v) => {
    [[1, 1, 1.6], [2.0, 0.22, 0.6], [5.4, 0.05, 0.12]].forEach(([m, p, d]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f * m;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.05);
    });
  };
  return {
    pluck(f, v = 1) { if (ctx.state === "running") pluck(ctx.currentTime + 0.003, f, clamp(v, 0.1, 1)); },
    resume() { return ctx.resume ? ctx.resume() : Promise.resolve(); },
    suspend() { return ctx.suspend ? ctx.suspend() : Promise.resolve(); },
    close() { try { return ctx.close(); } catch { return Promise.resolve(); } },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-music-box-sequencer");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-mb-stage]"), canvas = q("[data-mb-canvas]"), scoreEl = q("[data-mb-score]");
  const playBtn = q("[data-mb-play]"), bpmEl = q("[data-mb-bpm]"), metaEl = q("[data-mb-meta]"), live = q("[data-mb-live]");
  const soundBtn = q("[data-mb-sound]"), soundLabel = q("[data-mb-sound-label]");
  const ctx2 = canvas.getContext("2d");
  if (!ctx2) return () => {};
  if (!ctx2.roundRect) ctx2.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); };
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  /* ---------- pattern + flat score ---------- */
  const pins = Array.from({ length: STEPS }, () => new Array(NOTES).fill(false));
  START.forEach(([s, n]) => { pins[s][n] = true; });
  const cells = [];
  for (let n = NOTES - 1; n >= 0; n--) for (let s = 0; s < STEPS; s++) {
    const c = document.createElement("i"); c.dataset.s = s; c.dataset.n = n;
    if (s % 4 === 0) c.classList.add("is-beat");
    scoreEl.append(c); cells[s * NOTES + n] = c;
  }
  const paintCell = (s, n) => cells[s * NOTES + n].classList.toggle("is-on", pins[s][n]);
  for (let s = 0; s < STEPS; s++) for (let n = 0; n < NOTES; n++) paintCell(s, n);

  /* ---------- state ---------- */
  let ph = -STEP * 0.5, om = 0, playing = false, bpm = 96, drag = null, raf = 0, last = 0, visible = true;
  const tines = Array.from({ length: NOTES }, (_, n) => ({ x: 0, v: 0, w: 34 + n * 5.5, glow: 0 }));
  let cur = { s: 0, n: 0 }, showCursor = false, aim = null, synth = null, soundOn = false, liveT = 0, playCol = -1;
  let W = 300, H = 300, dpr = 1, col = {};
  const target = () => (STEP * 4 * bpm) / 60;          // 16th notes: four steps per beat

  const readColors = () => {
    const cs = getComputedStyle(host);
    const g = (v, f) => (cs.getPropertyValue(v).trim() || f);
    col = { fg: g("--ma-fg", "#f2f1ea"), muted: g("--ma-fg-muted", "#b3b0a4"), sub: g("--ma-fg-subtle", "#8a877b"), surf: g("--ma-surface", "#1c1c19"),
      elev: g("--ma-elevated", "#232320"), line: g("--ma-border-strong", "#3a3a35"), sig: g("--ma-signal", "#d0ff41"), canvas: g("--ma-canvas", "#131311") };
  };
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    W = Math.max(200, r.width); H = Math.max(200, r.height);
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    draw();
  };

  /* ---------- geometry ---------- */
  const geo = () => {
    const R = Math.min(H * 0.29, W * 0.25), cy = H * 0.6, x0 = W * 0.13, x1 = W * 0.87;
    const pitch = (x1 - x0) / NOTES;
    return { R, cy, x0, x1, pitch, top: cy - R, combY: cy - R - Math.min(H * 0.19, 80) };
  };
  const colX = (g, n) => g.x0 + g.pitch * (n + 0.5);

  /* ---------- drawing ---------- */
  const draw = () => {
    const c = ctx2, g = geo();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    // cylinder body: shaded bands by depth
    const grad = c.createLinearGradient(0, g.cy - g.R, 0, g.cy + g.R);
    grad.addColorStop(0, col.surf); grad.addColorStop(0.45, col.elev); grad.addColorStop(1, col.canvas);
    c.fillStyle = grad;
    c.beginPath(); c.roundRect(g.x0 - 10, g.cy - g.R, g.x1 - g.x0 + 20, 2 * g.R, 6); c.fill();
    c.strokeStyle = col.line; c.lineWidth = 1; c.stroke();
    // light from the upper front: a soft specular band where the surface faces it (a ≈ 0.75 rad), falling off both ways
    const spec = c.createLinearGradient(0, g.cy - g.R, 0, g.cy + g.R);
    spec.addColorStop(0, "transparent"); spec.addColorStop(0.07, col.fg); spec.addColorStop(0.2, col.fg); spec.addColorStop(0.55, "transparent"); spec.addColorStop(1, "transparent");
    c.globalAlpha = 0.13; c.fillStyle = spec; c.fillRect(g.x0 - 10, g.cy - g.R, g.x1 - g.x0 + 20, 2 * g.R); c.globalAlpha = 1;
    // end caps (ellipses) and axle
    for (const ex of [g.x0 - 10, g.x1 + 10]) {
      c.beginPath(); c.ellipse(ex, g.cy, g.R * 0.18, g.R, 0, 0, Math.PI * 2); c.fillStyle = col.elev; c.fill(); c.stroke();
      c.beginPath(); c.arc(ex, g.cy, 3, 0, Math.PI * 2); c.fillStyle = col.muted; c.fill();
    }
    // step rings (row lines) — visible front half
    for (let s = 0; s < STEPS; s++) {
      const a = wrapPi(s * STEP - ph);
      if (a < 0 || a > Math.PI) continue;
      const y = g.cy - g.R * Math.cos(a), z = Math.sin(a);
      c.strokeStyle = col.line; c.globalAlpha = (s % 4 === 0 ? 0.55 : 0.22) * (0.3 + 0.7 * z); c.lineWidth = s % 4 === 0 ? 1 : 0.7;
      c.beginPath(); c.moveTo(g.x0 - 8, y); c.lineTo(g.x1 + 8, y); c.stroke();
    }
    c.globalAlpha = 1;
    // pins + sockets, back to front
    for (let s = 0; s < STEPS; s++) {
      const a = wrapPi(s * STEP - ph);
      if (a < -0.05 || a > Math.PI + 0.05) continue;
      const y = g.cy - g.R * Math.cos(a), z = Math.max(0, Math.sin(a));
      for (let n = 0; n < NOTES; n++) {
        const x = colX(g, n);
        const isCur = showCursor && cur.s === s && cur.n === n;
        if (pins[s][n]) {
          const rr = 2.6 + 3.2 * z;
          // the pin sticks out of the surface: a short stalk toward the viewer reads as a lift above the row
          c.fillStyle = col.sig; c.strokeStyle = "#171714"; c.lineWidth = 1;
          c.globalAlpha = 0.45 + 0.55 * z;
          c.beginPath(); c.arc(x, y - (1 - z) * 2.5, rr, 0, Math.PI * 2); c.fill(); c.stroke();
          c.globalAlpha = 1;
        } else {
          c.fillStyle = col.sub; c.globalAlpha = 0.18 + 0.32 * z;
          c.beginPath(); c.arc(x, y, 1 + 0.6 * z, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
        }
        if (isCur) { c.strokeStyle = col.fg; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, 8, 0, Math.PI * 2); c.stroke(); }
      }
    }
    // crest shadow where the comb meets the drum
    c.fillStyle = col.canvas; c.globalAlpha = 0.35; c.fillRect(g.x0 - 10, g.top, g.x1 - g.x0 + 20, 3); c.globalAlpha = 1;
    // the comb: base plate + 8 tines from the plate down to the crest
    const plateH = 16;
    c.fillStyle = col.fg; c.beginPath(); c.roundRect(g.x0 - 18, g.combY - plateH, g.x1 - g.x0 + 36, plateH, 4); c.fill();
    c.fillStyle = col.canvas; for (const sx of [g.x0 - 6, g.x1 + 6]) { c.beginPath(); c.arc(sx, g.combY - plateH / 2, 2.6, 0, Math.PI * 2); c.fill(); }
    for (let n = 0; n < NOTES; n++) {
      const t = tines[n], x = colX(g, n), w = g.pitch * (0.62 - n * 0.018);
      const lift = liftOf(n);
      const tipY = g.top + 1 - lift * 7 - t.x * 7;         // lifted by the pin, then ringing about rest
      c.fillStyle = col.fg;
      c.beginPath();
      c.moveTo(x - w / 2, g.combY); c.lineTo(x + w / 2, g.combY);
      c.lineTo(x + w * 0.36, tipY); c.quadraticCurveTo(x, tipY + 3, x - w * 0.36, tipY); c.closePath(); c.fill();
      if (n < 3) { c.fillStyle = col.muted; c.beginPath(); c.roundRect(x - w * 0.42, g.combY + 4, w * 0.84, 10 - n * 2, 2); c.fill(); }  // lead weights under the bass tines
      if (t.glow > 0.02) { c.fillStyle = col.sig; c.globalAlpha = Math.min(1, t.glow); c.beginPath(); c.arc(x, tipY, 3.2 + t.glow * 2, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1; }
    }
  };
  // how far the pin under a tine (if any) has lifted it: 0 … 1
  const liftOf = (n) => {
    let best = 0;
    for (let s = 0; s < STEPS; s++) {
      if (!pins[s][n]) continue;
      const a = wrapPi(s * STEP - ph);
      if (a > 0 && a < LIFT_W) best = Math.max(best, 1 - a / LIFT_W);
    }
    return best;
  };

  /* ---------- plucks ---------- */
  const pluck = (s, n, speed) => {
    const t = tines[n];
    t.x = 1; t.v = 0; t.glow = 1;                         // released from full lift
    if (soundOn && synth) synth.pluck(FREQ[n], 0.35 + Math.min(1, Math.abs(speed) / target()) * 0.65);
    host.dispatchEvent(new CustomEvent("mb:note", { bubbles: true, detail: { step: s, note: n, freq: FREQ[n] } }));
  };
  const advance = (d) => {                                // turn the drum by d, plucking every pin that crosses the crest
    const n = Math.max(1, Math.ceil(Math.abs(d) / (STEP * 0.4)));
    for (let i = 0; i < n; i++) {
      const p0 = ph; ph += d / n;
      for (let s = 0; s < STEPS; s++) {
        const a0 = wrapPi(s * STEP - p0), a1 = wrapPi(s * STEP - ph);
        if (Math.abs(a0) < 1 && Math.abs(a1) < 1 && ((a0 > 0 && a1 <= 0) || (a0 <= 0 && a1 > 0))) {
          for (let k = 0; k < NOTES; k++) if (pins[s][k]) pluck(s, k, d * 60);
        }
      }
    }
  };

  /* ---------- simulation ---------- */
  const readouts = () => {
    const s = ((Math.round(ph / STEP) % STEPS) + STEPS) % STEPS;
    if (s !== playCol) {
      if (playCol >= 0) for (let n = 0; n < NOTES; n++) cells[playCol * NOTES + n].classList.remove("is-head");
      playCol = s;
      for (let n = 0; n < NOTES; n++) cells[s * NOTES + n].classList.add("is-head");
      if (metaEl) metaEl.textContent = `step ${String(s + 1).padStart(2, "0")} / ${STEPS}`;
    }
  };
  const step = (h) => {
    if (!drag) {
      if (aim !== null) { om += (90 * (aim - ph) - 19 * om) * h; }
      else if (playing) om += 6 * (target() - om) * h;    // spring motor through a governor
      else { const fr = 1.8 * om + Math.sign(om) * 0.5; om = Math.abs(om) < Math.abs(fr * h) ? 0 : om - fr * h; }
      advance(om * h);
    }
    for (const t of tines) { t.v += (-t.w * t.w * t.x - 4 * t.v) * h; t.x += t.v * h; t.glow = Math.max(0, t.glow - h * 2.2); }
  };
  const quiet = () => tines.every((t) => Math.abs(t.x) < 0.004 && Math.abs(t.v) < 0.05 && t.glow <= 0);
  const restful = () => !playing && !drag && Math.abs(om) < 0.002 && (aim === null || Math.abs(aim - ph) < 1e-3) && quiet();

  let rmAcc = 0;
  const tick = (t) => {
    raf = 0;
    let dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    if (RM) {                                             // reduced motion: the drum jumps a whole step at the tempo, no ringing
      if (playing) {
        rmAcc += dt;
        const per = 60 / bpm / 4;
        while (rmAcc >= per) { rmAcc -= per; const target = (Math.floor(ph / STEP + 0.5) + 1) * STEP - STEP * 0.5 + 1e-4; advance(target - ph); }
      }
      for (const tn of tines) { tn.x = 0; tn.v = 0; tn.glow = 0; }
    } else {
      while (dt > 1e-6) { const hh = Math.min(dt, 1 / 240); step(hh); dt -= hh; }
    }
    if (aim !== null && Math.abs(aim - ph) < 1e-3 && Math.abs(om) < 0.01) { aim = null; om = 0; }
    draw(); readouts();
    if (restful()) { om = 0; return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (raf || !visible || document.hidden) { if (!raf) { draw(); readouts(); } return; }
    last = performance.now(); raf = requestAnimationFrame(tick);
  };

  /* ---------- controls ---------- */
  const say = (txt) => { clearTimeout(liveT); liveT = setTimeout(() => { if (live) live.textContent = txt; }, 150); };
  const setPlaying = (p) => {
    playing = p; aim = null;
    playBtn.setAttribute("aria-pressed", String(p)); playBtn.textContent = p ? "Pause" : "Play";
    host.classList.toggle("is-playing", p);
    say(p ? `Playing at ${bpm} bpm.` : "Paused.");
    kick();
  };
  on(playBtn, "click", () => setPlaying(!playing));
  const setBpm = (b) => { bpm = clamp(b, 60, 168); bpmEl.textContent = `${bpm} bpm`; say(`${bpm} beats per minute.`); kick(); };
  on(q("[data-mb-slow]"), "click", () => setBpm(bpm - 12));
  on(q("[data-mb-fast]"), "click", () => setBpm(bpm + 12));
  on(q("[data-mb-clear]"), "click", () => {
    for (let s = 0; s < STEPS; s++) for (let n = 0; n < NOTES; n++) { pins[s][n] = false; paintCell(s, n); }
    say("All pins pulled."); kick();
    host.dispatchEvent(new CustomEvent("mb:change", { bubbles: true, detail: { pins: pins.map((r) => r.slice()) } }));
  });
  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn) {
      if (!synth) synth = createSynth();
      if (!synth) { soundOn = false; soundLabel.textContent = "No audio"; return; }
      synth.resume().then(() => { if (soundOn) synth.pluck(FREQ[5], 0.5); }).catch(() => {});
    } else if (synth) synth.suspend().catch(() => {});
    soundBtn.setAttribute("aria-checked", String(soundOn));
    soundLabel.textContent = soundOn ? "Sound on" : "Sound off";
  });

  const toggle = (s, n) => {
    pins[s][n] = !pins[s][n]; paintCell(s, n);
    if (pins[s][n] && soundOn && synth && !playing) synth.pluck(FREQ[n], 0.4);
    say(`${pins[s][n] ? "Pin set" : "Pin pulled"}: step ${s + 1}, ${NAMES[n]}.`);
    host.dispatchEvent(new CustomEvent("mb:change", { bubbles: true, detail: { pins: pins.map((r) => r.slice()) } }));
    kick();
  };
  on(scoreEl, "click", (e) => { const c = e.target.closest("i"); if (!c || !scoreEl.contains(c)) return; toggle(+c.dataset.s, +c.dataset.n); });

  // drum: tap places a pin, vertical drag cranks it (finger up = forward)
  const local = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const cellAt = (p) => {
    const g = geo();
    if (p.y < g.cy - g.R - 6 || p.y > g.cy + g.R + 6 || p.x < g.x0 || p.x > g.x1) return null;
    const a = Math.acos(clamp((g.cy - p.y) / g.R, -1, 1));
    const s = ((Math.round((a + ph) / STEP) % STEPS) + STEPS) % STEPS;
    const n = clamp(Math.floor((p.x - g.x0) / g.pitch), 0, NOTES - 1);
    return { s, n };
  };
  on(stage, "pointerdown", (e) => {
    if (e.button > 0) return;
    const p = local(e);
    drag = { id: e.pointerId, y0: p.y, x0: p.x, y: p.y, t: performance.now(), v: 0, moved: false, wasPlaying: playing };
    try { stage.setPointerCapture(e.pointerId); } catch {}
    showCursor = false;
  });
  on(stage, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = local(e);
    if (!drag.moved && Math.hypot(p.x - drag.x0, p.y - drag.y0) < 7) return;
    if (!drag.moved) { drag.moved = true; host.classList.add("is-drag"); aim = null; }
    const g = geo(), now = performance.now(), dt = Math.max(1, now - drag.t) / 1000;
    const d = -(p.y - drag.y) / g.R;                       // surface speed → angle
    drag.y = p.y; drag.t = now;
    advance(d); om = d / dt;
    drag.v = drag.v * 0.5 + (d / dt) * 0.5;
    kick();
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag; drag = null; host.classList.remove("is-drag");
    try { stage.releasePointerCapture(d.id); } catch {}
    if (!d.moved) { const c = cellAt({ x: d.x0, y: d.y0 }); if (c) { cur = c; toggle(c.s, c.n); } om = playing ? om : 0; return; }
    om = performance.now() - d.t < 90 ? clamp(d.v, -30, 30) : (playing ? om : 0);
    if (RM && !playing) { om = 0; aim = null; }
    kick();
  };
  on(stage, "pointerup", end); on(stage, "pointercancel", end); on(stage, "lostpointercapture", end);

  // keyboard: a cursor on the grid; moving between steps while stopped turns that row to the front
  const front = () => { if (playing) return; const k = Math.round((ph - (cur.s * STEP - Math.PI / 2)) / (Math.PI * 2)); aim = cur.s * STEP - Math.PI / 2 + k * Math.PI * 2; if (RM) { ph = aim; aim = null; } };
  on(stage, "focus", () => { showCursor = true; front(); kick(); });
  on(stage, "blur", () => { showCursor = false; kick(); });
  on(stage, "keydown", (e) => {
    const k = e.key;
    if (k === "ArrowUp") cur.n = Math.min(NOTES - 1, cur.n + 1);
    else if (k === "ArrowDown") cur.n = Math.max(0, cur.n - 1);
    else if (k === "ArrowRight") { cur.s = (cur.s + 1) % STEPS; front(); }
    else if (k === "ArrowLeft") { cur.s = (cur.s + STEPS - 1) % STEPS; front(); }
    else if (k === " " || k === "Enter") { toggle(cur.s, cur.n); e.preventDefault(); return; }
    else if (k === "p" || k === "P") { setPlaying(!playing); e.preventDefault(); return; }
    else return;
    e.preventDefault(); showCursor = true;
    say(`Step ${cur.s + 1}, ${NAMES[cur.n]}: ${pins[cur.s][cur.n] ? "pin" : "empty"}.`);
    kick();
  });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  const mo = new MutationObserver(() => { readColors(); draw(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  readColors(); resize(); readouts();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect(); mo.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    if (synth) { synth.close(); synth = null; }
    scoreEl.replaceChildren();
    host.classList.remove("is-drag", "is-playing");
    drag = null;
  };
}
