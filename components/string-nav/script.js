import { clamp, reduced } from "../../js/core.js";

// Plucked Navigation — nav items hang from a ceiling on verlet strings.
// Sweep across a string to pluck it (decaying standing wave + real pendulum swing of the tag),
// pull a tag like a light cord (or click / Enter) to switch section. Optional Karplus-Strong pitch per string.

const SEGS = 12;              // verlet points per string
const G = 2000;               // gravity px/s²
const STEP = 1 / 120;         // fixed physics step
const ITER = 10;              // constraint iterations
const LENGTHS = [0.62, 0.86, 0.48, 0.74, 0.56, 0.8, 0.52]; // relative drop of each string
const PITCH = [392, 329.63, 523.25, 293.66, 440, 261.63, 493.88]; // short strings ring higher (G-major pentatonic-ish)
const NS = "http://www.w3.org/2000/svg";

/* ---------- opt-in Karplus-Strong synth (no AudioContext until the switch is turned on) ---------- */
// Pass an OfflineAudioContext to render it headless (tools/audio-test.mjs proves it makes real, non-silent samples).
export function createHarp(offline) {
  let ctx = offline;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch { return null; }
  }
  // a live context only plays while running; an offline one schedules before startRendering()
  const silent = () => (offline ? ctx.state === "closed" : ctx.state !== "running");
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = 0.002;
  const master = ctx.createGain(); master.gain.value = 1.4;
  master.connect(comp); comp.connect(ctx.destination);
  const cache = new Map();
  const ks = (f, bright) => {
    const key = f + ":" + bright;
    if (cache.has(key)) return cache.get(key);
    const sr = ctx.sampleRate, len = Math.floor(sr * 1.8), N = Math.max(2, Math.round(sr / f));
    const buf = ctx.createBuffer(1, len, sr), y = buf.getChannelData(0);
    // excitation: a noise burst, low-passed by how close to the bridge it was plucked
    let lp = 0, pk = 1e-6;
    for (let i = 0; i < N; i++) { lp += (Math.random() * 2 - 1 - lp) * bright; y[i] = lp; pk = Math.max(pk, Math.abs(lp)); }
    // the low-pass eats most of the burst's energy: normalise it, or a soft pluck lands ~-45 dBFS (inaudible on a phone)
    for (let i = 0; i < N; i++) y[i] *= 0.9 / pk;
    const decay = 0.4985;
    for (let i = N; i < len; i++) y[i] = decay * (y[i - N] + y[i - N - 1 < 0 ? 0 : i - N - 1]);
    // short fade-out tail
    for (let i = len - 800; i < len; i++) y[i] *= (len - i) / 800;
    cache.set(key, buf);
    return buf;
  };
  return {
    pluck(f, strength = 0.5, pan = 0, bright = 0.6) {
      if (silent()) return;
      const t = ctx.currentTime + 0.004;
      const src = ctx.createBufferSource(); src.buffer = ks(f, Math.round(bright * 4) / 4 || 0.25);
      const g = ctx.createGain(); g.gain.value = (0.3 + 0.7 * Math.sqrt(clamp(strength, 0, 1))) * 0.6; // perceptual: soft sweeps stay audible
      let node = g;
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -0.8, 0.8); g.connect(p); node = p; }
      node.connect(master); src.connect(g); src.start(t);
    },
    clack() {
      if (silent()) return;
      const t = ctx.currentTime + 0.004;
      [[1800, 0.36, 0.025], [140, 0.8, 0.09]].forEach(([f, peak, d]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "triangle"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + d);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.02);
      });
    },
    resume() { return ctx.resume ? ctx.resume() : Promise.resolve(); },
    suspend() { return ctx.suspend ? ctx.suspend() : Promise.resolve(); },
    close() { try { return ctx.close(); } catch { return Promise.resolve(); } },
  };
}

// segment–segment intersection, returns t along (c,d) or -1
function cross(ax, ay, bx, by, cx, cy, dx, dy) {
  const r1x = bx - ax, r1y = by - ay, r2x = dx - cx, r2y = dy - cy;
  const den = r1x * r2y - r1y * r2x;
  if (Math.abs(den) < 1e-6) return -1;
  const t = ((cx - ax) * r2y - (cy - ay) * r2x) / den;
  const u = ((cx - ax) * r1y - (cy - ay) * r1x) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? u : -1;
}

export default function mount(root) {
  const host = root.querySelector(".ma-string-nav");
  if (!host) return () => {};
  const rig = host.querySelector(".sn-rig");
  const svg = host.querySelector(".sn-strings");
  const rail = host.querySelector(".sn-rail");
  const tags = [...host.querySelectorAll(".sn-tag")];
  const copy = host.querySelector("[data-sn-copy]");
  const img = host.querySelector("[data-sn-img]");
  const plate = host.querySelector(".sn-plate");
  const readout = host.querySelector("[data-sn-readout]");
  const soundBtn = host.querySelector(".sn-sound");
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const RM = reduced();

  let W = 0, H = 0, ceilY = 50;
  let harp = null, soundOn = false;
  let active = Math.max(0, tags.findIndex((t) => t.getAttribute("aria-current") === "page"));
  let time = 0, lastPluck = "";

  /* ---------- build strings ---------- */
  const strings = tags.map((tag, i) => {
    const path = document.createElementNS(NS, "path");
    const ring = document.createElementNS(NS, "circle"); ring.setAttribute("r", "3");
    svg.append(path, ring);
    return { i, tag, path, ring, pts: [], ax: 0, len: 0, rest: 1, restV: 0, modes: [0, 0], phase: Math.random() * 6, freq: 0,
      theta: 0, omega: 0, tagW: 60, tagH: 34, grab: null, cool: 0, lastAx: 0, prevBx: 0, prevVx: 0, release: 0 };
  });

  const layout = () => {
    const r = rig.getBoundingClientRect();
    W = r.width; H = r.height;
    if (!W || !H) return;
    const rr = rail.getBoundingClientRect();
    ceilY = rr.top - r.top || 50;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const n = strings.length, pad = Math.max(46, W * 0.1);
    strings.forEach((s, i) => {
      s.tagW = s.tag.offsetWidth || 60; s.tagH = s.tag.offsetHeight || 34;
      s.ax = n === 1 ? W / 2 : pad + ((W - pad * 2) * i) / (n - 1);
      const avail = H - ceilY - s.tagH - 34;
      s.len = Math.max(40, avail * LENGTHS[i % LENGTHS.length]);
      s.freq = 5 + 260 / Math.sqrt(s.len); // visual vibration Hz (shorter = faster)
      s.pitch = PITCH[i % PITCH.length];
      const seg = s.len / (SEGS - 1);
      s.seg = seg;
      if (!s.pts.length || RM) {
        s.pts = Array.from({ length: SEGS }, (_, k) => ({ x: s.ax, y: ceilY + k * seg, px: s.ax, py: ceilY + k * seg }));
      } else {
        // keep motion, just re-anchor horizontally
        const dx = s.ax - s.pts[0].x;
        s.pts.forEach((p, k) => { p.x += dx; p.px += dx; if (k === 0) { p.y = p.py = ceilY; } });
      }
    });
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    time += h;
    for (const s of strings) {
      if (s.hold) continue;
      // rest-length spring (light-cord yank): overshoots back to 1
      const k = 260, c = 11;
      s.restV += (-(s.rest - 1) * k - s.restV * c) * h; s.rest = clamp(s.rest + s.restV * h, 0.94, 1.5);
      const seg = s.seg * s.rest;
      const P = s.pts;
      for (let j = 1; j < SEGS; j++) {
        const p = P[j];
        const vx = (p.x - p.px) * 0.9915, vy = (p.y - p.py) * 0.9915;
        p.px = p.x; p.py = p.y;
        p.x += vx; p.y += vy + G * h * h;
      }
      if (s.grab) { const b = P[SEGS - 1]; b.x = s.grab.x; b.y = s.grab.y; }
      for (let it = 0; it < ITER; it++) {
        P[0].x = s.ax; P[0].y = ceilY;
        for (let j = 0; j < SEGS - 1; j++) {
          const a = P[j], b = P[j + 1];
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-4;
          const diff = (d - seg) / d;
          // inverse masses: anchor fixed, the end (the tag) is heavier
          const wa = j === 0 ? 0 : 1, wb = j + 1 === SEGS - 1 ? (s.grab ? 0 : 0.35) : 1;
          const sum = wa + wb || 1;
          a.x += dx * diff * (wa / sum); a.y += dy * diff * (wa / sum);
          b.x -= dx * diff * (wb / sum); b.y -= dy * diff * (wb / sum);
        }
      }
      // tag = rigid pendulum hinged at the string end: θ'' = -(g/l) sinθ - (a_x/l) cosθ - cθ'
      const b = P[SEGS - 1];
      const vx = (b.x - s.prevBx) / h, ax = (vx - s.prevVx) / h;
      s.prevBx = b.x; s.prevVx = vx;
      const l = Math.max(14, s.tagH * 0.6);
      const accel = -(G / l) * Math.sin(s.theta) - (clamp(ax, -60000, 60000) / l) * Math.cos(s.theta) - 3.6 * s.omega;
      s.omega += accel * h; s.theta = clamp(s.theta + s.omega * h, -1.2, 1.2);
      // standing-wave modes decay
      s.modes[0] *= Math.exp(-2.6 * h); s.modes[1] *= Math.exp(-4.2 * h);
      if (s.cool > 0) s.cool -= h;
    }
  };

  const energy = () => {
    let e = 0;
    for (const s of strings) {
      for (const p of s.pts) e += Math.abs(p.x - p.px) + Math.abs(p.y - p.py);
      e += Math.abs(s.modes[0]) + Math.abs(s.modes[1]) + Math.abs(s.omega) * 2 + Math.abs(s.rest - 1) * 20 + Math.abs(s.restV);
      if (s.grab || s.hold) e += 1;
      e += Math.abs(s.pts[SEGS - 1].x - s.ax) * 0.05 + Math.abs(s.theta) * 2; // still off-plumb = not at rest
    }
    return e;
  };

  /* ---------- render ---------- */
  const render = () => {
    for (const s of strings) {
      const P = s.pts;
      const A0 = s.modes[0] * Math.sin(2 * Math.PI * s.freq * time + s.phase);
      const A1 = s.modes[1] * Math.sin(2 * Math.PI * s.freq * 2.01 * time + s.phase * 1.7);
      let d = "";
      for (let j = 0; j < SEGS; j++) {
        const u = j / (SEGS - 1);
        // displacement perpendicular to the local string direction (≈ horizontal)
        const a = P[Math.max(0, j - 1)], b = P[Math.min(SEGS - 1, j + 1)];
        const tx = b.x - a.x, ty = b.y - a.y, tl = Math.hypot(tx, ty) || 1;
        const off = A0 * Math.sin(Math.PI * u) + A1 * Math.sin(2 * Math.PI * u);
        const x = P[j].x + (ty / tl) * off, y = P[j].y - (tx / tl) * off;
        d += (j ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
      }
      s.path.setAttribute("d", d);
      s.path.classList.toggle("is-active", s.i === active);
      s.ring.setAttribute("cx", s.ax.toFixed(1)); s.ring.setAttribute("cy", ceilY.toFixed(1));
      const e = P[SEGS - 1], pa = P[SEGS - 2];
      const lean = Math.atan2(e.x - pa.x, e.y - pa.y); // string direction at the knot
      const ang = -(lean * 0.35 + s.theta) * (180 / Math.PI);
      s.tag.style.transform = `translate(${(e.x - s.tagW / 2).toFixed(1)}px, ${(e.y + 4).toFixed(1)}px) rotate(${ang.toFixed(2)}deg)`;
    }
  };

  /* ---------- loop: sleeps when the rig is still, offscreen, or the tab is hidden ---------- */
  let raf = 0, last = 0, acc = 0, quiet = 0, visible = true, sleeping = false;
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 8) { step(STEP); acc -= STEP; n++; }
    render();
    const e = energy();
    if (readout) readout.textContent = e > 0.6 && lastPluck ? lastPluck : `${strings.length} strings · at rest`;
    quiet = e < 0.04 ? quiet + 1 : 0;
    if (quiet > 90) { sleeping = true; return; }
    schedule();
  };
  const schedule = () => { if (!raf && visible && !document.hidden && !RM) { raf = requestAnimationFrame(frame); } };
  const wake = () => { sleeping = false; quiet = 0; if (!raf) last = performance.now(); schedule(); };
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !sleeping) wake(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !sleeping) wake(); });

  /* ---------- pluck by sweeping ---------- */
  const local = (e) => { const r = rig.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp }; };
  let prev = null;
  const pluck = (s, u, vx, vy) => {
    if (s.cool > 0) return;
    s.cool = 0.09;
    const speed = clamp(Math.hypot(vx, vy), 80, 2600);
    const dir = Math.sign(vx) || 1;
    // shove the verlet chain around the crossing point → pendulum swing
    const push = clamp(Math.abs(vx), 0, 2400) * 0.0016 * dir;
    s.pts.forEach((p, k) => { if (!k) return; const w = Math.exp(-((k / (SEGS - 1) - u) ** 2) / 0.08); p.px -= push * w; });
    // excite standing-wave modes (fundamental + second harmonic depending on where it was plucked)
    const amp = clamp(speed * 0.0075, 2.5, 16);
    s.modes[0] = clamp(s.modes[0] + amp * Math.sin(Math.PI * u) * dir, -18, 18);
    s.modes[1] = clamp(s.modes[1] + amp * 0.6 * Math.sin(2 * Math.PI * u) * dir, -12, 12);
    s.phase = Math.random() * 6.28;
    lastPluck = `plucked ${String(s.i + 1).padStart(2, "0")} · ${Math.round(s.pitch)} hz`;
    if (soundOn && harp) harp.pluck(s.pitch, speed / 1600, (s.ax / (W || 1)) * 2 - 1, clamp(1 - Math.abs(u - 0.5), 0.3, 1));
    wake();
  };
  on(rig, "pointermove", (e) => {
    if (RM) return;
    const p = local(e);
    if (prev && !strings.some((s) => s.grab)) {
      const dt = Math.max(1, p.t - prev.t) / 1000;
      const vx = (p.x - prev.x) / dt, vy = (p.y - prev.y) / dt;
      for (const s of strings) {
        const P = s.pts;
        for (let j = 0; j < SEGS - 1; j++) {
          const u = cross(prev.x, prev.y, p.x, p.y, P[j].x, P[j].y, P[j + 1].x, P[j + 1].y);
          if (u >= 0) { pluck(s, (j + u) / (SEGS - 1), vx, vy); break; }
        }
      }
    }
    prev = p;
  });
  on(rig, "pointerleave", () => { prev = null; });
  on(rig, "pointerdown", (e) => { prev = local(e); });

  /* ---------- light-cord pull ---------- */
  const pages = tags.map((t) => ({ title: t.dataset.title || t.textContent, body: t.dataset.body || "", img: t.dataset.img, cap: t.dataset.cap || "", meta: t.dataset.meta || "" }));
  const anims = [];
  const go = (i, fromKey) => {
    const changed = i !== active;
    active = i;
    tags.forEach((t, k) => (k === i ? t.setAttribute("aria-current", "page") : t.removeAttribute("aria-current")));
    if (soundOn && harp) harp.clack();
    if (!changed) return;
    const pg = pages[i], n = String(i + 1).padStart(2, "0"), total = String(tags.length).padStart(2, "0");
    const word = tags[i].querySelector(".sn-word")?.textContent || "";
    copy.innerHTML = `<p class="sn-eyebrow"><span class="sn-ey-num">${n} / ${total}</span> — ${word}</p><h3 class="sn-title">${pg.title}</h3><p class="sn-body">${pg.body}</p>`;
    if (img && pg.img) { img.src = `/assets/img/${pg.img}-sm.webp`; img.alt = pg.cap; }
    const ct = host.querySelector("[data-sn-cap-t]"), ci = host.querySelector("[data-sn-cap-i]"), cm = host.querySelector("[data-sn-cap-m]");
    if (ct) ct.textContent = `Plate ${n}`; if (ci) ci.textContent = pg.cap; if (cm) cm.textContent = pg.meta;
    anims.forEach((a) => a.cancel()); anims.length = 0;
    if (RM) {
      anims.push(copy.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" }));
      return;
    }
    [...copy.children].forEach((el, k) => anims.push(el.animate(
      [{ opacity: 0, filter: "blur(9px)", transform: "translateY(14px)" }, { opacity: 1, filter: "blur(0)", transform: "none" }],
      { duration: 520, delay: 60 + k * 70, easing: "cubic-bezier(.23,1,.32,1)", fill: "backwards" })));
    if (plate) anims.push(plate.querySelector("img").animate(
      [{ clipPath: "circle(0% at 100% 0%)" }, { clipPath: "circle(150% at 100% 0%)" }],
      { duration: 760, easing: "cubic-bezier(.23,1,.32,1)" }));
    void fromKey;
  };
  const yank = (s, extra = 0.2) => {
    if (RM) return;
    s.rest = Math.max(s.rest, 1 + extra); s.restV = 0;
    const b = s.pts[SEGS - 1]; b.py = b.y - 10;
    s.pts.forEach((p, k) => { if (k) p.px += (Math.random() - 0.5) * 0.6; });
    s.modes[0] += 5; s.omega += (Math.random() - 0.5) * 3;
    wake();
  };

  let suppressClick = false;
  tags.forEach((tag, i) => {
    const s = strings[i];
    on(tag, "pointerdown", (e) => {
      if (RM || e.button > 0) return;
      const p = local(e); const b = s.pts[SEGS - 1];
      s.grab = { x: b.x, y: b.y, ox: p.x - b.x, oy: p.y - b.y, sy: p.y, sx: p.x, moved: 0, pull: 0 };
      try { tag.setPointerCapture(e.pointerId); } catch {}
      wake();
    });
    on(tag, "pointermove", (e) => {
      const g = s.grab; if (!g) return;
      const p = local(e);
      const dx = p.x - g.sx, dy = p.y - g.sy;
      g.moved = Math.max(g.moved, Math.hypot(dx, dy));
      // rubbery resistance: the cord stretches less the harder you pull
      const down = dy > 0 ? 90 * (1 - Math.exp(-dy / 110)) : dy * 0.25;
      const side = 70 * Math.tanh(dx / 120);
      g.pull = down;
      g.x = s.ax + side;
      g.y = ceilY + Math.sqrt(Math.max(1, (s.len + Math.max(0, down)) ** 2 - side * side));
      s.rest = 1 + Math.max(0, down) / s.len; s.restV = 0;
      wake();
    });
    const end = (e) => {
      const g = s.grab; if (!g) return;
      s.grab = null;
      try { tag.releasePointerCapture(e.pointerId); } catch {}
      if (g.moved > 6) {
        suppressClick = true;
        s.restV = 0; // the rest-length spring snaps it back up with a little overshoot
        s.pts.forEach((p, k) => { if (k) p.px += (Math.random() - 0.5) * 0.6; });
        s.modes[0] += clamp(g.pull * 0.12, 0, 12);
        if (g.pull > 26) go(i);
      }
      wake();
    };
    on(tag, "pointerup", end);
    on(tag, "pointercancel", end);
    on(tag, "click", () => {
      if (suppressClick) { suppressClick = false; return; }
      yank(s); go(i);
    });
    on(tag, "focus", () => { if (!RM && tag.matches(":focus-visible")) { s.modes[0] = clamp(s.modes[0] + 4, -18, 18); wake(); } });
    on(tag, "keydown", (e) => {
      const k = e.key;
      let j = -1;
      if (k === "ArrowRight" || k === "ArrowDown") j = (i + 1) % tags.length;
      else if (k === "ArrowLeft" || k === "ArrowUp") j = (i - 1 + tags.length) % tags.length;
      else if (k === "Home") j = 0; else if (k === "End") j = tags.length - 1;
      if (j < 0) return;
      e.preventDefault();
      tags[j].focus();
      if (!RM) { const t = strings[j]; t.modes[0] = clamp(t.modes[0] + 6 * (j > i ? 1 : -1), -18, 18); t.pts[SEGS - 1].px -= 3 * (j > i ? 1 : -1); wake(); }
      if (soundOn && harp) harp.pluck(strings[j].pitch, 0.35, (strings[j].ax / (W || 1)) * 2 - 1, 0.6);
    });
  });

  /* ---------- sound switch (opt-in) ---------- */
  const renderSound = () => {
    soundBtn.setAttribute("aria-checked", String(soundOn));
    soundBtn.querySelector(".sn-sound-label").textContent = soundOn ? "Sound on" : "Sound off";
  };
  if (soundBtn) on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn) {
      if (!harp) harp = createHarp(); // created inside the click: a user gesture
      if (!harp) { soundOn = false; renderSound(); return; }
      harp.resume().then(() => { if (soundOn) harp.pluck(strings[active].pitch, 0.4, 0, 0.6); }).catch(() => {});
      if (!RM) { strings[active].modes[0] += 6; wake(); }
    } else if (harp) harp.suspend().catch(() => {});
    renderSound();
  });

  /* ---------- init ---------- */
  const ro = new ResizeObserver(() => { layout(); render(); wake(); });
  ro.observe(rig);
  layout();
  let dropRaf = 0;
  if (!RM) {
    // entrance: each string is held up at an angle, then let go one after another and swings down to rest
    strings.forEach((s, i) => {
      const a = 0.5 - i * 0.04;
      s.pts.forEach((p, k) => { p.x = p.px = s.ax + Math.sin(a) * k * s.seg; p.y = p.py = ceilY + Math.cos(a) * k * s.seg; });
      s.hold = true; s.delay = 0.12 + i * 0.11;
    });
    const t0 = performance.now();
    const drop = () => {
      const el = (performance.now() - t0) / 1000;
      let pending = false;
      strings.forEach((s) => { if (s.hold) { if (el >= s.delay) { s.hold = false; s.modes[0] = (s.i % 2 ? 1 : -1) * 3; } else pending = true; } });
      wake();
      if (pending) dropRaf = requestAnimationFrame(drop);
    };
    dropRaf = requestAnimationFrame(drop);
  }
  render();
  wake();

  return () => {
    cancelAnimationFrame(raf); raf = 0; cancelAnimationFrame(dropRaf);
    io.disconnect(); ro.disconnect();
    offs.forEach((f) => f());
    anims.forEach((a) => a.cancel());
    strings.forEach((s) => { s.path.remove(); s.ring.remove(); s.tag.style.transform = ""; });
    if (harp) harp.close();
  };
}
