// Dust Settle — "Idle Dust".
// When the user goes still, grains drift down (terminal velocity + a slow wandering wind) and collide with ledges read
// from the DOM once per resize: the top edges of [data-ds-surface] cards and the real letter skylines of [data-ds-text].
// Each ledge keeps a 2px-bin height map; a landing grain rolls to the lower neighbour while the slope is steeper than
// its angle of repose, so dust piles up in soft drifts instead of a flat line. Any movement, scroll, key or tap converts
// every settled grain back into a ballistic particle (kicked hardest near the pointer) that puffs up and fades out.
import { clamp, reduced, loopWhileVisible } from "../../js/core.js";

const IDLE_AFTER = 1600, BIN = 2;

// Rasterise a headline's words (same font, same positions) into a scratch canvas and read, per 2px column, the top-most
// inked pixel of each line: a skyline of the actual letter shapes, so dust sits on the shoulders of an "n" and the
// dot of an "i", and falls through the gaps between words.
const scratch = typeof document !== "undefined" ? document.createElement("canvas") : null;
function textSkylines(el, r, add) {
  const sctx = scratch && scratch.getContext("2d", { willReadFrequently: true });
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const words = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const cs = getComputedStyle(node.parentElement);
    const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    for (const m of node.data.matchAll(/\S+/g)) {
      range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
      for (const b of range.getClientRects()) words.push({ t: m[0], font, ls: cs.letterSpacing, x: b.left - r.left, y: b.top - r.top, w: b.width, h: b.height });
    }
  }
  if (!words.length) return;
  // group into lines
  const lines = [];
  for (const w of words) {
    const ln = lines.find((l) => Math.abs(l.y - w.y) < w.h * 0.4);
    if (ln) { ln.x0 = Math.min(ln.x0, w.x); ln.x1 = Math.max(ln.x1, w.x + w.w); ln.h = Math.max(ln.h, w.h); ln.words.push(w); }
    else lines.push({ y: w.y, h: w.h, x0: w.x, x1: w.x + w.w, words: [w] });
  }
  for (const ln of lines) {
    const x0 = Math.floor(ln.x0), wpx = Math.ceil(ln.x1 - x0) + 2, hpx = Math.ceil(ln.h) + 2, n = Math.ceil(wpx / BIN) + 1;
    const base = new Float32Array(n).fill(NaN);
    if (sctx) {
      scratch.width = wpx; scratch.height = hpx;
      sctx.clearRect(0, 0, wpx, hpx); sctx.fillStyle = "#000"; sctx.textBaseline = "alphabetic";
      for (const w of ln.words) {
        sctx.font = w.font;
        if ("letterSpacing" in sctx) sctx.letterSpacing = w.ls === "normal" ? "0px" : w.ls;
        const m = sctx.measureText(w.t);
        const asc = m.fontBoundingBoxAscent || w.h * 0.8, desc = m.fontBoundingBoxDescent || w.h * 0.2;
        sctx.fillText(w.t, w.x - x0, w.y - ln.y + (w.h - asc - desc) / 2 + asc);
      }
      const px = sctx.getImageData(0, 0, wpx, hpx).data;
      for (let i = 0; i < n; i++) {
        let best = Infinity;
        for (let dx = 0; dx < BIN; dx++) {
          const x = i * BIN + dx; if (x >= wpx) break;
          for (let y = 0; y < hpx; y++) if (px[(y * wpx + x) * 4 + 3] > 140) { if (y < best) best = y; break; }
        }
        if (best !== Infinity) base[i] = ln.y + best + 0.4;
      }
    }
    add(x0, x0 + wpx, 0, 3.2, 1, base);
  }
}

export default function mount(root) {
  const host = root.querySelector(".ma-dust-settle");
  const canvas = root.querySelector(".ds-canvas");
  if (!host || !canvas) return () => {};
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const clockEl = root.querySelector("[data-ds-clock]");
  const stateEl = root.querySelector("[data-ds-state]");
  const countEl = root.querySelector("[data-ds-count]");
  const toastEl = root.querySelector("[data-ds-toast]");
  const still = reduced();
  const coarse = matchMedia("(pointer: coarse)").matches;
  const CAP = coarse ? 1100 : 3200;

  // settled grains are baked into an offscreen layer; only airborne ones are drawn per frame
  const layer = document.createElement("canvas");
  const lctx = layer.getContext("2d");
  let W = 0, H = 0, dpr = 1, ink = "#f2f1ea";
  let ledges = [];      // { x0, x1, y, cap, h: Float32Array }
  let settled = [];     // { x, y, s, a }
  let air = [];         // { x, y, vx, vy, s, a, life, fade, puff }
  let lastActive = performance.now(), idle = false, idleStart = 0, wind = Math.random() * 100;
  let toastTimer = 0, lastCountT = 0, lastClockT = 0, lastPX = -1e4, lastPY = -1e4, puffX = -1e4, puffY = -1e4;
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // dust is never pure paper or pure ink: it has to read on the page *and* on the letters
  const dustTone = () => getComputedStyle(host).getPropertyValue(document.documentElement.dataset.theme === "light" ? "--ma-fg-subtle" : "--ma-fg-muted").trim() || "#b3b0a4";
  const readColors = () => {
    ink = dustTone();
    redrawLayer();
  };

  // ---------- geometry: read once per resize ----------
  const measure = () => {
    const r = host.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    for (const c of [canvas, layer]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const old = ledges;
    ledges = [];
    // grip: chance a passing grain sticks (card edges are thin; the letters are where we want it to show)
    const add = (x0, x1, y, cap, grip = 1, base = null) => {
      if (x1 - x0 < 8) return;
      const n = Math.ceil((x1 - x0) / BIN) + 1;
      ledges.push({ x0, x1, cap, grip, base: base || new Float32Array(n).fill(y), h: new Float32Array(n) });
    };
    root.querySelectorAll("[data-ds-surface]").forEach((el) => {
      const b = el.getBoundingClientRect(); if (!b.width) return;
      const rad = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, b.height / 2);
      add(b.left - r.left + rad * 0.7, b.right - r.left - rad * 0.7, b.top - r.top + 0.5, 4, 0.4);
    });
    root.querySelectorAll("[data-ds-text]").forEach((el) => textSkylines(el, r, add));
    add(0, W, H - 1, 4, 0.5); // the floor
    // geometry changed: re-settle the same amount of dust onto the new ledges (no visible jump)
    const keep = settled.length; settled = [];
    redrawLayer();
    if (old.length && keep) preseed(keep);
  };

  // a settled grain: a soft round speck, slightly flattened, resting on its surface
  const dot = (g) => { lctx.globalAlpha = g.a; lctx.beginPath(); lctx.ellipse(g.x, g.y - g.s * 0.45, g.s * 0.75, g.s * 0.5, 0, 0, 6.2832); lctx.fill(); };
  const redrawLayer = () => {
    lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lctx.clearRect(0, 0, W, H);
    lctx.fillStyle = ink;
    for (const g of settled) dot(g);
    lctx.globalAlpha = 1;
  };

  // drop a grain onto ledge L at x; returns the grain or null if the ledge is full there
  const topAt = (L, b) => L.base[b] - L.h[b]; // NaN = a gap between letters
  const land = (L, x, s, a) => {
    let b = clamp(Math.round((x - L.x0) / BIN), 0, L.h.length - 1);
    if (Number.isNaN(L.base[b])) return null;
    // roll toward the lower neighbour while the slope beats the angle of repose (bins are 2px)
    for (let k = 0; k < 14; k++) {
      const me = topAt(L, b);
      const l = b > 0 ? topAt(L, b - 1) : NaN, rr = b < L.h.length - 1 ? topAt(L, b + 1) : NaN;
      const dl = Number.isNaN(l) ? -1 : l - me, dr = Number.isNaN(rr) ? -1 : rr - me; // >0: neighbour sits lower
      if (dl > 0.7 && dl >= dr) b--; else if (dr > 0.7) b++; else break;
    }
    if (L.h[b] >= L.cap) return null;
    const gx = L.x0 + b * BIN + (rnd() - 0.5) * BIN * 2.4, gy = topAt(L, b) + rnd() * 0.6;
    // a grain spreads a little: soft drifts, not hair
    L.h[b] += s * 0.22;
    for (let o = 1; o <= 2; o++) { const k = s * (o === 1 ? 0.11 : 0.05); if (b - o >= 0) L.h[b - o] += k; if (b + o < L.h.length) L.h[b + o] += k; }
    const g = { x: gx, y: gy, s, a };
    settled.push(g);
    lctx.fillStyle = ink; dot(g); lctx.globalAlpha = 1;
    return g;
  };

  // instant dusting (first paint, and the reduced-motion version)
  const preseed = (n) => {
    const wt = (L) => (L.x1 - L.x0) * (L.grip < 1 ? 0.5 : 2.6);
    const total = ledges.reduce((t, L) => t + wt(L), 0);
    for (let i = 0; i < n && settled.length < CAP; i++) {
      let pick = rnd() * total, L = ledges[0];
      for (const q of ledges) { pick -= wt(q); if (pick <= 0) { L = q; break; } }
      land(L, L.x0 + rnd() * (L.x1 - L.x0), 0.9 + rnd() * 1.2, 0.55 + rnd() * 0.4);
    }
  };

  // ---------- activity ----------
  const fmt = (ms) => { const t = ms / 1000, m = Math.floor(t / 60), s = t - m * 60; return `${String(m).padStart(2, "0")}:${s.toFixed(1).padStart(4, "0")}`; };

  const shake = () => {
    const n = settled.length;
    if (!n && !air.length) return 0;
    for (const g of settled) {
      const dx = g.x - puffX, dy = g.y - puffY, near = Math.exp(-(dx * dx + dy * dy) / (2 * 180 * 180));
      const k = 0.35 + 0.9 * near;
      air.push({ x: g.x, y: g.y - 1, vx: (rnd() - 0.5) * 120 * k + (dx > 0 ? 1 : -1) * 40 * near, vy: -(30 + rnd() * 150) * k, s: g.s, a: g.a, life: 1, fade: 0.7 + rnd() * 0.9, puff: true });
    }
    for (const p of air) if (!p.puff) { p.puff = true; p.fade = 1.4; }
    settled = []; ledges.forEach((L) => L.h.fill(0));
    lctx.clearRect(0, 0, W, H);
    return n;
  };

  const showToast = (gone, n) => {
    if (!toastEl) return;
    toastEl.innerHTML = `<b>back</b><span>away for ${fmt(gone).replace(/\.\d$/, "")} · ${n.toLocaleString("en-US")} grains <i>shaken off</i></span>`;
    host.toggleAttribute("data-toast", true);
    requestAnimationFrame(() => toastEl.toggleAttribute("data-show", true));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.removeAttribute("data-show"); host.removeAttribute("data-toast"); }, 3400);
  };

  const activity = (x, y) => {
    const now = performance.now();
    lastActive = now;
    if (x !== undefined) { puffX = x; puffY = y; }
    if (!idle) return;
    idle = false; host.removeAttribute("data-idle");
    if (stateEl) stateEl.textContent = "present";
    const gone = now - idleStart;
    if (still) {
      canvas.style.opacity = "0";
      const n = settled.length;
      setTimeout(() => { if (!idle) { settled = []; ledges.forEach((L) => L.h.fill(0)); redrawLayer(); drawFrame(); } }, 900);
      if (gone > 3000 && n) showToast(gone, n);
    } else {
      const n = shake();
      if (gone > 3000 && n > 20) showToast(gone, n);
    }
    if (clockEl) clockEl.textContent = fmt(0);
  };

  const goIdle = (now) => {
    idle = true; idleStart = lastActive; host.toggleAttribute("data-idle", true);
    if (stateEl) stateEl.textContent = "idle";
    if (still) { settled = []; ledges.forEach((L) => L.h.fill(0)); redrawLayer(); preseed(CAP * 0.55); drawFrame(); canvas.style.opacity = "1"; }
  };

  const local = (e) => { const r = host.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onMove = (e) => {
    const [x, y] = local(e);
    if (Math.abs(x - lastPX) + Math.abs(y - lastPY) < 3) return; // sensor noise isn't a person
    lastPX = x; lastPY = y; activity(x, y);
  };
  const onDown = (e) => { const [x, y] = local(e); activity(x, y); };
  const onWheel = () => activity(W / 2, H * 0.3);
  const onKey = () => activity(W / 2, H * 0.3);
  const onScroll = () => activity(W / 2, H * 0.3);
  root.addEventListener("pointermove", onMove, { passive: true });
  root.addEventListener("pointerdown", onDown, { passive: true });
  root.addEventListener("wheel", onWheel, { passive: true });
  root.addEventListener("keydown", onKey);
  window.addEventListener("scroll", onScroll, { passive: true, capture: true });

  // ---------- simulation ----------
  const spawn = (dt, t) => {
    const ramp = clamp((t + 0.6) / 3, 0, 1);
    const rate = (coarse ? 70 : 190) * ramp;
    let k = rate * dt;
    while (k > 0 && settled.length + air.length < CAP) {
      if (rnd() > k) break; k -= 1;
      const fromTop = rnd() < 0.45; // some arrive from above, most are already in the air and drift into the light
      air.push({ x: rnd() * W, y: fromTop ? -4 : rnd() * H * 0.85, vx: 0, vy: 30 + rnd() * 30, s: 0.9 + rnd() * 1.2, a: 0.55 + rnd() * 0.4, life: fromTop ? 1 : 0, fade: 0, puff: false });
    }
  };

  const step = (dt, t) => {
    wind += dt * 0.25;
    const next = [];
    for (const p of air) {
      if (p.puff) {
        p.vy += 340 * dt; const d = Math.exp(-dt * 2.2); p.vx *= d; p.vy *= d;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.life -= dt / p.fade;
        if (p.life > 0 && p.y < H + 4) next.push(p);
        continue;
      }
      if (p.life < 1) p.life = Math.min(1, p.life + dt * 1.6);
      // terminal fall + slow wandering wind + a pinch of brownian jitter
      const gust = Math.sin(wind + p.y * 0.012) * 9 + Math.sin(wind * 2.3 + p.x * 0.02) * 4;
      p.vx += ((gust - p.vx) * 1.5 + (rnd() - 0.5) * 30) * dt;
      p.vy += ((44 + p.s * 22 - p.vy) * 0.8) * dt;
      const py = p.y; p.x += p.vx * dt; p.y += p.vy * dt;
      let landed = false;
      for (const L of ledges) {
        if (p.x < L.x0 || p.x > L.x1) continue;
        const b = clamp(Math.round((p.x - L.x0) / BIN), 0, L.h.length - 1), top = topAt(L, b);
        if (Number.isNaN(top)) continue;
        if (py <= top && p.y >= top - 0.5 && rnd() < L.grip && land(L, p.x, p.s, p.a * p.life)) { landed = true; break; }
      }
      if (!landed && p.y < H + 4 && p.x > -10 && p.x < W + 10) next.push(p);
    }
    air = next;
  };

  function drawFrame() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(layer, 0, 0);
    if (!air.length) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = ink;
    for (const p of air) {
      ctx.globalAlpha = p.a * clamp(p.life, 0, 1) * (p.puff ? 1 : 0.42);
      ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    ctx.globalAlpha = 1;
  }

  const ro = new ResizeObserver(() => { measure(); drawFrame(); });
  ro.observe(host);
  const mo = new MutationObserver(() => { readColors(); drawFrame(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  ink = dustTone();
  measure();
  let alive = true;
  document.fonts?.ready?.then(() => { if (alive) { measure(); drawFrame(); } });

  // arrive already a little dusty — the first move you make is the reveal
  if (!still) { preseed(Math.round(CAP * 0.5)); idle = true; idleStart = lastActive; host.toggleAttribute("data-idle", true); if (stateEl) stateEl.textContent = "idle"; }
  else canvas.style.opacity = "0";
  drawFrame();

  let lastT = 0, dirty = true;
  const tick = (t) => {
    const dt = Math.min(0.05, lastT ? t - lastT : 0.016); lastT = t;
    const now = performance.now();
    if (!idle && now - lastActive > IDLE_AFTER) goIdle(now);
    if (now - lastClockT > (still ? 1000 : 100)) {
      lastClockT = now;
      if (clockEl && idle) clockEl.textContent = fmt(now - idleStart);
    }
    if (countEl && now - lastCountT > 200) { lastCountT = now; countEl.textContent = settled.length.toLocaleString("en-US"); }
    if (still) return;
    if (idle) spawn(dt, (now - idleStart) / 1000);
    if (air.length) { step(dt, t); dirty = true; }
    if (dirty) { drawFrame(); dirty = air.length > 0; }
  };
  const stop = loopWhileVisible(host, tick);

  return () => {
    alive = false; stop(); ro.disconnect(); mo.disconnect(); clearTimeout(toastTimer);
    root.removeEventListener("pointermove", onMove); root.removeEventListener("pointerdown", onDown);
    root.removeEventListener("wheel", onWheel); root.removeEventListener("keydown", onKey);
    window.removeEventListener("scroll", onScroll, { capture: true });
    host.removeAttribute("data-idle"); host.removeAttribute("data-toast");
    if (toastEl) { toastEl.removeAttribute("data-show"); toastEl.textContent = ""; }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
}
