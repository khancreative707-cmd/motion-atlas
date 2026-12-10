import { clamp, reduced } from "../../js/core.js";

// Mixing Fader — scene recall on a bank of motorised faders.
// Each cap: unit mass on a belt, x ∈ [0,1] of travel. Servo: F = clamp(KP·e − KD·v, ±FMAX) (ζ≈0.55, so a hair of
// overshoot), track friction is Coulomb (static MU_S holds it, kinetic MU_K drags it), so the cap lands within
// MU_S/KP of the target and stops: the honest steady-state error of a real servo. The motor only drives during a
// recall or a keyboard move and lets go once landed. Touch-sensitive caps: a held cap is towed by the hand (stiff
// critically-damped spring) and its motor disengages, mid-flight or not. Gain law is an audio taper (piecewise dB).

const KP = 260, KD = 17.5, FMAX = 9, VMAX = 2.6, MU_S = 0.7, MU_K = 0.45, KH = 2600;
const STEP = 1 / 240;
const TAPER = [[0, -90], [0.06, -60], [0.15, -40], [0.3, -20], [0.5, -10], [0.75, 0], [1, 10]];
const dbAt = (x) => { if (x <= 0.004) return -Infinity; for (let i = 1; i < TAPER.length; i++) if (x <= TAPER[i][0]) { const [x0, d0] = TAPER[i - 1], [x1, d1] = TAPER[i]; return d0 + ((x - x0) / (x1 - x0)) * (d1 - d0); } return 10; };
const xAt = (db) => { if (db === -Infinity || db <= -90) return 0; for (let i = 1; i < TAPER.length; i++) if (db <= TAPER[i][1]) { const [x0, d0] = TAPER[i - 1], [x1, d1] = TAPER[i]; return x0 + ((db - d0) / (d1 - d0)) * (x1 - x0); } return 1; };
const fmtDb = (db) => (db === -Infinity || db < -89 ? "−∞" : (db > 0.05 ? "+" : db < -0.05 ? "−" : "") + Math.abs(db).toFixed(1));
const OFF = -Infinity;
const CHANNELS = ["Calls", "Music", "Alerts", "Mentions", "Ambient", "Master"];
const SCENES = {
  work: { label: "Deep work", db: [-4, -14, -30, -8, -22, -2] },
  commute: { label: "Commute", db: [0, -3, -10, -6, OFF, 0] },
  party: { label: "Party", db: [-20, 6, -40, OFF, -6, 4] },
  sleep: { label: "Sleep", db: [-10, OFF, OFF, OFF, -26, -14] },
};
const TICKS = [[10, "+10"], [0, "0"], [-10, "10"], [-20, "20"], [-40, "40"], [OFF, "∞"]];

function makeWhir() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const g = ctx.createGain(); g.gain.value = 0; g.connect(ctx.destination);
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 6; bp.frequency.value = 500;
  const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = 90; const og = ctx.createGain(); og.gain.value = 0.05;
  n.connect(bp); bp.connect(g); o.connect(og); og.connect(g); n.start(); o.start();
  return {
    ctx,
    set(speed) { const t = ctx.currentTime, s = Math.min(1, speed / 4); g.gain.setTargetAtTime(s * 0.09, t, 0.02); bp.frequency.setTargetAtTime(380 + s * 1900, t, 0.02); o.frequency.setTargetAtTime(70 + s * 160, t, 0.02); },
    close() { try { n.stop(); o.stop(); } catch {} ctx.close().catch(() => {}); },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-mixing-fader");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const desk = q("[data-mx-desk]"), scenesEl = q("[data-mx-scenes]"), nameEl = q("[data-mx-name]"), metaEl = q("[data-mx-meta]");
  const storeBtn = q("[data-mx-store]"), soundBtn = q("[data-mx-sound]"), soundLabel = q("[data-mx-sound-label]"), live = q("[data-mx-live]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const scenes = JSON.parse(JSON.stringify(SCENES, (k, v) => (v === OFF ? -999 : v)));
  for (const k in scenes) scenes[k].db = scenes[k].db.map((v) => (v <= -900 ? OFF : v));
  let scene = scenes[host.dataset.scene] ? host.dataset.scene : "work";

  /* ---------- build strips ---------- */
  const faders = CHANNELS.map((name, i) => {
    const s = document.createElement("div");
    s.className = "mx-strip" + (i === CHANNELS.length - 1 ? " is-master" : "");
    s.innerHTML = `<div class="mx-lcd"><b></b><span>−∞</span></div>
      <div class="mx-body"><div class="mx-meter" aria-hidden="true"><i></i><b></b></div>
      <div class="mx-track" tabindex="0" role="slider" aria-orientation="vertical" aria-valuemin="-90" aria-valuemax="10"><div class="mx-slot"></div><div class="mx-ticks" aria-hidden="true"></div><div class="mx-cap"></div></div></div>
      <div class="mx-led" aria-hidden="true"><i></i><span>servo</span></div>`;
    s.querySelector(".mx-lcd b").textContent = name;
    const track = s.querySelector(".mx-track");
    track.setAttribute("aria-label", `${name} level`);
    const ticks = s.querySelector(".mx-ticks");
    for (const [db, l] of TICKS) { const t = document.createElement("span"); t.dataset.l = l; t.style.bottom = `calc(${(xAt(db) * 100).toFixed(2)}% )`; if (db === 0) t.className = "is-unity"; ticks.append(t); }
    desk.append(s);
    const x0 = RM ? xAt(scenes[scene].db[i]) : 0;   // power-up: caps start parked and home to the scene on first view
    return { name, i, el: s, track, cap: s.querySelector(".mx-cap"), lcd: s.querySelector(".mx-lcd span"), meter: s.querySelector(".mx-meter"),
      x: x0, v: 0, target: x0, driving: false, held: false, hand: x0, still: 0, shownDb: "", shownState: "", sig: -60, lvl: 0, pk: 0, pkHold: 0, travel: 200 };
  });
  Object.entries(scenes).forEach(([k, sc]) => {
    const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio"); b.dataset.k = k; b.textContent = sc.label;
    scenesEl.append(b);
    on(b, "click", () => pickScene(k));
  });
  const sceneBtns = [...scenesEl.querySelectorAll("button")];

  /* ---------- layout ---------- */
  const measure = () => { for (const f of faders) { const h = f.track.clientHeight, c = f.cap.offsetHeight || 28; f.travel = Math.max(40, h - 28); f.capH = c; } place(true); };
  function place(force) {
    for (const f of faders) {
      const y = 14 + (1 - f.x) * f.travel - f.capH / 2;
      const yy = Math.round(y * 2) / 2;
      if (force || yy !== f.y) { f.y = yy; f.cap.style.transform = `translateY(${yy}px)`; }
      const db = dbAt(f.x), txt = fmtDb(db);
      if (txt !== f.shownDb) {
        f.shownDb = txt; f.lcd.innerHTML = txt === "−∞" ? "off" : `${txt}<small> dB</small>`;
        f.track.setAttribute("aria-valuenow", String(db === -Infinity ? -90 : Math.round(db)));
        f.track.setAttribute("aria-valuetext", `${f.name} ${txt === "−∞" ? "off" : txt + " dB"}`);
      }
      const st = f.held ? "held" : f.driving ? "driving" : "";
      if (st !== f.shownState) { f.shownState = st; f.el.classList.toggle("is-held", st === "held"); f.el.classList.toggle("is-driving", st === "driving"); }
    }
  }

  /* ---------- physics ---------- */
  function step(dt) {
    let speed = 0;
    for (const f of faders) {
      let F = 0;
      if (f.held) F = KH * (f.hand - f.x) - 2 * Math.sqrt(KH) * f.v;
      else if (f.driving) { F = clamp(KP * (f.target - f.x) - KD * f.v, -FMAX, FMAX); if (F * f.v > 0) F *= Math.max(0, 1 - Math.abs(f.v) / VMAX); }   // back-EMF caps belt speed
      // Coulomb track friction
      if (Math.abs(f.v) < 0.004 && Math.abs(F) <= MU_S) { f.v = 0; F = 0; }
      else {
        const dir = f.v !== 0 ? Math.sign(f.v) : Math.sign(F);
        const nv = f.v + (F - MU_K * dir) * dt;
        f.v = f.v !== 0 && Math.sign(nv) !== Math.sign(f.v) && !f.held && Math.abs(F) <= MU_S ? 0 : nv;
      }
      f.x += f.v * dt;
      if (f.x < 0) { f.x = 0; f.v = Math.abs(f.v) * 0.15; } else if (f.x > 1) { f.x = 1; f.v = -Math.abs(f.v) * 0.15; }
      if (f.driving) {
        if (f.v === 0 && Math.abs(f.target - f.x) < 0.012) { f.still += dt; if (f.still > 0.12) { f.driving = false; f.still = 0; } } else f.still = 0;
      }
      speed += Math.abs(f.v);
    }
    return speed;
  }

  /* ---------- meters: synthetic programme per channel (dBFS), PPM ballistics ---------- */
  let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let clock = 0;
  const env = [0, 0, 0, 0, 0];
  function programme(dt) {
    clock += dt;
    // calls ring in bursts, music beats, alerts ping rarely, mentions chatter, ambient hums
    const beat = (clock * 1.9) % 1;
    const ring = (clock % 4) < 1.6 ? ((clock * 2.5) % 1 < 0.6 ? -8 : -40) : -60;
    if (rnd() < dt * 0.5) env[2] = -6; if (rnd() < dt * 1.6) env[3] = -9;
    env[2] -= dt * 30; env[3] -= dt * 26;
    return [ring, -12 - beat * 18 + (rnd() - 0.5) * 3, Math.max(-70, env[2]), Math.max(-70, env[3]), -24 + (rnd() - 0.5) * 2];
  }
  let meterAcc = 0;
  function meters(dt) {
    meterAcc += dt; if (meterAcc < 1 / 30) return; const h = meterAcc; meterAcc = 0;
    const p = programme(h), master = dbAt(faders[5].x);
    let sum = 0;
    faders.forEach((f, i) => {
      let db;
      if (i < 5) { db = p[i] + dbAt(f.x) + master; sum += Math.pow(10, db / 10); }
      else db = 10 * Math.log10(sum + 1e-9);
      const l = clamp((db + 60) / 66, 0, 1);
      f.lvl = l > f.lvl ? l : Math.max(l, f.lvl - h * (20 / 66));  // instant attack, 20 dB/s fall
      if (f.lvl >= f.pk) { f.pk = f.lvl; f.pkHold = 0.9; } else { f.pkHold -= h; if (f.pkHold < 0) f.pk = Math.max(f.lvl, f.pk - h * 0.4); }
      f.meter.style.setProperty("--l", f.lvl.toFixed(3));
      f.meter.style.setProperty("--pk", f.pk.toFixed(3));
      f.meter.style.setProperty("--pko", f.pk > 0.02 ? "1" : "0");
    });
  }
  function stillMeters() { // reduced motion: a calm bar at the channel's nominal level
    faders.forEach((f, i) => { const nominal = [-14, -16, -40, -30, -24, -12][i]; const l = clamp((nominal + dbAt(f.x) + (i < 5 ? dbAt(faders[5].x) : 0) + 60) / 66, 0, 1); f.meter.style.setProperty("--l", l.toFixed(3)); f.meter.style.setProperty("--pko", "0"); });
  }

  /* ---------- loop ---------- */
  let bootT = 0, raf = 0, last = 0, acc = 0, visible = true, alive = true, whir = null, recalling = false, sayT = 0;
  const say = (m) => { clearTimeout(sayT); sayT = setTimeout(() => { if (alive) live.textContent = m; }, 200); };
  const moving = () => faders.some((f) => f.driving || f.held || Math.abs(f.v) > 0);
  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    acc += dt; let sp = 0, n = 0;
    while (acc >= STEP) { sp += step(STEP); n++; acc -= STEP; }
    place(false);
    if (!RM) meters(dt);
    if (whir) whir.set(n ? sp / n : 0);
    const mv = moving();
    metaEl.textContent = `6 ch · servo ${faders.some((f) => f.driving) ? "driving" : "idle"}`;
    if (recalling && !mv) { recalling = false; say(`${scenes[scene].label} recalled.`); emit(-1); }
    if (!RM || mv) kick(); else last = 0;
    if (!mv && whir) whir.set(0);
  }
  function kick() { if (!raf && visible && !document.hidden && alive) raf = requestAnimationFrame(tick); }
  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };
  const emit = (i) => host.dispatchEvent(new CustomEvent("mix:change", { detail: { channel: i >= 0 ? CHANNELS[i] : null, db: i >= 0 ? dbAt(faders[i].x) : null, levels: Object.fromEntries(faders.map((f) => [f.name, dbAt(f.x)])) } }));

  /* ---------- scenes ---------- */
  let storing = false, edited = false;
  function setEdited(v) { edited = v; host.classList.toggle("is-edited", v); }
  function syncScenes() { sceneBtns.forEach((b) => { const onB = b.dataset.k === scene; b.setAttribute("aria-checked", String(onB)); b.tabIndex = onB ? 0 : -1; }); nameEl.textContent = scenes[scene].label.toLowerCase(); }
  function recall(k) {
    if (!scenes[k]) return;
    scene = k; syncScenes(); setEdited(false);
    faders.forEach((f, i) => {
      f.target = xAt(scenes[k].db[i]);
      if (f.held) return;   // touch-sensitive: a held cap is ignored by the recall
      if (RM) { f.x = f.target; f.v = 0; f.driving = false; } else { f.driving = true; f.still = 0; }
    });
    if (RM) { place(true); stillMeters(); say(`${scenes[k].label} recalled.`); emit(-1); return; }
    recalling = true; say(`Recalling ${scenes[k].label}…`); kick();
  }
  function pickScene(k) {
    if (storing) {
      scenes[k].db = faders.map((f) => dbAt(f.x)); storing = false; storeBtn.setAttribute("aria-pressed", "false"); host.classList.remove("is-storing");
      scene = k; syncScenes(); setEdited(false); say(`Stored the current mix to ${scenes[k].label}.`); return;
    }
    recall(k);
  }
  on(storeBtn, "click", () => { storing = !storing; storeBtn.setAttribute("aria-pressed", String(storing)); host.classList.toggle("is-storing", storing); say(storing ? "Store: choose a scene to overwrite." : "Store cancelled."); });
  on(scenesEl, "keydown", (e) => {
    const i = sceneBtns.findIndex((b) => b.dataset.k === scene);
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return; e.preventDefault(); const nb = sceneBtns[(i + d + sceneBtns.length) % sceneBtns.length]; nb.focus(); pickScene(nb.dataset.k);
  });
  on(soundBtn, "click", () => {
    if (whir) { whir.close(); whir = null; } else { whir = makeWhir(); if (whir && whir.ctx.state === "suspended") whir.ctx.resume(); }
    soundBtn.setAttribute("aria-pressed", String(!!whir)); soundLabel.textContent = whir ? "Sound on" : "Sound off";
  });

  /* ---------- faders: pointer + keys ---------- */
  faders.forEach((f) => {
    let pid = null, off = 0;
    const xFrom = (e) => { const r = f.track.getBoundingClientRect(); return 1 - (e.clientY - r.top - 14) / f.travel; };
    on(f.track, "pointerdown", (e) => {
      if (e.button > 0 || pid !== null) return;
      pid = e.pointerId; f.track.setPointerCapture(pid); e.preventDefault(); f.track.focus({ preventScroll: true });
      const px = xFrom(e);
      off = e.target === f.cap ? f.x - px : 0;
      f.held = true; f.driving = false; f.hand = clamp(px + off, 0, 1);
      if (RM) { f.x = f.hand; f.v = 0; place(true); stillMeters(); }
      kick();
    });
    on(f.track, "pointermove", (e) => {
      if (e.pointerId !== pid) return;
      f.hand = clamp(xFrom(e) + off, 0, 1);
      if (RM) { f.x = f.hand; place(false); stillMeters(); }
      kick();
    });
    const end = (e) => { if (e.pointerId !== pid) return; pid = null; f.held = false; setEdited(true); emit(f.i); kick(); };
    on(f.track, "pointerup", end); on(f.track, "pointercancel", end);
    on(f.track, "keydown", (e) => {
      const db = dbAt(f.driving ? f.target : f.x), base = db === -Infinity ? -90 : db;
      let n = null;
      if (e.key === "ArrowUp" || e.key === "ArrowRight") n = base <= -60 ? -60 : base + 1; else if (e.key === "ArrowDown" || e.key === "ArrowLeft") n = base - 1;
      else if (e.key === "PageUp") n = base + 6; else if (e.key === "PageDown") n = base - 6; else if (e.key === "Home") n = OFF; else if (e.key === "End") n = 10;
      if (n === null) return;
      e.preventDefault();
      if (n !== OFF && n < -60) n = OFF;
      f.target = xAt(n === OFF ? OFF : clamp(n, -90, 10));
      if (RM) { f.x = f.target; place(false); stillMeters(); } else { f.driving = true; f.still = 0; kick(); }
      setEdited(true); emit(f.i);
    });
  });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(measure); ro.observe(desk);
  let booted = RM;
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { if (!booted) { booted = true; bootT = setTimeout(() => { if (alive) recall(scene); }, 450); } kick(); } else stop(); });
  io.observe(host);
  const onVis = () => { if (document.hidden) stop(); else kick(); };
  document.addEventListener("visibilitychange", onVis);
  syncScenes(); measure();
  if (RM) stillMeters(); else kick();

  host.__mix = { recall, scenes, get levels() { return Object.fromEntries(faders.map((f) => [f.name, dbAt(f.x)])); } };
  return () => {
    alive = false; stop(); clearTimeout(sayT); clearTimeout(bootT); ro.disconnect(); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    offs.forEach((u) => u()); desk.textContent = ""; scenesEl.textContent = "";
    if (whir) whir.close(); whir = null; delete host.__mix;
  };
}
