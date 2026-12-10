import { clamp, reduced } from "../../js/core.js";

// Speaker Cone CTA — cymatics on a woofer.
// Cone surface (ρ from dust cap to surround): s(ρ,t) = a(t)·AMP·φ(ρ)·sin ωt, φ = cos((n+½)πρ) (the cone breaks up into
// radial modes; nodes at ρ = (k+½)/(n+½)). A grain resting on it separates when the surface accelerates downward
// harder than g (−a·AMP·φ·ω²·sin ωt < −g, g = AMP·ω²/LIFT), flies ballistic, and on landing takes a random sideways
// hop ∝ impact speed plus a drift down the surface slope (toward lower |φ|). Grains on antinodes keep hopping, grains on nodes never leave: the dust drifts into rings.
// ω is the visual rate (4.5–7.5 Hz) so the motion reads at 60 fps; the label and the opt-in audio use the real note.

const LIFT = 2.8, AMP = 5, HOP = 0.08, DRIFT = 0.32, STEP = 1 / 480;
const W = 520, C = 260, R_CAP = 72, R_CONE = 200, R_SUR = 226, R_FRAME = 252;
const NOTES = { 40: { n: 1, w: 2 * Math.PI * 4.5 }, 63: { n: 2, w: 2 * Math.PI * 6 }, 100: { n: 3, w: 2 * Math.PI * 7.5 } };
const phi = (rho, n) => Math.cos((n + 0.5) * Math.PI * rho);

function makeSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
  const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = 63; o.connect(out); o.start();
  return {
    ctx,
    set(freq, a) { const t = ctx.currentTime; o.frequency.setTargetAtTime(freq, t, 0.02); out.gain.setTargetAtTime(Math.min(1, a) * 0.5, t, 0.03); },
    thump() { const t = ctx.currentTime + 0.005, k = ctx.createOscillator(), e = ctx.createGain(); k.frequency.setValueAtTime(120, t); k.frequency.exponentialRampToValueAtTime(38, t + 0.25); e.gain.setValueAtTime(0.9, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.45); k.connect(e); e.connect(ctx.destination); k.start(t); k.stop(t + 0.5); },
    close() { try { o.stop(); } catch {} ctx.close().catch(() => {}); },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-speaker-cone-cta");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-sc-stage]"), canvas = q("[data-sc-canvas]"), cap = q("[data-sc-cap]"), capT = q("[data-sc-cap-t]"), capS = q("[data-sc-cap-s]");
  const form = q("[data-sc-form]"), email = q("[data-sc-email]"), notesEl = q("[data-sc-notes]"), metaEl = q("[data-sc-meta]");
  const soundBtn = q("[data-sc-sound]"), soundLabel = q("[data-sc-sound-label]"), live = q("[data-sc-live]");
  const g = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let note = NOTES[host.dataset.note] ? +host.dataset.note : 63;

  /* ---------- dust ---------- */
  let seed = 21; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const COUNT = (root.clientWidth || 800) < 500 ? 140 : 230;
  const grains = Array.from({ length: COUNT }, () => {
    const r = Math.sqrt(R_CAP * R_CAP + rnd() * (R_CONE * R_CONE - R_CAP * R_CAP));
    return { rho: (r - R_CAP) / (R_CONE - R_CAP), th: rnd() * Math.PI * 2, z: 0, vz: 0, air: false };
  });
  function settleTo(n) { // reduced motion: place every grain on its nearest nodal ring
    const nodes = []; for (let k = 0; k <= n; k++) { const r = (k + 0.5) / (n + 0.5); if (r < 1) nodes.push(r); }
    grains.forEach((gr) => { let best = nodes[0]; nodes.forEach((nd) => { if (Math.abs(nd - gr.rho) < Math.abs(best - gr.rho)) best = nd; }); gr.rho = clamp(best + (rnd() - 0.5) * 0.03, 0.01, 0.99); gr.z = 0; gr.air = false; });
  }

  /* ---------- static art ---------- */
  let S = 1, art = null;
  function buildArt() {
    const c = document.createElement("canvas"); c.width = c.height = Math.round(W * S);
    const b = c.getContext("2d"); b.scale(S, S); b.translate(C, C);
    // basket / frame with bolts
    const fg = b.createRadialGradient(-60, -80, 20, 0, 0, R_FRAME); fg.addColorStop(0, "#4a4943"); fg.addColorStop(1, "#1b1b18");
    b.fillStyle = fg; b.beginPath(); b.arc(0, 0, R_FRAME, 0, Math.PI * 2); b.fill();
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8, x = Math.cos(a) * 240, y = Math.sin(a) * 240; b.fillStyle = "#0f0f0d"; b.beginPath(); b.arc(x, y, 5, 0, Math.PI * 2); b.fill(); b.fillStyle = "#8a877b"; b.beginPath(); b.arc(x - 0.8, y - 0.8, 3, 0, Math.PI * 2); b.fill(); }
    // surround (rubber roll)
    const sg = b.createRadialGradient(0, 0, R_CONE, 0, 0, R_SUR); sg.addColorStop(0, "#0d0d0c"); sg.addColorStop(0.45, "#3a3934"); sg.addColorStop(0.7, "#1f1f1c"); sg.addColorStop(1, "#0b0b0a");
    b.fillStyle = sg; b.beginPath(); b.arc(0, 0, R_SUR, 0, Math.PI * 2); b.fill();
    // cone: pressed paper with ribs
    const cg = b.createRadialGradient(-30, -40, R_CAP, 0, 0, R_CONE); cg.addColorStop(0, "#2e2d29"); cg.addColorStop(1, "#191917");
    b.fillStyle = cg; b.beginPath(); b.arc(0, 0, R_CONE, 0, Math.PI * 2); b.fill();
    for (let r = R_CAP + 8; r < R_CONE; r += 9) { b.strokeStyle = "rgba(255,255,255,.035)"; b.lineWidth = 1; b.beginPath(); b.arc(0, 0, r, 0, Math.PI * 2); b.stroke(); }
    for (let k = 0; k < 900; k++) { const a = rnd() * Math.PI * 2, r = R_CAP + rnd() * (R_CONE - R_CAP); b.fillStyle = `rgba(255,255,255,${0.012 + rnd() * 0.02})`; b.fillRect(Math.cos(a) * r, Math.sin(a) * r, 1.2, 1.2); }
    b.fillStyle = "#0e0e0c"; b.beginPath(); b.arc(0, 0, R_CAP + 3, 0, Math.PI * 2); b.fill();
    art = c;
  }
  function resize() {
    const w = stage.clientWidth; if (!w) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(w * dpr); S = canvas.width / W; buildArt(); draw();
  }

  /* ---------- state + physics ---------- */
  let a = 0, aT = 0, ph = 0, hover = false, holding = false, thumpT = 0, joined = false;
  const cfg = () => NOTES[note];
  function step(dt) {
    const tgt = thumpT > 0 ? 1.7 : holding ? 1 : hover ? 0.42 : 0;
    a += (tgt - a) * (1 - Math.exp(-dt / (tgt > a ? 0.22 : 0.5)));
    if (thumpT > 0) thumpT -= dt;
    const { n, w } = cfg();
    ph += w * dt;
    const sn = Math.sin(ph), cs = Math.cos(ph), G = (AMP * w * w) / LIFT;
    let airborne = 0;
    for (const gr of grains) {
      const f = phi(gr.rho, n), s = a * AMP * f * sn, vs = a * AMP * f * w * cs, acc = -a * AMP * f * w * w * sn;
      if (!gr.air) {
        gr.z = s;
        if (acc < -G) { gr.air = true; gr.vz = vs; }
      } else {
        airborne++;
        gr.vz -= G * dt; gr.z += gr.vz * dt;
        if (gr.z <= s) {
          const imp = Math.abs(gr.vz - vs);
          // random hop + the slope of the vibrating surface throws grains downhill of |φ| (toward the nodes)
          const dphi = -(n + 0.5) * Math.PI * Math.sin((n + 0.5) * Math.PI * gr.rho);
          gr.rho = clamp(gr.rho + ((rnd() - 0.5) * imp * HOP - Math.sign(f * dphi) * imp * DRIFT * Math.min(1, Math.abs(f) * 2)) / (R_CONE - R_CAP), 0.005, 0.995);
          gr.th += ((rnd() - 0.5) * imp * HOP) / (R_CAP + gr.rho * (R_CONE - R_CAP));
          gr.z = s; gr.air = false;
        }
      }
    }
    return airborne;
  }

  /* ---------- draw ---------- */
  function draw() {
    if (!art) return;
    const X = RM ? 0 : a * Math.sin(ph);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
    const k = 1 + X * 0.012;
    g.setTransform(S * k, 0, 0, S * k, C * S * (1 - k), C * S * (1 - k));
    g.drawImage(art, 0, 0, W, W);
    // light on the cone shifts with excursion
    if (Math.abs(X) > 0.01) {
      const hl = g.createRadialGradient(C - 50, C - 60 - X * 10, 10, C, C, R_CONE);
      hl.addColorStop(0, `rgba(255,255,255,${0.05 + Math.max(0, X) * 0.06})`); hl.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = hl; g.beginPath(); g.arc(C, C, R_CONE, 0, Math.PI * 2); g.arc(C, C, R_CAP, 0, Math.PI * 2, true); g.fill("evenodd");
    }
    // dust: shadow on the surface, grain lifted toward the light
    const { n } = cfg();
    g.fillStyle = "rgba(0,0,0,.5)";
    for (const gr of grains) { const r = R_CAP + gr.rho * (R_CONE - R_CAP); g.fillRect(C + Math.cos(gr.th) * r + 0.8, C + Math.sin(gr.th) * r + 0.8, 1.6, 1.6); }
    for (const gr of grains) {
      const r = R_CAP + gr.rho * (R_CONE - R_CAP), s = RM ? 0 : a * AMP * phi(gr.rho, n) * Math.sin(ph), up = Math.max(0, gr.z - s);
      const x = C + Math.cos(gr.th) * r - up * 0.5, y = C + Math.sin(gr.th) * r - up * 0.7, sz = 2.1 + up * 0.05;
      g.fillStyle = up > 0.5 ? "rgba(242,241,234,.95)" : "rgba(222,214,196,.82)"; g.fillRect(x - sz / 2, y - sz / 2, sz, sz);
    }
    cap.style.setProperty("--s", (1 + X * 0.045).toFixed(4)); cap.style.setProperty("--x", X.toFixed(3));
  }

  /* ---------- loop ---------- */
  let raf = 0, last = 0, acc = 0, visible = true, alive = true, sound = null, shownMeta = "";
  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    let air = 0; acc += dt; while (acc >= STEP) { air = step(STEP); acc -= STEP; }
    draw();
    if (sound) sound.set(note, holding || thumpT > 0 ? a : 0);
    const m = holding ? `playing ${note} hz` : a > 0.05 ? "settling" : hover ? "driver warm" : "driver idle";
    if (m !== shownMeta) { shownMeta = m; metaEl.textContent = m; }
    if (a > 0.004 || air > 0 || holding || hover || thumpT > 0) kick(); else { last = 0; a = 0; draw(); }
  }
  function kick() { if (!RM && !raf && visible && !document.hidden && alive) raf = requestAnimationFrame(tick); }
  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };

  /* ---------- join ---------- */
  let sayT = 0, resetT = 0;
  const say = (m) => { clearTimeout(sayT); sayT = setTimeout(() => { if (alive) live.textContent = m; }, 150); };
  function submit() {
    const v = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
      email.classList.add("is-bad"); say(v ? "That email doesn't look right." : "Add your email first."); email.focus();
      thumpT = 0.12; kick(); return;
    }
    email.classList.remove("is-bad"); joined = true; host.classList.add("is-joined");
    capT.textContent = "You're in"; capS.textContent = "no. 313";
    say(`You're on the waitlist as ${v}. Number 313.`);
    thumpT = 0.38; if (sound) sound.thump();
    if (RM) { settleTo(cfg().n); draw(); }
    host.dispatchEvent(new CustomEvent("cone:join", { detail: { email: v } })); kick();
  }
  on(form, "submit", (e) => { e.preventDefault(); submit(); });
  on(email, "input", () => email.classList.remove("is-bad"));

  /* ---------- the cap: tap = join, hold = play the note ---------- */
  let downAt = 0, pid = null, spaceDown = 0, playedByKey = false;
  const startHold = () => { holding = true; if (!joined) capS.textContent = `${note} hz`; if (RM) { settleTo(cfg().n); draw(); } kick(); };
  const endHold = () => { holding = false; if (!joined) capS.textContent = "hold to play"; kick(); };
  on(cap, "pointerenter", (e) => { if (e.pointerType === "mouse") { hover = true; kick(); } });
  on(cap, "pointerleave", (e) => { if (e.pointerType === "mouse") { hover = false; kick(); } });
  on(cap, "pointerdown", (e) => { if (e.button > 0) return; pid = e.pointerId; cap.setPointerCapture(pid); e.preventDefault(); downAt = performance.now(); startHold(); });
  const up = (e) => { if (e.pointerId !== pid) return; pid = null; const held = performance.now() - downAt; endHold(); if (held < 320 && e.type === "pointerup") submit(); };
  on(cap, "pointerup", up); on(cap, "pointercancel", up);
  on(cap, "keydown", (e) => {
    if (e.key === " ") { e.preventDefault(); if (!e.repeat) { spaceDown = performance.now(); playedByKey = false; startHold(); } else if (performance.now() - spaceDown > 320) playedByKey = true; }
    else if (e.key === "Enter") { e.preventDefault(); submit(); }
  });
  on(cap, "keyup", (e) => { if (e.key !== " ") return; e.preventDefault(); const held = performance.now() - spaceDown; endHold(); if (held < 320 && !playedByKey) submit(); });
  on(cap, "click", (e) => e.preventDefault());
  on(cap, "blur", () => { if (holding && pid === null) endHold(); });

  const noteBtns = [...notesEl.querySelectorAll("button")];
  const setNote = (nv, quiet = false) => { note = nv; noteBtns.forEach((b) => { const onB = +b.dataset.n === nv; b.setAttribute("aria-checked", String(onB)); b.tabIndex = onB ? 0 : -1; }); if (RM) { settleTo(cfg().n); draw(); } if (!quiet) say(`Note ${nv} hertz.`); };
  noteBtns.forEach((b) => on(b, "click", () => setNote(+b.dataset.n)));
  on(notesEl, "keydown", (e) => { const i = noteBtns.findIndex((b) => +b.dataset.n === note), d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0; if (!d) return; e.preventDefault(); const nb = noteBtns[(i + d + 3) % 3]; nb.focus(); setNote(+nb.dataset.n); });
  on(soundBtn, "click", () => {
    if (sound) { sound.close(); sound = null; } else { sound = makeSound(); if (sound && sound.ctx.state === "suspended") sound.ctx.resume(); }
    soundBtn.setAttribute("aria-pressed", String(!!sound)); soundLabel.textContent = sound ? "Sound on" : "Sound off";
  });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(resize); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(host);
  const onVis = () => { if (document.hidden) { holding = false; hover = false; stop(); if (sound) sound.set(note, 0); } else kick(); };
  document.addEventListener("visibilitychange", onVis);
  setNote(note, true);
  if (RM) settleTo(cfg().n);
  resize();

  host.__cone = { join: submit, play: (ms = 1500) => { startHold(); clearTimeout(resetT); resetT = setTimeout(() => { if (alive) endHold(); }, ms); }, get note() { return note; } };
  return () => {
    alive = false; stop(); clearTimeout(sayT); clearTimeout(resetT); ro.disconnect(); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    offs.forEach((u) => u()); if (sound) sound.close(); sound = null; delete host.__cone;
  };
}
