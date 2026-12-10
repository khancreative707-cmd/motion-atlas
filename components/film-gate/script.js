import { clamp, reduced } from "../../js/core.js";

// Film Gate Scrubber — a strip of frames is a flywheel (friction coast); a spring pawl catches the nearest frame
// in the gate. Speed smears the strip (blur + skew), the projected picture weaves and flickers while it moves.

const PITCH = 132, FRICTION = 2.6, STEP = 1 / 120, CATCH = 520; // CATCH: px/s below which the pawl bites

export default function mount(root) {
  const host = root.querySelector(".ma-film-gate");
  if (!host) return () => {};
  const reel = host.querySelector(".fg-reel"), strip = host.querySelector("[data-fg-strip]");
  const proj = host.querySelector("[data-fg-proj]"), screen = host.querySelector("[data-fg-screen]");
  const nameEl = host.querySelector("[data-fg-name]"), stateEl = host.querySelector("[data-fg-state]");
  const readout = host.querySelector("[data-fg-readout]"), live = host.querySelector("[data-fg-live]");
  const frames = [...strip.querySelectorAll(".fg-frame")];
  const names = (host.dataset.frames || "").split(",");
  const n = frames.length, RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const nm = (i) => names[i] || `Frame ${i + 1}`;
  const fullSrc = (i) => frames[i].dataset.full || frames[i].querySelector("img").getAttribute("src").replace("-sm.", ".");

  let x = 0, v = 0, target = null, cur = -1, rw = 0;
  let drag = null, raf = 0, last = 0, acc = 0, visible = true, quiet = 0, announce = 0, t = 0;
  const maxX = (n - 1) * PITCH;
  const idx = () => clamp(Math.round(x / PITCH), 0, n - 1);

  const render = () => {
    strip.style.transform = `translate3d(${(rw / 2 - PITCH / 2 - x).toFixed(1)}px,0,0)`;
    const sp = Math.abs(v);
    const sm = RM ? 0 : Math.min(1, sp / 2400);
    strip.style.filter = sm > 0.04 ? `blur(${(sm * 3.2).toFixed(2)}px)` : "";
    strip.style.setProperty("--fg-skew", `${(clamp(v / 1200, -1, 1) * -5).toFixed(2)}deg`);
    const i = idx();
    frames.forEach((f, k) => { const d = Math.abs(x - k * PITCH) / PITCH; f.style.opacity = (1 - clamp(d - 0.5, 0, 3) * 0.2).toFixed(2); });
    if (i !== cur) {
      cur = i;
      proj.src = fullSrc(i);
      nameEl.textContent = nm(i);
      if (readout) readout.textContent = `frame ${String(i + 1).padStart(2, "0")} / ${n}`;
      reel.setAttribute("aria-valuenow", String(i + 1));
      reel.setAttribute("aria-valuetext", `frame ${i + 1} of ${n}, ${nm(i)}`);
      frames.forEach((f, k) => f.classList.toggle("is-gate", k === i));
      clearTimeout(announce);
      announce = setTimeout(() => { if (live) live.textContent = `Frame ${cur + 1}, ${nm(cur)}.`; host.dispatchEvent(new CustomEvent("fg:change", { bubbles: true, detail: { index: cur, name: nm(cur) } })); }, 250);
    }
    const moving = sp > 40 || drag;
    host.classList.toggle("is-running", !!moving && !RM);
    stateEl.textContent = moving ? "running" : "in the gate";
    // projected picture: gate weave + flicker, only while running
    const wv = moving && !RM ? Math.sin(t * 38) * Math.min(1, sp / 900) * 1.6 : 0;
    const fl = moving && !RM ? 1 - 0.1 * Math.min(1, sp / 900) * (0.5 + 0.5 * Math.sin(t * 61)) : 1;
    proj.style.transform = `translateY(${wv.toFixed(2)}px)`;
    proj.style.opacity = fl.toFixed(3);
  };

  const step = (h) => {
    t += h;
    if (drag) return;
    if (target !== null) {
      const k = 230, c = 15; // slightly underdamped pawl: a small overshoot
      v += (k * (target - x) - c * v) * h;
      x += v * h;
      if (Math.abs(target - x) < 0.15 && Math.abs(v) < 4) { x = target; v = 0; target = null; }
      return;
    }
    v *= Math.exp(-FRICTION * h);
    x += v * h;
    if (x < 0 || x > maxX) { x = clamp(x, 0, maxX); v *= -0.25; }
    if (Math.abs(v) < CATCH) target = clamp(Math.round(x / PITCH), 0, n - 1) * PITCH;
  };

  const tick = (now) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || STEP); last = now; acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = !drag && target === null && v === 0 ? quiet + 1 : 0;
    if (quiet > 6) { render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(tick); };
  const goto = (i) => {
    const tx = clamp(i, 0, n - 1) * PITCH;
    if (RM) { x = tx; v = 0; target = null; render(); return; }
    target = tx; v = 0; kick();
  };

  on(reel, "pointerdown", (e) => {
    if (e.button > 0) return;
    reel.focus({ preventScroll: true });
    drag = { id: e.pointerId, sx: e.clientX, x0: x, lx: e.clientX, lt: performance.now(), v: 0, cap: false };
    target = null; v = 0;
  });
  on(reel, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.sx;
    if (!drag.cap) { if (Math.abs(dx) < 3) return; drag.cap = true; try { reel.setPointerCapture(e.pointerId); } catch {} reel.classList.add("is-drag"); }
    const nx = drag.x0 - dx;
    x = nx < 0 ? nx * 0.35 : nx > maxX ? maxX + (nx - maxX) * 0.35 : nx; // rubber edge
    const now = performance.now(), dt = Math.max(1, now - drag.lt) / 1000;
    drag.v = drag.v * 0.6 + (-(e.clientX - drag.lx) / dt) * 0.4;
    drag.lx = e.clientX; drag.lt = now;
    kick();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const fresh = performance.now() - drag.lt < 80;
    const cap = drag.cap;
    v = cap && fresh && !RM ? clamp(drag.v, -5000, 5000) : 0;
    if (cap && RM) { x = clamp(x, 0, maxX); goto(Math.round(x / PITCH)); }
    else if (!cap) { // a tap on a frame pulls that frame into the gate
      const r = strip.getBoundingClientRect(); const k = Math.floor((e.clientX - r.left) / (PITCH)); if (k >= 0 && k < n) goto(k);
    }
    reel.classList.remove("is-drag");
    try { reel.releasePointerCapture(drag.id); } catch {}
    drag = null; kick();
  };
  on(reel, "pointerup", release); on(reel, "pointercancel", release); on(reel, "lostpointercapture", release);
  on(reel, "wheel", (e) => { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0; if (!d) return; e.preventDefault(); if (RM) { goto(idx() + Math.sign(d)); return; } v = clamp(v + d * 6, -4000, 4000); target = null; kick(); }, { passive: false });
  on(reel, "keydown", (e) => {
    const base = target !== null ? Math.round(target / PITCH) : idx();
    let i = null;
    switch (e.key) {
      case "ArrowRight": case "ArrowUp": i = base + (e.shiftKey ? 5 : 1); break;
      case "ArrowLeft": case "ArrowDown": i = base - (e.shiftKey ? 5 : 1); break;
      case "PageUp": i = base + 5; break; case "PageDown": i = base - 5; break;
      case "Home": i = 0; break; case "End": i = n - 1; break;
      default: return;
    }
    e.preventDefault(); goto(i);
  });

  const ro = new ResizeObserver(() => { rw = reel.clientWidth; render(); }); ro.observe(reel);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && (target !== null || v)) kick(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && (target !== null || v)) kick(); });
  rw = reel.clientWidth; render();

  return () => {
    offs.forEach((f) => f()); ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0; clearTimeout(announce); drag = null;
    host.classList.remove("is-running");
  };
}
