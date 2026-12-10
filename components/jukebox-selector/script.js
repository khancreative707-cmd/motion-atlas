import { clamp, reduced } from "../../js/core.js";

// Jukebox Selector — a picker run by a record-changer mechanism.
// Carriage: belt servo a = KP·e − 2ζ√KP·v, |v| ≤ VMAX (ζ 0.7). Gripper lift L: critically damped spring 0→1.
// Swing θ (0 = edge-on in the slot, π/2 = face-on): gravity hinge, θ'' = HINGE_K·(θ* − θ) − 2ζ√K·θ' with ζ 0.28,
// a hard stop just past face-on (restitution 0.35) so it over-swings and bounces. Platter: motor ω' = 9·(ω* − ω).
// The record is drawn as a disc in a tilted plane: translate · scale(sin θ, 1) · rotate(spin), so the label's rotation
// is projected correctly. The stage sequence runs forwards to play, backwards to put a record away.

const VMAX = 900, KP = 140, HINGE_K = 90, HZ = 0.28, STEP = 1 / 240;
const W = 600, H = 470, ROW_Y = 362, R_SLOT = 46, GAP = 54, FACE = { x: 300, y: 168 }, R_FACE = 112;
const ITEMS = [
  ["Late checkout", "slow, warm, unhurried", "dunes"], ["Concrete hours", "minimal, steady pulse", "concrete"], ["Rain on glass", "soft focus, lo-fi", "glass"],
  ["Night shift", "neon, deep, steady", "night"], ["Tide tables", "ambient, wide, oceanic", "ocean"], ["First light", "bright, acoustic", "forest"],
  ["Chrome", "fast, glossy, electronic", "chrome"], ["Silk road", "strings, drifting", "silk"],
];
const code = (i) => `${"AB"[Math.floor(i / 4)]}${(i % 4) + 1}`;

function makeSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const out = ctx.createGain(); out.gain.value = 0.3; out.connect(ctx.destination);
  const click = (f, d, g) => { const t = ctx.currentTime + 0.005, o = ctx.createOscillator(), e = ctx.createGain(); o.type = "square"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.4, t + d); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(e); e.connect(out); o.start(t); o.stop(t + d + 0.02); };
  return { ctx, clack: () => click(900, 0.04, 0.25), thump: () => click(110, 0.18, 0.6), close() { ctx.close().catch(() => {}); } };
}

export default function mount(root) {
  const host = root.querySelector(".ma-jukebox-selector");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const canvas = q("[data-jb-canvas]"), cab = q(".jb-cab"), stripsEl = q("[data-jb-strips]");
  const codeEl = q("[data-jb-code]"), titleEl = q("[data-jb-title]"), subEl = q("[data-jb-sub]"), metaEl = q("[data-jb-meta]");
  const soundBtn = q("[data-jb-sound]"), soundLabel = q("[data-jb-sound-label]"), live = q("[data-jb-live]");
  const g = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const N = ITEMS.length, X0 = W / 2 - ((N - 1) * GAP) / 2, slotX = (i) => X0 + i * GAP;

  /* ---------- strips ---------- */
  const btns = ITEMS.map(([t], i) => {
    const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", "false"); b.tabIndex = -1;
    b.innerHTML = `<b>${code(i)}</b><span></span>`; b.querySelector("span").textContent = t; b.setAttribute("aria-label", `${code(i)}, ${t}, ${ITEMS[i][1]}`);
    stripsEl.append(b); on(b, "click", () => pick(i)); return b;
  });
  on(stripsEl, "keydown", (e) => {
    const cur = btns.indexOf(document.activeElement); if (cur < 0) return;
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return; e.preventDefault(); const n = (cur + d + N) % N; btns.forEach((b, k) => (b.tabIndex = k === n ? 0 : -1)); btns[n].focus();
  });

  /* ---------- record sprites ---------- */
  let S = 1, sprites = [], imgs = [];
  function buildSprite(i) {
    const px = Math.max(2, Math.round(R_FACE * 2 * S)), c = document.createElement("canvas"); c.width = c.height = px;
    const b = c.getContext("2d"); b.scale(S, S); b.translate(R_FACE, R_FACE);
    b.fillStyle = "#0d0d0c"; b.beginPath(); b.arc(0, 0, R_FACE, 0, Math.PI * 2); b.fill();
    for (let r = R_FACE - 4; r > 42; r -= 1.6) { b.strokeStyle = `rgba(255,255,255,${0.025 + ((r * 7) % 5) * 0.008})`; b.lineWidth = 0.6; b.beginPath(); b.arc(0, 0, r, 0, Math.PI * 2); b.stroke(); }
    b.save(); b.beginPath(); b.arc(0, 0, 40, 0, Math.PI * 2); b.clip(); b.fillStyle = "#d9d3c0"; b.fillRect(-40, -40, 80, 80);
    const im = imgs[i]; if (im && im.complete && im.naturalWidth) { const k = Math.max(80 / im.naturalWidth, 80 / im.naturalHeight); b.drawImage(im, -im.naturalWidth * k / 2, -im.naturalHeight * k / 2, im.naturalWidth * k, im.naturalHeight * k); b.fillStyle = "rgba(15,15,13,.3)"; b.fillRect(-40, -40, 80, 80); }
    b.restore();
    b.fillStyle = "#d0ff41"; b.fillRect(-14, -36, 28, 10); b.fillStyle = "#171714"; b.font = "700 8px 'Geist Mono', monospace"; b.textAlign = "center"; b.fillText(code(i), 0, -28.5);
    b.fillStyle = "#f2f1ea"; b.font = "italic 600 9px Fraunces, Georgia, serif"; b.fillText(ITEMS[i][0], 0, 24);
    b.fillStyle = "#111"; b.beginPath(); b.arc(0, 0, 3, 0, Math.PI * 2); b.fill();
    sprites[i] = c;
  }
  const buildAll = () => { for (let i = 0; i < N; i++) buildSprite(i); };
  ITEMS.forEach(([, , img], i) => { const im = new Image(); im.decoding = "async"; im.onload = () => { if (alive) { buildSprite(i); draw(); } }; im.src = new URL(`../../assets/img/${img}-sm.webp`, import.meta.url).href; imgs[i] = im; });
  function resize() { const w = cab.clientWidth; if (!w) return; const dpr = Math.min(1.5, window.devicePixelRatio || 1); canvas.width = Math.round(w * dpr); canvas.height = Math.round((w * H / W) * dpr); S = canvas.width / W; buildAll(); draw(); }

  /* ---------- state ---------- */
  const start = clamp(parseInt(host.dataset.pick, 10), -1, N - 1);
  let cur = isNaN(start) ? -1 : start, want = cur, cx = cur >= 0 ? slotX(cur) : W / 2, cv = 0;
  let L = cur >= 0 ? 1 : 0, Lv = 0, th = cur >= 0 ? Math.PI / 2 : 0.12, thv = 0, spin = 0, om = cur >= 0 ? 3.49 : 0, stage = cur >= 0 ? "playing" : "idle";
  let raf = 0, last = 0, acc = 0, visible = true, alive = true, sound = null, sayT = 0;
  const say = (m) => { clearTimeout(sayT); sayT = setTimeout(() => { if (alive) live.textContent = m; }, 250); };

  function panel(i, animate) {
    if (i < 0) return;
    codeEl.textContent = code(i); titleEl.textContent = ITEMS[i][0]; subEl.textContent = ITEMS[i][1];
    if (animate) [titleEl, subEl].forEach((el) => { el.classList.remove("is-in"); void el.offsetWidth; el.classList.add("is-in"); });
  }
  function syncStrips() { btns.forEach((b, k) => { b.setAttribute("aria-checked", String(k === want)); b.tabIndex = k === (want < 0 ? 0 : want) ? 0 : -1; }); }

  function pick(i) {
    if (i === want && (stage === "playing" || stage !== "idle")) return;
    want = i; syncStrips();
    if (RM) { cur = i; cx = slotX(i); L = 1; th = Math.PI / 2; om = 0; stage = "playing"; panel(i, true); draw(); done(); return; }
    if (stage === "idle") stage = "travel"; else if (stage === "playing" || stage === "spinup") stage = "spindown";
    metaEl.textContent = "mechanism running"; kick();
  }
  function done() { metaEl.textContent = "now playing"; say(`Now playing ${code(cur)}, ${ITEMS[cur][0]}.`); host.dispatchEvent(new CustomEvent("jbx:play", { detail: { index: cur, item: { code: code(cur), title: ITEMS[cur][0], mood: ITEMS[cur][1] } } })); }

  /* ---------- physics ---------- */
  function step(dt) {
    const tx = want >= 0 ? slotX(want) : W / 2;
    switch (stage) {
      case "spindown": om += (0 - om) * Math.min(1, dt * 12); if (om < 0.3) { om = 0; stage = "swingback"; } break;
      case "swingback": if (th < 0.3) { stage = "lower"; if (sound) sound.clack(); } break;
      case "lower": if (L < 0.04) { L = 0; Lv = 0; cur = -1; stage = "travel"; } break;
      case "travel": if (Math.abs(tx - cx) < 0.4 && Math.abs(cv) < 4) { cx = tx; cv = 0; cur = want; stage = "lift"; if (sound) sound.clack(); } break;
      case "lift": if (L > 0.96) { stage = "swing"; } break;
      case "swing": if (th > Math.PI / 2 - 0.06 && Math.abs(thv) < 0.5) { stage = "spinup"; panel(cur, true); if (sound) sound.thump(); } break;
      case "spinup": om += (3.49 - om) * Math.min(1, dt * 6); if (om > 3.3) { stage = "playing"; done(); } break;
    }
    if (stage === "travel") { let a = KP * (tx - cx) - 2 * 0.7 * Math.sqrt(KP) * cv; cv += a * dt; cv = clamp(cv, -VMAX, VMAX); cx += cv * dt; }
    const Lt = stage === "lift" || stage === "swing" || stage === "spinup" || stage === "playing" || stage === "spindown" || stage === "swingback" ? 1 : 0;
    const kL = 260; Lv += (kL * (Lt - L) - 2 * Math.sqrt(kL) * Lv) * dt; L += Lv * dt;
    const tht = stage === "swing" || stage === "spinup" || stage === "playing" || stage === "spindown" ? Math.PI / 2 : 0.12;
    if (stage !== "travel" && stage !== "idle" && stage !== "lower" || Math.abs(thv) > 0.01) {
      thv += (HINGE_K * (tht - th) - 2 * HZ * Math.sqrt(HINGE_K) * thv) * dt; th += thv * dt;
      const stopHi = Math.PI / 2 + 0.06; if (th > stopHi) { th = stopHi; thv = -thv * 0.35; if (Math.abs(thv) > 0.8 && sound) sound.clack(); }
      if (th < 0.1) { th = 0.1; thv = -thv * 0.3; }
    }
    spin += om * dt;
  }

  /* ---------- draw ---------- */
  function disc(i, x, y, r, k, rot, alpha = 1) {
    const sp = sprites[i]; if (!sp) return;
    g.save(); g.globalAlpha = alpha; g.translate(x, y);
    // edge thickness reads when nearly edge-on
    g.fillStyle = "#2a2926"; g.beginPath(); g.ellipse(2.5, 0, Math.max(1.4, r * k), r, 0, 0, Math.PI * 2); g.fill();
    g.scale(Math.max(0.03, k), 1); g.rotate(rot); g.drawImage(sp, -r, -r, r * 2, r * 2);
    g.restore();
  }
  function draw() {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.setTransform(S, 0, 0, S, 0, 0);
    // dome light + grille arcs
    for (let k = 0; k < 6; k++) { g.strokeStyle = `rgba(208,255,65,${0.05 + (k === 0 ? 0.08 : 0)})`; g.lineWidth = 1; g.beginPath(); g.arc(300, 300, 230 - k * 16, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); }
    // turntable plinth at the face position
    g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(FACE.x, FACE.y + R_FACE + 22, R_FACE * 0.9, 10, 0, 0, Math.PI * 2); g.fill();
    // magazine rail
    g.fillStyle = "#24231f"; g.fillRect(X0 - 40, ROW_Y + R_SLOT - 4, (N - 1) * GAP + 80, 14);
    g.fillStyle = "rgba(255,255,255,.06)"; g.fillRect(X0 - 40, ROW_Y + R_SLOT - 4, (N - 1) * GAP + 80, 1.5);
    // records in their slots
    for (let i = 0; i < N; i++) { if (i === cur && L > 0.02) continue; disc(i, slotX(i), ROW_Y, R_SLOT, 0.2, 0.0, 0.95); }
    // carriage
    g.fillStyle = "#3a3934"; g.beginPath(); g.roundRect ? g.roundRect(cx - 20, ROW_Y + R_SLOT + 10, 40, 12, 4) : g.rect(cx - 20, ROW_Y + R_SLOT + 10, 40, 12); g.fill();
    g.fillStyle = "#d0ff41"; g.fillRect(cx - 6, ROW_Y + R_SLOT + 13, 12, 3);
    // lifted record: path from slot to the face position, swing opens it face-on
    if (cur >= 0 && L > 0.02) {
      const e = L * L * (3 - 2 * L);
      const x = slotX(cur) + (FACE.x - slotX(cur)) * e, y = ROW_Y + (FACE.y - ROW_Y) * e, r = R_SLOT + (R_FACE - R_SLOT) * e;
      // gripper arm
      g.strokeStyle = "#6f6d64"; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, ROW_Y + R_SLOT + 10); g.lineTo(x, y + r * 0.7); g.stroke();
      disc(cur, x, y, r, Math.max(0.2 * (1 - e), Math.sin(th)), spin);
      if (stage === "playing" || stage === "spinup" || stage === "spindown") { // tonearm
        g.strokeStyle = "#cfccc1"; g.lineWidth = 3.5; g.lineCap = "round"; g.beginPath(); g.moveTo(FACE.x + R_FACE + 34, FACE.y - R_FACE + 8); g.lineTo(FACE.x + R_FACE * 0.55, FACE.y + R_FACE * 0.25); g.stroke();
        g.fillStyle = "#d0ff41"; g.fillRect(FACE.x + R_FACE * 0.55 - 6, FACE.y + R_FACE * 0.25 - 4, 12, 8);
        g.fillStyle = "#4a4943"; g.beginPath(); g.arc(FACE.x + R_FACE + 34, FACE.y - R_FACE + 8, 9, 0, Math.PI * 2); g.fill();
      }
    }
    // glass glare
    const gl = g.createLinearGradient(0, 0, W, H); gl.addColorStop(0, "rgba(255,255,255,.07)"); gl.addColorStop(0.35, "rgba(255,255,255,0)"); g.fillStyle = gl; g.fillRect(0, 0, W, H);
  }

  /* ---------- loop ---------- */
  const busy = () => stage !== "idle" && !(stage === "playing" && RM) && (stage !== "playing" || om > 0.001 || Math.abs(thv) > 0.01 || Math.abs(Lv) > 0.01);
  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    acc += dt; while (acc >= STEP) { step(STEP); acc -= STEP; }
    draw();
    if (busy()) kick(); else last = 0;
  }
  function kick() { if (!RM && !raf && visible && !document.hidden && alive) raf = requestAnimationFrame(tick); }
  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };

  /* ---------- tap a record in the magazine ---------- */
  on(canvas, "click", (e) => {
    const r = cab.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
    if (Math.abs(y - ROW_Y) > R_SLOT + 6) return;
    const i = Math.round((x - X0) / GAP); if (i >= 0 && i < N && Math.abs(x - slotX(i)) < GAP / 2) pick(i);
  });
  on(soundBtn, "click", () => {
    if (sound) { sound.close(); sound = null; } else { sound = makeSound(); if (sound && sound.ctx.state === "suspended") sound.ctx.resume(); }
    soundBtn.setAttribute("aria-pressed", String(!!sound)); soundLabel.textContent = sound ? "Sound on" : "Sound off";
  });

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(resize); ro.observe(cab);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(host);
  const onVis = () => { if (document.hidden) stop(); else kick(); };
  document.addEventListener("visibilitychange", onVis);
  syncStrips(); if (cur >= 0) { panel(cur, false); metaEl.textContent = "now playing"; }
  if (RM) om = 0;
  resize(); kick();

  host.__jbx = { pick, get index() { return cur; } };
  return () => {
    alive = false; stop(); clearTimeout(sayT); ro.disconnect(); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    imgs.forEach((im) => (im.onload = null));
    offs.forEach((u) => u()); stripsEl.textContent = ""; if (sound) sound.close(); sound = null; delete host.__jbx;
  };
}
