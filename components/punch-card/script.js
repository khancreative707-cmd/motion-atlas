import { clamp, reduced } from "../../js/core.js";

// Punch-card Settings — each switch is a hole. Punching spawns a chad particle (position, velocity, spin, and a flip
// angle that squashes it on its own axis as it tumbles), it falls under gravity into the tray, bounces with
// restitution 0.28 and settles in a pile: the landing height is the pile height of the 14px bin it fell into.

const G = 1700, MAXC = 80, BIN = 13;

export default function mount(root) {
  const host = root.querySelector(".ma-punch-card");
  if (!host) return () => {};
  const stage = host.querySelector("[data-pc-stage]"), card = host.querySelector("[data-pc-card]"), tray = host.querySelector("[data-pc-tray]");
  const cv = host.querySelector(".pc-canvas"), ctx = cv.getContext("2d");
  const holes = [...host.querySelectorAll("[data-pc-hole]")];
  const bitsEl = host.querySelector("[data-pc-bits]"), hexEl = host.querySelector("[data-pc-hex]"), readout = host.querySelector("[data-pc-readout]");
  const countEl = host.querySelector("[data-pc-count]"), live = host.querySelector("[data-pc-live]"), emptyBtn = host.querySelector("[data-pc-empty]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let chads = [], bins = [], dpr = 1, cw = 0, ch = 0, floor = 0, trayL = 0, trayR = 0, raf = 0, last = 0, visible = true, thumbT = 0;
  const bin = (x) => clamp(Math.floor((x - trayL) / BIN), 0, Math.max(0, Math.floor((trayR - trayL) / BIN)));
  const paper = () => "#efe7cf";

  const layout = () => {
    const sr = stage.getBoundingClientRect(), tr = tray.getBoundingClientRect();
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cw = sr.width; ch = sr.height;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    floor = tr.bottom - sr.top - 8; trayL = tr.left - sr.left + 12; trayR = tr.right - sr.left - 12;
    const need = Math.floor((trayR - trayL) / BIN) + 1; while (bins.length < need) bins.push(0);
    for (const c of chads) if (c.rest) { c.y = floor - bins[bin(c.x)] * 0; }
    rebuildPile(); draw();
  };

  // all resting chads re-seated deterministically so a resize never leaves them floating
  const rebuildPile = () => {
    bins = bins.map(() => 0);
    for (const c of chads) if (c.rest) { c.x = clamp(c.x, trayL, trayR); const b = bin(c.x); c.y = floor - 3 - bins[b] * 2.4; bins[b]++; }
  };

  const mask = () => holes.reduce((m, h, i) => m | (h.getAttribute("aria-checked") === "true" ? 1 << (holes.length - 1 - i) : 0), 0);
  const refresh = () => {
    const m = mask(), bits = m.toString(2).padStart(holes.length, "0"), hex = "0x" + m.toString(16).toUpperCase().padStart(2, "0");
    bitsEl.textContent = bits; hexEl.textContent = hex; readout.textContent = hex; countEl.textContent = chads.length;
    return { m, hex };
  };

  const spawn = (hole, settled) => {
    const sr = stage.getBoundingClientRect(), r = hole.getBoundingClientRect();
    const x = r.left - sr.left + r.width / 2, y = r.top - sr.top + r.height / 2;
    const c = { x, y, vx: -60 - Math.random() * 260, vy: -170 - Math.random() * 60, rot: (Math.random() - .5) * 1.2, vr: (Math.random() - .5) * 14, fl: Math.random() * 6, vf: 8 + Math.random() * 10, rest: false };
    if (settled || RM) { c.x = trayL + Math.random() * (trayR - trayL); settle(c); }
    chads.push(c); if (chads.length > MAXC) { const o = chads.shift(); if (o.rest) { rebuildPile(); } }
  };
  const settle = (c) => { const b = bin(c.x); c.y = floor - 3 - bins[b] * 2.4; bins[b]++; c.rest = true; c.vx = c.vy = c.vr = c.vf = 0; c.rot = (Math.random() - .5) * 0.7; c.fl = 0; };

  const step = (h) => {
    let moving = false;
    for (const c of chads) {
      if (c.rest) continue; moving = true;
      c.vy += G * h; c.x += c.vx * h; c.y += c.vy * h; c.rot += c.vr * h; c.fl += c.vf * h; c.vx *= 0.995;
      c.x = clamp(c.x, trayL, trayR);
      const fy = floor - 3 - bins[bin(c.x)] * 2.4;
      if (c.y >= fy) {
        c.y = fy;
        if (Math.abs(c.vy) < 150) { settle(c); } else { c.vy *= -0.28; c.vx *= 0.55; c.vr *= 0.4; c.vf *= 0.3; }
      }
    }
    return moving;
  };

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
    for (const c of chads) {
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
      const sy = c.rest ? 1 : Math.max(0.12, Math.abs(Math.cos(c.fl)));
      ctx.scale(1, sy); ctx.fillStyle = paper(); ctx.strokeStyle = "rgba(23,23,20,.4)"; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.rect(-10, -5, 20, 10); ctx.fill(); ctx.stroke(); ctx.restore();
    }
  }

  const loop = (t) => {
    raf = 0; if (!visible || document.hidden) { last = 0; return; }
    const dt = last ? Math.min(0.04, (t - last) / 1000) : 0.016; last = t;
    let n = Math.ceil(dt / (1 / 120)); const h = dt / n, any = (() => { let m = false; while (n--) m = step(h) || m; return m; })();
    draw(); refresh();
    if (any) raf = requestAnimationFrame(loop); else last = 0;
  };
  const kick = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop); };

  const toggle = (hole) => {
    const next = hole.getAttribute("aria-checked") !== "true";
    hole.setAttribute("aria-checked", String(next));
    hole.classList.remove("is-tape");
    if (next) {
      spawn(hole);
      if (!RM) { card.classList.remove("is-thump"); void card.offsetWidth; card.classList.add("is-thump"); }
    } else { void hole.offsetWidth; hole.classList.add("is-tape"); }
    const { m, hex } = refresh();
    live.textContent = `${hole.getAttribute("aria-label")} ${next ? "on" : "off"}`;
    host.dispatchEvent(new CustomEvent("pc:change", { bubbles: true, detail: { key: hole.dataset.key, on: next, mask: m, hex } }));
    if (RM) draw(); else kick();
  };
  holes.forEach((h) => on(h, "click", () => toggle(h)));
  on(card, "animationend", () => card.classList.remove("is-thump"));
  on(emptyBtn, "click", () => { chads = []; bins = bins.map(() => 0); draw(); refresh(); live.textContent = "Tray emptied"; });

  const ro = new ResizeObserver(layout); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && chads.some((c) => !c.rest)) kick(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && chads.some((c) => !c.rest)) kick(); });
  layout(); refresh();

  return () => { offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); raf = 0; chads = []; };
}
