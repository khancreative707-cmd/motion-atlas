import { clamp, reduced } from "../../js/core.js";

// Pachinko Sorter — tickets as steel balls through a pin field into category bins.
// Balls: circles under gravity; contacts with pins (static circles), walls and bin dividers (capsules) resolve along the
// normal with restitution; ball–ball contacts are equal-mass impulses plus a positional split, so bins pile up for real.
// Sorting: each bin is a magnet that pulls only balls carrying its tag, horizontally, ramping in with depth
// (a_x = PULL·g·s(y)·tanh(dx/28)) — the pins still scatter, the magnets win on the way down.

const W = 340, H = 460, R = 7.5, PR = 3, G = 980, SUB = 1 / 360, PULL = 18, E_PIN = 0.5, E_BALL = 0.3;
const BINS = [{ id: "bug", g: "B" }, { id: "feature", g: "F" }, { id: "question", g: "?" }, { id: "billing", g: "$" }];
const NB = BINS.length, BIN_TOP = 330, FLOOR = H - 10, BW = (W - 20) / NB;
const binX = (i) => 10 + BW * (i + 0.5);
const FEED = [
  ["Login loops on Safari", "bug"], ["Dark mode for the editor", "feature"], ["How do I export to PDF?", "question"], ["Charged twice in May", "billing"],
  ["Crash when pasting images", "bug"], ["Can I invite a guest?", "question"], ["Bulk edit tags", "feature"], ["Invoice needs VAT id", "billing"],
  ["Search misses accents", "bug"], ["Keyboard shortcut list?", "question"], ["Slack digest weekly", "feature"], ["Refund for unused seat", "billing"],
  ["Upload stalls at 99%", "bug"], ["API rate limits?", "question"], ["Calendar sync", "feature"], ["Card declined, retry?", "billing"],
];

export default function mount(root) {
  const host = root.querySelector(".ma-pachinko-sorter");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const cv = q("[data-ps-canvas]"), binsEl = q("[data-ps-bins]"), recentEl = q("[data-ps-recent]"), dropBtn = q("[data-ps-drop]"), emptyBtn = q("[data-ps-empty]"), metaEl = q("[data-ps-meta]"), live = q("[data-ps-live]");
  const g = cv.getContext("2d");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const binIndex = (tag) => Math.max(0, BINS.findIndex((b) => b.id === tag));

  /* ---------- board ---------- */
  const pins = [];
  for (let r = 0; r < 7; r++) { const y = 92 + r * 32, off = r % 2 ? 17 : 0; for (let x = 46 + off; x < W - 40; x += 34) pins.push({ x, y, flash: 0 }); }
  const segs = [];
  const seg = (ax, ay, bx, by, r = 2) => segs.push({ ax, ay, bx, by, r });
  seg(8, 20, 8, FLOOR); seg(W - 8, 20, W - 8, FLOOR); seg(8, FLOOR, W - 8, FLOOR);
  for (let i = 1; i < NB; i++) seg(10 + BW * i, BIN_TOP, 10 + BW * i, FLOOR, 1.6);
  seg(8, 60, 60, 78); seg(W - 8, 60, W - 60, 78);         // shoulders funnel the drop in

  /* ---------- side UI ---------- */
  const counts = new Array(NB).fill(0);
  const binRows = BINS.map((b) => { const li = document.createElement("li"); const s = document.createElement("small"); s.textContent = b.id; const n = document.createElement("b"); n.textContent = "0"; li.append(s, n); binsEl.append(li); return { li, n }; });
  const syncBins = (hit) => binRows.forEach((r, i) => { r.n.textContent = String(counts[i]); r.li.classList.toggle("is-hit", i === hit); });

  /* ---------- balls ---------- */
  const balls = [];
  let feedI = 0, sortedN = 0, batch = null, raf = 0, last = 0, acc = 0, visible = true, still = 0, drag = null;
  const recent = [];
  const renderRecent = (fresh) => {
    recentEl.replaceChildren(...recent.slice(0, 5).map((b, k) => {
      const li = document.createElement("li"); if (fresh && k === 0 && !RM) li.className = "is-new";
      const bt = document.createElement("button"); bt.type = "button";
      const gl = document.createElement("span"); gl.className = "ps-g"; gl.textContent = BINS[b.bin].g;
      const t = document.createElement("span"); t.textContent = b.title;
      const s = document.createElement("small"); s.textContent = BINS[b.bin].id;
      bt.append(gl, t, s); bt.setAttribute("aria-label", `${b.title}, in ${BINS[b.bin].id}. Press to move to ${BINS[(b.bin + 1) % NB].id}`);
      bt.addEventListener("click", () => retag(b, (b.bin + 1) % NB, true));
      li.append(bt); return li;
    }));
  };
  const landed = (b) => {
    if (b.landed) return; b.landed = true;
    counts[b.bin]++; sortedN++; syncBins(b.bin); metaEl.textContent = `${sortedN} sorted`;
    recent.unshift(b); if (recent.length > 8) recent.pop(); renderRecent(true);
    host.dispatchEvent(new CustomEvent("ps:sorted", { bubbles: true, detail: { title: b.title, tag: BINS[b.bin].id } }));
    if (batch && b.inBatch) { b.inBatch = false; batch.per[b.bin]++; batch.left--; if (batch.left <= 0) { const parts = BINS.map((bn, i) => `${batch.per[i]} ${bn.id}`).filter((s) => !s.startsWith("0")); say(`Sorted ${batch.n}: ${parts.join(", ")}.`); batch = null; } }
  };
  const placeRM = (b) => {
    const k = balls.filter((o) => o !== b && o.bin === b.bin && o.landed).length, perRow = Math.floor((BW - 6) / (R * 2.1));
    b.x = binX(b.bin) - ((perRow - 1) * R * 2.1) / 2 + (k % perRow) * R * 2.1; b.y = FLOOR - R - 2 - Math.floor(k / perRow) * R * 1.9; b.vx = b.vy = 0;
  };
  const spawn = (title, tag, delay, inBatch) => {
    const b = { inBatch, title, bin: binIndex(tag), x: W / 2 + (Math.random() - 0.5) * 60, y: -10 - delay * 40, vx: (Math.random() - 0.5) * 60, vy: 0, wait: delay, landed: false, spin: Math.random() * 6 };
    balls.push(b);
    if (balls.length > 40) { const old = balls.shift(); counts[old.bin] = Math.max(0, counts[old.bin] - 1); }
    if (RM) { b.wait = 0; placeRM(b); landed(b); }
    return b;
  };
  const drop = (items) => {
    const list = items || Array.from({ length: 12 }, () => { const [t, tag] = FEED[feedI++ % FEED.length]; return { title: t, tag }; });
    batch = { n: list.length, left: list.length, per: new Array(NB).fill(0) };
    list.forEach((it, k) => { const b = spawn(it.title, it.tag, k * 0.16, true); });
    metaEl.textContent = RM ? `${sortedN} sorted` : "dropping"; kick(); draw();
  };
  const empty = () => { balls.length = 0; counts.fill(0); sortedN = 0; recent.length = 0; renderRecent(false); syncBins(-1); metaEl.textContent = "0 sorted"; say("Bins emptied."); draw(); };
  const retag = (b, bin, fromList) => {
    if (bin === b.bin) return;
    const from = b.bin; if (b.landed) counts[from] = Math.max(0, counts[from] - 1);
    b.bin = bin; b.landed = false;
    if (RM || fromList) { b.x = binX(bin); b.y = BIN_TOP - 50; b.vx = 0; b.vy = 0; }
    if (RM) { placeRM(b); }
    recent.splice(recent.indexOf(b), 1);
    const msg = `Moved “${b.title}” from ${BINS[from].id} to ${BINS[bin].id}.`;
    host.dispatchEvent(new CustomEvent("ps:retag", { bubbles: true, detail: { title: b.title, from: BINS[from].id, to: BINS[bin].id } }));
    if (RM) landed(b); else kick();
    later(() => say(msg), 60);
  };

  /* ---------- canvas ---------- */
  let scale = 1, dpr = 1, fg = "#f2f1ea";
  const resize = () => {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.width * (H / W) * dpr); scale = cv.width / W;
    fg = getComputedStyle(host).color || fg; draw();
  };
  const ro = new ResizeObserver(resize); ro.observe(cv);
  const draw = () => {
    if (!cv.width) return;
    g.setTransform(scale, 0, 0, scale, 0, 0); g.clearRect(0, 0, W, H);
    // magnet plates under each bin, lit by how hard they're pulling
    for (let i = 0; i < NB; i++) {
      g.fillStyle = fg; g.globalAlpha = 0.05; g.fillRect(10 + BW * i + 3, BIN_TOP, BW - 6, FLOOR - BIN_TOP); g.globalAlpha = 1;
      g.fillStyle = "#d0ff41"; g.globalAlpha = 0.85; g.fillRect(10 + BW * i + 8, FLOOR + 3, BW - 16, 3); g.globalAlpha = 1;
      g.fillStyle = fg; g.globalAlpha = 0.6; g.font = "500 9px ui-monospace, Menlo, monospace"; g.textAlign = "center"; g.fillText(BINS[i].id.toUpperCase(), binX(i), BIN_TOP - 8); g.globalAlpha = 1;
    }
    g.strokeStyle = fg; g.lineCap = "round";
    for (const s of segs) { g.globalAlpha = 0.6; g.lineWidth = s.r * 2; g.beginPath(); g.moveTo(s.ax, s.ay); g.lineTo(s.bx, s.by); g.stroke(); }
    g.globalAlpha = 1;
    for (const p of pins) {
      g.fillStyle = p.flash > 0.05 ? "#d0ff41" : fg; g.globalAlpha = p.flash > 0.05 ? 1 : 0.55;
      g.beginPath(); g.arc(p.x, p.y, PR + p.flash * 1.2, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    for (const b of balls) {
      if (b.y < -R) continue;
      const gr = g.createRadialGradient(b.x - 2.4, b.y - 2.8, 0.5, b.x, b.y, R + 0.5);
      gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.35, "#cfcdc3"); gr.addColorStop(0.8, "#5b5a52"); gr.addColorStop(1, "#2a2a25");
      g.fillStyle = gr; g.beginPath(); g.arc(b.x, b.y, R, 0, 7); g.fill();
      if (b === drag?.b) { g.strokeStyle = "#d0ff41"; g.lineWidth = 2; g.beginPath(); g.arc(b.x, b.y, R + 2.5, 0, 7); g.stroke(); }
      g.fillStyle = "#171714"; g.font = "700 8px ui-monospace, Menlo, monospace"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(BINS[b.bin].g, b.x, b.y + 0.5);
    }
    g.textBaseline = "alphabetic";
  };

  /* ---------- physics ---------- */
  const resolve = (b, px, py, rad, e) => {
    const dx = b.x - px, dy = b.y - py, d2 = dx * dx + dy * dy, min = R + rad;
    if (d2 >= min * min || d2 < 1e-8) return 0;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
    b.x = px + nx * min; b.y = py + ny * min;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) { const ee = vn > -30 ? 0 : e; b.vx -= (1 + ee) * vn * nx; b.vy -= (1 + ee) * vn * ny; b.vx *= 0.995; }
    return -vn;
  };
  const step = (h) => {
    for (const p of pins) if (p.flash > 0) p.flash = Math.max(0, p.flash - h * 4);
    for (const b of balls) {
      if (b.wait > 0) { b.wait -= h; continue; }
      if (drag && drag.b === b) {
        const nx = b.x + (drag.x - b.x) * Math.min(1, h * 30), ny = b.y + (drag.y - b.y) * Math.min(1, h * 30);
        b.vx = (nx - b.x) / h; b.vy = (ny - b.y) / h; b.x = nx; b.y = ny; continue;
      }
      const s = clamp((b.y - 50) / 160, 0, 1), dx = binX(b.bin) - b.x;
      b.vx += PULL * G * 0.1 * s * Math.tanh(dx / 28) * h;
      b.vy += G * h; b.vx *= 1 - 0.4 * h;
      // a ball balanced on a pin or a divider top gets a tap from the side, like a pachinko player's palm on the glass
      if (!b.landed && Math.abs(b.vx) + Math.abs(b.vy) < 25) { b.stuck = (b.stuck || 0) + h; if (b.stuck > 0.6) { b.vx += (Math.sign(dx) || 1) * 90; b.vy -= 40; b.stuck = 0; } } else b.stuck = 0;
      b.x += b.vx * h; b.y += b.vy * h;
      if (b.y > 70 && b.y < 320) for (const p of pins) { if (Math.abs(p.y - b.y) > 12) continue; if (resolve(b, p.x, p.y, PR, E_PIN) > 120) p.flash = 1; }
      for (const sg of segs) {
        const ex = sg.bx - sg.ax, ey = sg.by - sg.ay, l2 = ex * ex + ey * ey, t = clamp(((b.x - sg.ax) * ex + (b.y - sg.ay) * ey) / l2, 0, 1);
        resolve(b, sg.ax + ex * t, sg.ay + ey * t, sg.r, 0.25);
      }
    }
    // ball–ball
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i]; if (a.wait > 0) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j]; if (b.wait > 0) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy; if (d2 >= 4 * R * R || d2 < 1e-8) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, o = 2 * R - d;
        const ka = drag && drag.b === a ? 0 : 1, kb = drag && drag.b === b ? 0 : 1, kt = ka + kb || 1;
        a.x -= nx * o * (ka / kt); a.y -= ny * o * (ka / kt); b.x += nx * o * (kb / kt); b.y += ny * o * (kb / kt);
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rv < 0) { const j2 = (-(1 + E_BALL) * rv) / 2; a.vx -= j2 * nx * ka; a.vy -= j2 * ny * ka; b.vx += j2 * nx * kb; b.vy += j2 * ny * kb; }
      }
    }
    for (const b of balls) if (!b.landed && b.y > BIN_TOP + 20 && Math.abs(b.vy) < 40 && !(drag && drag.b === b)) { b.bin = clamp(Math.floor((b.x - 10) / BW), 0, NB - 1); landed(b); }
  };
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.034, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt; while (acc >= SUB) { step(SUB); acc -= SUB; }
    draw();
    const moving = drag || balls.some((b) => b.wait > 0 || Math.abs(b.vx) + Math.abs(b.vy) > 12) || pins.some((p) => p.flash > 0);
    still = moving ? 0 : still + 1;
    if (still > 20) { for (const b of balls) { b.vx = b.vy = 0; } if (metaEl.textContent === "dropping") metaEl.textContent = `${sortedN} sorted`; return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => { still = 0; if (raf || !visible || document.hidden || RM) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(tick); };

  /* ---------- drag to retag ---------- */
  const toBoard = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  on(cv, "pointerdown", (e) => {
    if (e.button > 0 || RM) return;
    const p = toBoard(e); let best = null, bd = 16;
    for (const b of balls) { const d = Math.hypot(b.x - p.x, b.y - p.y); if (d < bd) { bd = d; best = b; } }
    if (!best) return;
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch {}
    drag = { b: best, id: e.pointerId, x: p.x, y: p.y, from: best.bin }; kick();
  });
  on(cv, "pointermove", (e) => { if (!drag || e.pointerId !== drag.id) return; const p = toBoard(e); drag.x = clamp(p.x, 16, W - 16); drag.y = clamp(p.y, 20, FLOOR - 12); kick(); });
  const up = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const b = drag.b, bin = clamp(Math.floor((drag.x - 10) / BW), 0, NB - 1); drag = null;
    if (bin !== b.bin) retag(b, bin, false); else kick();
  };
  on(cv, "pointerup", up); on(cv, "pointercancel", up);
  on(dropBtn, "click", () => drop());
  on(emptyBtn, "click", empty);
  host.__ps = { drop: (items) => drop(items && items.length ? items : undefined), empty, state: () => ({ counts: counts.slice(), n: balls.length, sorted: sortedN }) };

  /* ---------- lifecycle ---------- */
  let booted = false;
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !booted) { booted = true; resize(); later(() => drop(), 500); } if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  syncBins(-1); resize();

  return () => {
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    binsEl.replaceChildren(); recentEl.replaceChildren(); balls.length = 0;
    delete host.__ps;
  };
}
