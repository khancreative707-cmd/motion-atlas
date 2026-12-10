import { clamp, reduced } from "../../js/core.js";

// Harmonica Tabs — a tab bar on a chromatic harmonica.
// Slide position x (in holes): x'' = K·(target − x) − 2ζ√K·x' − MU·sgn(x') (felt friction, sticks when the spring force
// is below MU and it's slow). Dragged, it follows the hand; released, it targets round(x + 0.18·v) (momentum picks the hole).
// Reeds: damped oscillators a'' = −ω²a − 2ζω·a' (visual ω 9–15 Hz, low holes slower), excited by air while the window
// sweeps over them: impulse ∝ |x'|·overlap(window, hole). Amplitude envelope drives the shiver of the engraved numbers.

const K = 220, ZETA = 0.55, MU = 0.6, REED_Z = 0.035, STEP = 1 / 240;
const NOTES = [261.6, 329.6, 392, 523.3, 659.3];
let uid = 0;

function makeSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const out = ctx.createGain(); out.gain.value = 0.16; out.connect(ctx.destination);
  return {
    ctx,
    reed(i, a) {
      const t = ctx.currentTime + 0.005, o = ctx.createOscillator(), o2 = ctx.createOscillator(), e = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = "sawtooth"; o2.type = "square"; o.frequency.value = NOTES[i % NOTES.length]; o2.frequency.value = NOTES[i % NOTES.length] * 1.003;
      f.type = "bandpass"; f.frequency.value = 1400; f.Q.value = 0.9;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.5 * a, t + 0.04); e.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      o.connect(f); o2.connect(f); f.connect(e); e.connect(out); o.start(t); o2.start(t); o.stop(t + 0.75); o2.stop(t + 0.75);
    },
    close() { ctx.close().catch(() => {}); },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-harmonica-tabs");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const tabsEl = q("[data-hm-tabs]"), numsEl = q("[data-hm-nums]"), slide = q("[data-hm-slide]"), comb = q("[data-hm-comb]"), metaEl = q("[data-hm-meta]");
  const soundBtn = q("[data-hm-sound]"), soundLabel = q("[data-hm-sound-label]");
  const panels = [...host.querySelectorAll("[data-hmc-panels] > section")];
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const n = panels.length, id = `hmc${++uid}${Math.random().toString(36).slice(2, 6)}`;
  host.style.setProperty("--hm-n", String(n));

  /* ---------- build ---------- */
  const holes = panels.map((p, i) => {
    const name = p.dataset.name || `Tab ${i + 1}`;
    const b = document.createElement("button"); b.type = "button"; b.className = "hm-hole"; b.setAttribute("role", "tab");
    b.id = `${id}-t${i}`; p.id = `${id}-p${i}`; b.setAttribute("aria-controls", p.id); p.setAttribute("role", "tabpanel"); p.setAttribute("aria-labelledby", b.id); p.tabIndex = 0;
    b.setAttribute("aria-label", name); b.innerHTML = `<span class="hm-reed" aria-hidden="true"></span>`; tabsEl.append(b);
    const num = document.createElement("div"); num.className = "hm-num"; num.innerHTML = `<b>${i + 1}</b><span></span>`; num.querySelector("span").textContent = name; numsEl.append(num);
    return { b, reed: b.querySelector(".hm-reed"), num, name, a: 0, av: 0, w: 2 * Math.PI * (9 + i * (6 / Math.max(1, n - 1))), shown: "", lastHit: 0 };
  });

  /* ---------- state ---------- */
  let sel = clamp(parseInt(host.dataset.tab, 10) || 0, 0, n - 1), x = sel, v = 0, target = sel, held = false, hand = 0;
  let raf = 0, last = 0, acc = 0, visible = true, alive = true, sound = null;

  function show(i, animate) {
    panels.forEach((p, k) => { const onP = k === i; p.hidden = !onP; if (onP && animate) { p.classList.remove("is-in"); void p.offsetWidth; p.classList.add("is-in"); } });
    holes.forEach((h, k) => { const onH = k === i; h.b.setAttribute("aria-selected", String(onH)); h.b.tabIndex = onH ? 0 : -1; h.num.classList.toggle("is-on", onH); });
    metaEl.textContent = `hole ${i + 1} / ${n}`;
  }
  function select(i, focus = false) {
    i = clamp(i, 0, n - 1);
    if (i !== sel) { sel = i; show(i, !RM); host.dispatchEvent(new CustomEvent("hmc:change", { detail: { index: i, id: holes[i].name } })); }
    target = i; if (focus) holes[i].b.focus();
    if (RM) { x = i; v = 0; render(); } else kick();
  }

  /* ---------- physics ---------- */
  function step(dt) {
    const x0 = x;
    if (held) { const k = 900; v += (k * (hand - x) - 2 * Math.sqrt(k) * v) * dt; x += v * dt; }
    else {
      const F = K * (target - x) - 2 * ZETA * Math.sqrt(K) * v;
      if (Math.abs(v) < 0.02 && Math.abs(F) < MU) { v = 0; if (Math.abs(target - x) < 0.004) x = target; }
      else { v += (F - MU * Math.sign(v || F)) * dt; x += v * dt; }
    }
    x = clamp(x, -0.15, n - 0.85);
    // air through the window excites the reeds it passes
    const speed = Math.abs(x - x0) / dt;
    for (let i = 0; i < n; i++) {
      const h = holes[i], ov = Math.max(0, 1 - Math.abs(x - i));
      if (ov > 0 && speed > 0.05) {
        h.av += speed * ov * 22 * dt * h.w / 60;
        if (ov > 0.8 && sound && performance.now() - h.lastHit > 160) { h.lastHit = performance.now(); sound.reed(i, clamp(speed / 6, 0.25, 1)); }
      }
      h.av += (-h.w * h.w * h.a - 2 * REED_Z * h.w * h.av) * dt; h.a += h.av * dt;
      h.a = clamp(h.a, -1.4, 1.4);
    }
  }
  function render() {
    slide.style.setProperty("--x", x.toFixed(4));
    holes.forEach((h) => {
      const amp = Math.min(1, Math.hypot(h.a, h.av / h.w));
      const key = `${h.a.toFixed(2)}|${amp.toFixed(2)}`; if (key === h.shown) return; h.shown = key;
      h.reed.style.setProperty("--a", h.a.toFixed(3)); h.reed.style.setProperty("--amp", amp.toFixed(3)); h.num.style.setProperty("--a", (h.a * 0.6).toFixed(3));
    });
  }
  const busy = () => held || Math.abs(target - x) > 0.002 || Math.abs(v) > 0.002 || holes.some((h) => Math.abs(h.a) > 0.004 || Math.abs(h.av) > 0.05);
  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    acc += dt; while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    if (busy()) kick(); else { last = 0; holes.forEach((h) => { h.a = 0; h.av = 0; }); render(); }
  }
  function kick() { if (RM) { render(); return; } if (!raf && visible && !document.hidden && alive) raf = requestAnimationFrame(tick); }
  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };

  /* ---------- input ---------- */
  holes.forEach((h, i) => on(h.b, "click", () => { if (!dragged) select(i); }));
  on(tabsEl, "keydown", (e) => {
    let i = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") i = (sel + 1) % n; else if (e.key === "ArrowLeft" || e.key === "ArrowUp") i = (sel + n - 1) % n;
    else if (e.key === "Home") i = 0; else if (e.key === "End") i = n - 1;
    if (i === null) return; e.preventDefault(); select(i, true);
  });
  // dragging: grab the window (or anywhere on the comb), slide to a hole
  let pid = null, x0 = 0, px0 = 0, dragged = false, lastPx = 0, lastT = 0, vHand = 0;
  const holeW = () => (comb.clientWidth * 0.92) / n;
  on(comb, "pointerdown", (e) => {
    if (e.button > 0 || pid !== null) return;
    pid = e.pointerId; px0 = lastPx = e.clientX; lastT = performance.now(); x0 = x; dragged = false; vHand = 0;
  });
  on(comb, "pointermove", (e) => {
    if (e.pointerId !== pid) return;
    if (!dragged && Math.abs(e.clientX - px0) > 6) { dragged = true; held = true; comb.setPointerCapture(pid); comb.classList.add("is-grab"); }
    if (!dragged) return;
    const now = performance.now(), dt = Math.max(0.008, (now - lastT) / 1000);
    vHand = vHand * 0.5 + ((e.clientX - lastPx) / holeW() / dt) * 0.5; lastPx = e.clientX; lastT = now;
    hand = clamp(x0 + (e.clientX - px0) / holeW(), -0.15, n - 0.85);
    if (RM) { x = hand; render(); }
    kick();
  });
  const end = (e) => {
    if (e.pointerId !== pid) return; pid = null;
    if (!dragged) return;
    held = false; comb.classList.remove("is-grab");
    const proj = Math.round(clamp(x + (performance.now() - lastT > 90 ? 0 : vHand * 0.18), 0, n - 1));
    v = RM ? 0 : vHand * 0.6; select(proj, true);
    setTimeout(() => { dragged = false; }, 0);
  };
  on(comb, "pointerup", end); on(comb, "pointercancel", end);
  on(soundBtn, "click", () => {
    if (sound) { sound.close(); sound = null; } else { sound = makeSound(); if (sound && sound.ctx.state === "suspended") sound.ctx.resume(); }
    soundBtn.setAttribute("aria-pressed", String(!!sound)); soundLabel.textContent = sound ? "Sound on" : "Sound off";
  });

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(host);
  const onVis = () => { if (document.hidden) stop(); else kick(); };
  document.addEventListener("visibilitychange", onVis);
  show(sel, false); render();

  host.__hmc = { select, get index() { return sel; } };
  return () => {
    alive = false; stop(); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    offs.forEach((u) => u()); tabsEl.textContent = ""; numsEl.textContent = "";
    panels.forEach((p) => { p.hidden = false; p.classList.remove("is-in"); p.removeAttribute("id"); p.removeAttribute("role"); p.removeAttribute("aria-labelledby"); p.removeAttribute("tabindex"); });
    if (sound) sound.close(); sound = null; delete host.__hmc;
  };
}
