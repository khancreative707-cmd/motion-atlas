import { clamp, reduced } from "../../js/core.js";

// Flip-book — scroll is your thumb on the corner of a flip-book. The scroll position says how many pages should
// have gone; the thumb lets them go one at a time (faster the further behind it is, up to a real riffle rate).
// Each released page is a rigid hinge with gravity (θ'' = −g·cos θ − c·ω|ω|): it springs off the stack, slows
// through upright, falls onto the other side and bounces. The free edge lags the hinge by an amount set by the
// page's angular speed (air resistance), so pages curl as they flip. Pages are drawn as perspective-projected
// strips of the frame image; the front shows the drawing, the back its faint print-through, mirrored.

const N = 40;            // pages / frames
const G = 90;            // gravity / page length (1/s²)
const W0 = 17;           // release speed off the thumb (rad/s)
const DRAG = 0.035;      // quadratic air drag on the page
const CURL = 0.055;      // how much the free edge lags per rad/s
const STRIPS = 18;
const STEP = 1 / 240;
const F = 1100;          // camera focal length (px)
const INK = "#171714", LIME = "#d0ff41", PAPER = "#f5f1e6", PAPER2 = "#ece6d6";

// the drawing: a ball dropped onto a line, bouncing with squash & stretch, then rolling out — simulated once
const BALL = (() => {
  const out = []; let x = 0.1, y = 0.08, vx = 0.62, vy = 0, t = 0;
  const g = 3.4, e = 0.62, dt = 1 / 600, ground = 0.72, per = 1 / 30;
  let next = 0, squash = 0;
  while (out.length < N) {
    vy += g * dt; x += vx * dt; y += vy * dt; t += dt;
    squash *= Math.exp(-dt * 30);
    if (y > ground) { y = ground; if (vy > 0.25) { squash = Math.min(1, vy / 1.6); vy = -vy * e; } else vy = 0; vx *= 0.96; }
    if (t >= next) { out.push({ x, y, vx, vy, squash, ground }); next += per; }
  }
  return out;
})();

export default function mount(root) {
  const host = root.querySelector(".ma-flip-book");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const scroller = q("[data-fb-scroll]"), canvas = q(".fb-canvas"), hint = q("[data-fb-hint]");
  const readout = q("[data-fb-readout]"), fill = q("[data-fb-fill]"), live = q("[data-fb-live]");
  const playBtn = q("[data-fb-play]"), rewBtn = q("[data-fb-rewind]");
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let cw = 0, ch = 0, dpr = 1, pw = 0, ph = 0, spineX = 0, topY = 0;
  const pages = Array.from({ length: N }, () => ({ th: 0, w: 0, goal: 0 }));   // goal 0 = right stack, 1 = left
  let target = 0, nextRelease = 0, clock = 0, shownPage = -1, liveT = 0;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, play = null, drag = null;
  const cache = new Map();   // frame index → {front, back} canvases (small LRU)

  /* ---------- page art ---------- */
  const rnd = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
  const drawFrame = (c, i) => {
    const w = pw, h = ph, b = BALL[i];
    c.fillStyle = PAPER; c.fillRect(0, 0, w, h);
    const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, "rgba(0,0,0,.06)"); g.addColorStop(0.06, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = INK;
    // hand-drawn ground line, re-inked each page (the line 'boils' like a real flip-book)
    const gy = b.ground * h + 0.07 * h;
    c.lineWidth = 1.4; c.beginPath();
    for (let k = 0; k <= 12; k++) { const x = w * (0.06 + 0.88 * (k / 12)), y = gy + (rnd(i, k) - 0.5) * 1.6; k ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
    // shadow shrinks as the ball rises
    const r = h * 0.07, bx = b.x * w, by = b.y * h + 0.07 * h - r * 0.2;
    const lift = clamp((gy - by - r) / (h * 0.6), 0, 1);
    c.fillStyle = `rgba(23,23,20,${(0.22 - lift * 0.15).toFixed(3)})`;
    c.beginPath(); c.ellipse(bx, gy + 1, r * (1.1 - lift * 0.5), r * 0.22 * (1 - lift * 0.4), 0, 0, Math.PI * 2); c.fill();
    // squash on contact, stretch along the velocity in flight (area preserved)
    const sp = Math.hypot(b.vx, b.vy), st = clamp(sp * 0.16, 0, 0.32) * (1 - b.squash);
    const sq = b.squash * 0.38;
    const ang = b.squash > 0.05 ? 0 : Math.atan2(b.vy, b.vx);
    c.save(); c.translate(bx, by + sq * r * 0.6); c.rotate(ang);
    const sx = b.squash > 0.05 ? 1 + sq : 1 + st, sy = 1 / sx;
    c.scale(sx, sy);
    c.beginPath();
    for (let k = 0; k <= 20; k++) { const a = (k / 20) * Math.PI * 2, rr = r * (1 + (rnd(i, k + 20) - 0.5) * 0.06); k ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    c.closePath(); c.fillStyle = LIME; c.fill(); c.lineWidth = 1.5 / Math.sqrt(sx * sy); c.stroke();
    c.restore();
    // speed lines when it is really moving
    if (sp > 1.1 && b.squash < 0.2) {
      c.lineWidth = 1; c.globalAlpha = 0.5;
      const ux = -b.vx / sp, uy = -b.vy / sp;
      for (let k = -1; k <= 1; k++) { const ox = -uy * k * r * 0.55, oy = ux * k * r * 0.55; c.beginPath(); c.moveTo(bx + ux * r * 1.4 + ox, by + uy * r * 1.4 + oy); c.lineTo(bx + ux * r * (2.2 + rnd(i, k + 40)) + ox, by + uy * r * (2.2 + rnd(i, k + 40)) + oy); c.stroke(); }
      c.globalAlpha = 1;
    }
    // folio + title stamp
    c.fillStyle = "rgba(23,23,20,.55)"; c.font = `500 ${Math.round(h * 0.06)}px "Geist Mono", ui-monospace, monospace`;
    c.textAlign = "right"; c.textBaseline = "bottom"; c.fillText(String(i + 1).padStart(2, "0"), w - h * 0.06, h - h * 0.05);
    c.textAlign = "left"; c.fillText("a ball, briefly", h * 0.08, h - h * 0.05);
  };
  const getFrame = (i) => {
    let f = cache.get(i);
    if (f) { cache.delete(i); cache.set(i, f); return f; }
    const mk = () => { const c = document.createElement("canvas"); c.width = Math.ceil(pw * dpr); c.height = Math.ceil(ph * dpr); const x = c.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); return [c, x]; };
    const [front, fx] = mk(); drawFrame(fx, i);
    const [back, bx] = mk();
    bx.fillStyle = PAPER2; bx.fillRect(0, 0, pw, ph);
    bx.globalAlpha = 0.07; bx.drawImage(front, 0, 0, pw, ph); bx.globalAlpha = 1;  // print-through (mirrors itself when drawn turned over)
    f = { front, back };
    cache.set(i, f);
    if (cache.size > 14) cache.delete(cache.keys().next().value);
    return f;
  };
  let covers = null;
  const makeCovers = () => {
    const mk = (draw) => { const c = document.createElement("canvas"); c.width = Math.ceil(pw * dpr); c.height = Math.ceil(ph * dpr); const x = c.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); draw(x); return c; };
    covers = {
      inside: mk((c) => {
        c.fillStyle = LIME; c.fillRect(0, 0, pw, ph);
        c.fillStyle = INK; c.textBaseline = "alphabetic";
        c.font = `italic 500 ${Math.round(ph * 0.17)}px Fraunces, Georgia, serif`; c.fillText("a ball,", pw * 0.12, ph * 0.46);
        c.fillText("briefly.", pw * 0.12, ph * 0.66);
        c.font = `500 ${Math.round(ph * 0.055)}px "Geist Mono", ui-monospace, monospace`; c.globalAlpha = 0.7; c.fillText("FLIP-BOOK · 40 PAGES", pw * 0.12, ph * 0.84);
      }),
      end: mk((c) => {
        c.fillStyle = PAPER2; c.fillRect(0, 0, pw, ph);
        c.fillStyle = INK; c.globalAlpha = 0.6; c.textAlign = "center";
        c.font = `italic 500 ${Math.round(ph * 0.12)}px Fraunces, Georgia, serif`; c.fillText("fin.", pw / 2, ph * 0.56);
      }),
    };
  };

  /* ---------- projection + page drawing ---------- */
  const cx = () => (cw < 440 ? spineX + pw * 0.2 : cw / 2);
  const project = (X, Z) => { const s = F / (F - Z); return { x: cx() + (X - cx()) * s, s }; };
  const lightRGBA = (shade) => `rgba(12,12,10,${shade.toFixed(3)})`;
  // draw one page hinged at the spine, hinge angle th (0 = flat right, π = flat left), curled by ω
  const drawPage = (i, th, w) => {
    const frames = i >= 0 ? getFrame(i) : null;
    const curl = clamp(-w * CURL, -0.9, 0.9);   // trailing edge lags the direction of travel
    let X = spineX, Z = 0;
    const du = pw / STRIPS;
    let p0 = project(X, Z);
    for (let k = 0; k < STRIPS; k++) {
      const u = (k + 0.5) / STRIPS;
      const a = th + curl * u * u;
      const X1 = X + Math.cos(a) * du, Z1 = Z + Math.sin(a) * du;
      const p1 = project(X1, Z1);
      const s = (p0.s + p1.s) / 2, hh = ph * s;
      const facing = Math.cos(a);       // >0: front towards us
      const img = facing >= 0 ? frames?.front : frames?.back;
      const a11 = (p1.x - p0.x) / du;
      if (Math.abs(a11) > 0.002 && img) {
        ctx.setTransform(a11 * dpr, 0, 0, s * dpr, p0.x * dpr, (topY + ph / 2 - hh / 2) * dpr);
        const sx0 = k * du * dpr;
        ctx.drawImage(img, sx0, 0, Math.max(1, du * dpr + 0.6), img.height, k * du - k * du, 0, du + 0.4, ph);
        const shade = (1 - Math.abs(facing)) * 0.34 + (facing < 0 ? 0.05 : 0);
        if (shade > 0.01) { ctx.fillStyle = lightRGBA(shade); ctx.fillRect(0, 0, du + 0.4, ph); }
      }
      X = X1; Z = Z1; p0 = p1;
    }
  };
  const drawFlat = (img, left, count) => {
    // a stack: page edges stepped under it, then the top sheet
    const x = left ? spineX - pw : spineX, n = Math.min(10, Math.ceil(count / 3));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let k = n; k >= 1; k--) {
      ctx.fillStyle = k % 2 ? "#d9d2bf" : "#e6dfcc";
      ctx.fillRect(left ? x - k * 0.6 : x, topY + k * 0.9, pw + k * 0.6, ph);
    }
    if (img) ctx.drawImage(img, x, topY, pw, ph);
  };

  const render = () => {
    if (!cw) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // soft desk shadow under the open book
    const light = document.documentElement.dataset.theme === "light";
    ctx.save(); ctx.translate(spineX, topY + ph * 0.7); ctx.scale(1, 0.32);
    const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, pw * 1.2);
    sh.addColorStop(0, light ? "rgba(60,50,20,.22)" : "rgba(0,0,0,.45)"); sh.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sh; ctx.fillRect(-pw * 1.3, -pw * 1.3, pw * 2.6, pw * 2.6); ctx.restore();
    // stacks
    let leftTop = -1, rightTop = -1, nl = 0, nr = 0;
    for (let i = 0; i < N; i++) {
      const p = pages[i];
      if (p.th >= Math.PI - 1e-4 && p.w === 0) { leftTop = i; nl++; }
      else if (p.th <= 1e-4 && p.w === 0) { if (rightTop < 0) rightTop = i; nr++; }
    }
    drawFlat(leftTop >= 0 ? null : covers.inside, true, nl + 3);
    drawFlat(rightTop >= 0 ? getFrame(rightTop).front : covers.end, false, nr + 3);
    if (leftTop >= 0) { ctx.setTransform(-dpr, 0, 0, dpr, (2 * spineX) * dpr, 0); ctx.drawImage(getFrame(leftTop).back, spineX, topY, pw, ph); }
    // flying pages: left half far-to-near, then right half
    const fly = [];
    for (let i = 0; i < N; i++) { const p = pages[i]; if (!((p.th >= Math.PI - 1e-4 || p.th <= 1e-4) && p.w === 0)) fly.push(i); }
    fly.filter((i) => pages[i].th > Math.PI / 2).sort((a, b) => pages[b].th - pages[a].th).forEach((i) => drawPage(i, pages[i].th, pages[i].w));
    fly.filter((i) => pages[i].th <= Math.PI / 2).sort((a, b) => pages[a].th - pages[b].th).forEach((i) => drawPage(i, pages[i].th, pages[i].w));
    // binding: tape over the spine + two staples
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#262622"; ctx.fillRect(spineX - 5, topY - 4, 10, ph + 8);
    ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(spineX - 5, topY - 4, 3, ph + 8);
    ctx.fillStyle = "#b9b6ad";
    for (const f of [0.22, 0.78]) ctx.fillRect(spineX - 1, topY + ph * f - 7, 2, 14);
  };

  /* ---------- physics ---------- */
  const goalCount = () => pages.reduce((n, p) => n + p.goal, 0);
  const step = (h) => {
    clock += h;
    // the thumb: release (or pull back) one page at a time, faster the further behind it is
    const have = goalCount(), diff = target - have;
    if (diff !== 0 && clock >= nextRelease) {
      if (diff > 0) { const i = pages.findIndex((p) => p.goal === 0); if (i >= 0) { pages[i].goal = 1; pages[i].w = Math.max(pages[i].w, W0 * (0.92 + Math.random() * 0.16)); } }
      else { let i = -1; for (let k = N - 1; k >= 0; k--) if (pages[k].goal === 1) { i = k; break; } if (i >= 0) { pages[i].goal = 0; pages[i].w = Math.min(pages[i].w, -W0 * (0.92 + Math.random() * 0.16)); } }
      nextRelease = clock + 1 / clamp(9 + Math.abs(diff) * 5, 9, 46);
    }
    for (let i = 0; i < N; i++) {
      const p = pages[i];
      if (p.w === 0 && (p.th === 0 || p.th === Math.PI)) {
        // resting; a page whose goal flipped but has no speed yet gets nudged by the thumb above
        continue;
      }
      p.w += (-G * Math.cos(p.th) - DRAG * p.w * Math.abs(p.w) * 3) * h;
      p.th += p.w * h;
      if (p.th >= Math.PI) { p.th = Math.PI; p.w = p.w > 1.2 ? -p.w * 0.22 : 0; }
      else if (p.th <= 0) { p.th = 0; p.w = p.w < -1.2 ? -p.w * 0.22 : 0; }
      // a page that stalled on the wrong side of upright for its goal gets a hand
      if (p.goal === 1 && p.th < Math.PI / 2 && Math.abs(p.w) < 0.4 && p.th > 0.02) p.w += 30 * h * 10;
      if (p.goal === 0 && p.th > Math.PI / 2 && Math.abs(p.w) < 0.4 && p.th < Math.PI - 0.02) p.w -= 30 * h * 10;
    }
    // pages can't pass through each other: earlier pages stay at or beyond later ones
    for (let i = 1; i < N; i++) {
      const a = pages[i - 1], b = pages[i];
      if (b.th > a.th) { const m = (a.th + b.th) / 2; a.th = b.th = m; const v = (a.w + b.w) / 2; a.w = Math.max(a.w, v); b.w = Math.min(b.w, v); }
    }
  };

  /* ---------- scroll → target ---------- */
  const progress = () => { const m = scroller.scrollHeight - scroller.clientHeight; return m > 0 ? clamp(scroller.scrollTop / m, 0, 1) : 0; };
  const say = (t) => { if (!live) return; clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 400); };
  const syncUI = () => {
    const p = progress();
    target = Math.round(p * N);
    fill.style.transform = `scaleX(${p.toFixed(4)})`;
    if (hint) hint.classList.toggle("is-gone", p > 0.02);
    if (target !== shownPage) {
      shownPage = target;
      readout.textContent = `page ${String(target).padStart(2, "0")} / ${N}`;
      if (target === N) say("Riffled to the end. The ball rolls out.");
      else if (target === 0) say("Back at the cover.");
    }
  };
  on(scroller, "scroll", () => { syncUI(); kick(); }, { passive: true });

  // mouse: drag the page corner leftwards to riffle (touch scrolls natively)
  on(canvas, "pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button > 0) return;
    e.preventDefault(); cancelPlay();
    drag = { id: e.pointerId, x: e.clientX, st: scroller.scrollTop };
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    canvas.classList.add("is-drag");
  });
  on(canvas, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const m = scroller.scrollHeight - scroller.clientHeight;
    scroller.scrollTop = clamp(drag.st + ((drag.x - e.clientX) / (pw * 1.6)) * m, 0, m);
  });
  const up = (e) => { if (!drag || (e && e.pointerId !== drag.id)) return; try { canvas.releasePointerCapture(drag.id); } catch {} drag = null; canvas.classList.remove("is-drag"); };
  on(canvas, "pointerup", up); on(canvas, "pointercancel", up); on(canvas, "lostpointercapture", up);

  // Riffle / Rewind: glide the scroller (a steady thumb), not a jump
  let playRaf = 0;
  const cancelPlay = () => { if (playRaf) cancelAnimationFrame(playRaf); playRaf = 0; play = null; };
  const glide = (to, dur) => {
    cancelPlay();
    const m = scroller.scrollHeight - scroller.clientHeight;
    if (RM) { scroller.scrollTop = to * m; return; }
    play = { from: scroller.scrollTop, to: to * m, t0: performance.now(), dur };
    const tick = (t) => {
      playRaf = 0;
      if (!play) return;
      const k = clamp((t - play.t0) / play.dur, 0, 1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      scroller.scrollTop = play.from + (play.to - play.from) * e;
      if (k < 1 && visible && !document.hidden) playRaf = requestAnimationFrame(tick); else play = null;
    };
    playRaf = requestAnimationFrame(tick);
  };
  on(playBtn, "click", () => glide(progress() > 0.98 ? 0 : 1, 2200));
  on(rewBtn, "click", () => glide(0, 900));
  on(scroller, "wheel", () => cancelPlay(), { passive: true });
  on(scroller, "touchstart", () => cancelPlay(), { passive: true });
  on(scroller, "keydown", (e) => {
    const m = scroller.scrollHeight - scroller.clientHeight, pg = m / N;
    let d = null;
    if (e.key === "ArrowRight") d = pg; else if (e.key === "ArrowLeft") d = -pg;
    else if (e.key === "Enter") { e.preventDefault(); glide(progress() > 0.98 ? 0 : 1, 2200); return; }
    if (d === null) return;
    e.preventDefault(); cancelPlay(); scroller.scrollTop = clamp(scroller.scrollTop + d, 0, m);
  });

  /* ---------- loop ---------- */
  const settled = () => pages.every((p) => p.w === 0 && (p.th === 0 || p.th === Math.PI)) && goalCount() === target;
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (RM) {
      for (let i = 0; i < N; i++) { pages[i].goal = i < target ? 1 : 0; pages[i].th = i < target ? Math.PI : 0; pages[i].w = 0; }
    } else {
      acc += dt;
      while (acc >= STEP) { step(STEP); acc -= STEP; }
    }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet < 6 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  /* ---------- layout + lifecycle ---------- */
  const layout = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    cw = r.width; ch = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.ceil(cw * dpr); canvas.height = Math.ceil(ch * dpr);
    pw = Math.floor(Math.min(cw * 0.44, (ch - 60) * 1.45, 300)); ph = Math.floor(pw * 0.66);
    spineX = Math.round(cw / 2); topY = Math.round((ch - ph) / 2 - 8);
    if (cw < 440) {
      // phone: hold it like a real flip-book, right-hand stack in full, the flipped pile mostly out of frame
      pw = Math.floor(Math.min(cw * 0.74, (ch - 70) * 1.45)); ph = Math.floor(pw * 0.66);
      spineX = Math.round(cw - pw - 16); topY = Math.round((ch - ph) / 2 - 6);
    }
    cache.clear(); makeCovers();
    render();
  };
  const ro = new ResizeObserver(() => { layout(); kick(); });
  ro.observe(canvas);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  let alive = true;
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('italic 500 30px "Fraunces"'), document.fonts.load('500 12px "Geist Mono"')]).then(() => { if (alive && cw) { cache.clear(); makeCovers(); render(); } }).catch(() => {});

  syncUI();
  layout();

  return () => {
    alive = false;
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0; cancelPlay();
    clearTimeout(liveT);
    if (drag) { try { canvas.releasePointerCapture(drag.id); } catch {} drag = null; }
    cache.clear();
  };
}
