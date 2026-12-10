import { clamp, reduced } from "../../js/core.js";

// Washi Tape — "save to board" as taping a photo down. Pull tape off a roll lying on the desk: the strip leaves
// the roll on the tangent toward your finger, the roll spins by the length unwound (and coasts on its axle after
// you stop), and the free end is held up off the board, so its shadow falls away from it and the paper scales
// toward you. Let go and it tears at the roll with a serrated edge, then lays itself down from the far end
// back toward the tear (each station settles on a damped spring, so it ripples flat), going a shade clearer
// once it is pressed. Tape is translucent: crossings with the photo and earlier tape show through. A strip that
// crosses the photo's edge pins it; two pins far enough apart and the photo is saved to the board.

const STEP = 1 / 240;
const ZMAX = 22;          // how high the held end floats (px)
const NS = 14;            // stations along a strip for the lay-down
const TONES = ["#d0ff41", "#f1e3a8", "#c9d6e6"];

export default function mount(root) {
  const host = root.querySelector(".ma-washi-tape");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const board = q("[data-wt-board]"), photo = q("[data-wt-photo]"), img = q("[data-wt-img]"), rollBtn = q("[data-wt-roll]");
  const stuck = q(".wt-stuck"), liveC = q(".wt-live"), sctx = stuck.getContext("2d"), lctx = liveC.getContext("2d");
  const hint = q("[data-wt-hint]"), statusEl = q("[data-wt-status]"), readout = q("[data-wt-readout]"), live = q("[data-wt-live]"), clearBtn = q("[data-wt-clear]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  img.src = new URL("../../assets/img/forest-sm.webp", import.meta.url).href;

  let BW = 0, BH = 0, dpr = 1, TW = 24, R = 34, home = { x: 0, y: 0 };
  let ph = { cx: 0, cy: 0, w: 0, h: 0, rot: -0.07 };     // photo pose (board px, rad)
  let spin = 0, spinV = 0, used = 0;                      // roll angle, its speed, tape used (shrinks the roll)
  let drag = null, settling = [], pieces = [], pins = [], tone = 0, auto = null;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 60); };

  /* ---------- washi pattern (one tile per tone) ---------- */
  const patterns = TONES.map((c, i) => {
    const t = document.createElement("canvas"); t.width = t.height = 24;
    const x = t.getContext("2d");
    x.fillStyle = c; x.fillRect(0, 0, 24, 24);
    x.strokeStyle = "rgba(23,23,20,.16)"; x.lineWidth = 1;
    if (i === 0) { for (let k = -24; k < 48; k += 6) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 24, 24); x.stroke(); } }
    else if (i === 1) { x.fillStyle = "rgba(23,23,20,.18)"; for (let a = 0; a < 24; a += 8) for (let b = 0; b < 24; b += 8) { x.beginPath(); x.arc(a + 4 + ((b / 8) % 2) * 4, b + 4, 1.3, 0, Math.PI * 2); x.fill(); } }
    else { x.fillStyle = "rgba(23,23,20,.12)"; x.fillRect(0, 10, 24, 4); }
    return t;
  });
  const pat = (c, i) => c.createPattern(patterns[i % patterns.length], "repeat");

  /* ---------- geometry ---------- */
  const rollR = () => Math.max(R * 0.66, R - used * 0.004);
  const tangent = (p) => {
    // tape leaves the roll tangentially on the side that unwinds clockwise
    const r = rollR(), dx = p.x - home.x, dy = p.y - home.y, d = Math.max(r + 1, Math.hypot(dx, dy));
    const phi = Math.atan2(dy, dx), b = Math.acos(r / d);
    return { x: home.x + r * Math.cos(phi + b), y: home.y + r * Math.sin(phi + b) };
  };
  const corners = () => {
    const c = Math.cos(ph.rot), s = Math.sin(ph.rot), hw = ph.w / 2, hh = ph.h / 2;
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => ({ x: ph.cx + x * c - y * s, y: ph.cy + x * s + y * c }));
  };
  const segX = (a, b, c, d) => {
    const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y }, den = r.x * s.y - r.y * s.x;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den, u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + r.x * t, y: a.y + r.y * t } : null;
  };

  /* ---------- drawing a strip ---------- */
  // a: tear end, b: far end; z(s) height along it (0 at a … ); serrated ends from per-piece seeds
  const stripPath = (c, a, b, w, seed, za = 0, zb = 0) => {
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    const sa = 1 + za / 400, sb = 1 + zb / 400;   // nearer = a touch bigger
    const teeth = Math.max(4, Math.round(w / 4));
    c.beginPath();
    for (let k = 0; k <= teeth; k++) {                       // serrated tear at a
      const t = k / teeth - 0.5, j = (k % 2 ? 2.2 : 0) + ((Math.sin(seed * 9.1 + k * 3.7) + 1) * 0.6);
      const px = a.x + nx * t * w * sa + ux * j, py = a.y + ny * t * w * sa + uy * j;
      k ? c.lineTo(px, py) : c.moveTo(px, py);
    }
    for (let k = teeth; k >= 0; k--) {                       // serrated end at b
      const t = k / teeth - 0.5, j = (k % 2 ? 2.2 : 0) + ((Math.sin(seed * 5.3 + k * 2.9) + 1) * 0.6);
      c.lineTo(b.x + nx * t * w * sb - ux * j, b.y + ny * t * w * sb - uy * j);
    }
    c.closePath();
    return { ux, uy, L };
  };
  const drawStrip = (c, p, zs, alpha) => {
    // zs: [za, zb]; shadow first, offset by height
    const [za, zb] = zs, a = p.a, b = p.b;
    const sh = (z) => ({ x: z * 0.32, y: z * 0.55 });
    const oa = sh(za), ob = sh(zb);
    c.save();
    stripPath(c, { x: a.x + oa.x, y: a.y + oa.y }, { x: b.x + ob.x, y: b.y + ob.y }, TW, p.seed, za, zb);
    c.fillStyle = `rgba(40,32,10,${(0.1 + 0.14 * Math.min(1, Math.max(za, zb) / ZMAX)).toFixed(3)})`; c.fill();
    const { ux, uy } = stripPath(c, a, b, TW, p.seed, za, zb);
    c.globalAlpha = alpha;
    const pt = pat(c, p.tone);
    if (pt && pt.setTransform) pt.setTransform(new DOMMatrix().translateSelf(a.x, a.y).rotateSelf(Math.atan2(uy, ux) * 180 / Math.PI));
    c.fillStyle = pt || TONES[p.tone]; c.fill();
    // fibre edges catch light
    c.globalAlpha = 1; c.strokeStyle = "rgba(255,255,255,.28)"; c.lineWidth = 0.8; c.stroke();
    c.restore();
  };
  const redrawStuck = () => {
    sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, stuck.width, stuck.height);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const p of pieces) drawStrip(sctx, p, [0, 0], 0.62);
  };

  const drawRoll = (c) => {
    const r = rollR(), x = home.x, y = home.y;
    c.save();
    c.fillStyle = "rgba(40,32,10,.28)"; c.beginPath(); c.arc(x + 3, y + 6, r + 1, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.arc(x, y, R * 0.56, 0, Math.PI * 2, true);
    c.globalAlpha = 0.9; c.fillStyle = TONES[tone % TONES.length]; c.fill("evenodd"); c.globalAlpha = 1;
    // wound layers + a spinning printed tick so the rotation reads
    c.strokeStyle = "rgba(23,23,20,.14)"; c.lineWidth = 0.7;
    for (let k = R * 0.6; k < r; k += 3) { c.beginPath(); c.arc(x, y, k, 0, Math.PI * 2); c.stroke(); }
    c.strokeStyle = "rgba(23,23,20,.45)"; c.lineWidth = 2;
    for (let k = 0; k < 3; k++) { const a = spin + k * (Math.PI * 2 / 3); c.beginPath(); c.moveTo(x + Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.6); c.lineTo(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2)); c.stroke(); }
    // cardboard core
    c.beginPath(); c.arc(x, y, R * 0.56, 0, Math.PI * 2); c.arc(x, y, R * 0.42, 0, Math.PI * 2, true); c.fillStyle = "#b9a27a"; c.fill("evenodd");
    c.beginPath(); c.arc(x, y, R * 0.42, 0, Math.PI * 2); c.fillStyle = "rgba(23,23,20,.08)"; c.fill();
    c.restore();
  };

  const drawLive = () => {
    lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, liveC.width, liveC.height);
    lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const s of settling) {
      // a settling strip: stations lay down from the far end back to the tear
      for (let k = 0; k < NS; k++) {
        const t0 = k / NS, t1 = (k + 1) / NS;
        const a = { x: s.a.x + (s.b.x - s.a.x) * t0, y: s.a.y + (s.b.y - s.a.y) * t0 }, b = { x: s.a.x + (s.b.x - s.a.x) * t1, y: s.a.y + (s.b.y - s.a.y) * t1 };
        lctx.save(); lctx.beginPath();
        const ux = s.b.x - s.a.x, uy = s.b.y - s.a.y, L = Math.hypot(ux, uy) || 1, nx = -uy / L * TW, ny = ux / L * TW;
        lctx.moveTo(a.x + nx - ux / L, a.y + ny - uy / L); lctx.lineTo(b.x + nx + ux / L, b.y + ny + uy / L); lctx.lineTo(b.x - nx + ux / L, b.y - ny + uy / L); lctx.lineTo(a.x - nx - ux / L, a.y - ny - uy / L); lctx.clip();
        drawStrip(lctx, s, [s.z[k], s.z[k + 1]], 0.66 + 0.06 * Math.min(1, (s.z[k] + s.z[k + 1]) / 10));
        lctx.restore();
      }
    }
    drawRoll(lctx);
    if (drag && drag.carry) {
      drawStrip(lctx, { a: { x: drag.carry.ax, y: drag.carry.ay }, b: drag.p, seed: drag.seed, tone }, [drag.z * 0.55, drag.z], 0.72);
    }
    if (drag && !drag.carry) {
      const t = tangent(drag.p);
      drawStrip(lctx, { a: t, b: drag.p, seed: drag.seed, tone }, [0, drag.z], 0.72);
    } else {
      // the free end of the tape hangs off the roll as a little tab
      const r = rollR(), a = spin + 0.6, t = { x: home.x + Math.cos(a) * r, y: home.y + Math.sin(a) * r };
      const e = { x: t.x - Math.sin(a) * 14, y: t.y + Math.cos(a) * 14 };
      drawStrip(lctx, { a: t, b: e, seed: 3, tone }, [0, 2], 0.85);
    }
  };

  /* ---------- pins ---------- */
  const evaluate = (p) => {
    const cs = corners(); const hits = [];
    // test the centre line and both long edges of the strip: any of them crossing the photo's edge counts
    const L = Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) || 1, nx = -(p.b.y - p.a.y) / L * TW * 0.42, ny = (p.b.x - p.a.x) / L * TW * 0.42;
    for (const k of [0, 1, -1]) {
      const a = { x: p.a.x + nx * k, y: p.a.y + ny * k }, b = { x: p.b.x + nx * k, y: p.b.y + ny * k };
      for (let i = 0; i < 4; i++) { const h = segX(a, b, cs[i], cs[(i + 1) % 4]); if (h) hits.push(h); }
    }
    if (!hits.length) return false;
    const hp = hits[0];
    if (pins.some((q2) => Math.hypot(q2.x - hp.x, q2.y - hp.y) < Math.min(ph.w, ph.h) * 0.55)) return "near";
    pins.push(hp); return true;
  };
  const syncStatus = () => {
    const n = Math.min(2, pins.length), done = n >= 2;
    host.classList.toggle("is-pinned", done);
    statusEl.textContent = done ? "pinned ✓" : n ? "1 of 2" : "loose";
    readout.textContent = done ? `pinned · ${pieces.length} strip${pieces.length > 1 ? "s" : ""}` : `loose · ${n} of 2`;
    photo.style.setProperty("--wt-lift", done ? "4px" : n ? "8px" : "14px");
    clearBtn.disabled = pieces.length === 0 && settling.length === 0;
  };

  const commit = (s) => {
    pieces.push({ a: s.a, b: s.b, seed: s.seed, tone: s.tone });
    redrawStuck();
    const r = evaluate(s);
    const before = Math.min(2, pins.length - (r === true ? 1 : 0));
    syncStatus();
    if (r === true && pins.length === 2 && before === 1) { say("Pinned to the board. Photo saved."); host.dispatchEvent(new CustomEvent("wt:pinned", { bubbles: true })); }
    else if (r === true) say("One corner taped. Tape another one to pin it.");
    else if (r === "near") say("Taped, but right next to the last strip. Try the other side.");
    else say("Tape stuck to the board, missing the photo.");
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    // roll axle: follows the unwinding while you pull, coasts on friction after
    if (drag && drag.carry) {
      // torn strip towed by its end: the tail follows the leader (a tractrix), with a little angular inertia
      const c = drag.carry, want = Math.atan2(drag.p.y - c.ay, drag.p.x - c.ax);
      let d = want - c.th; d = Math.atan2(Math.sin(d), Math.cos(d));
      c.w += (d * 140 - 9 * c.w) * h; c.th += c.w * h;
      c.ax = drag.p.x - Math.cos(c.th) * c.L; c.ay = drag.p.y - Math.sin(c.th) * c.L;
      spinV *= Math.exp(-h * 2.6);
      drag.z += (ZMAX - drag.z) * Math.min(1, h * 10);
    } else if (drag) {
      const L = Math.hypot(drag.p.x - tangent(drag.p).x, drag.p.y - tangent(drag.p).y);
      if (L >= drag.tearAt) {
        // long enough: it tears off the roll and stays in your fingers
        const a = tangent(drag.p);
        drag.carry = { ax: a.x, ay: a.y, L, th: Math.atan2(drag.p.y - a.y, drag.p.x - a.x), w: 0 };
        spinV += 5; say("Torn off. Lay it across a corner of the photo.");
      }
      const dL = L - drag.L; drag.L = L;
      const target = dL / h / rollR();
      spinV += (target - spinV) * Math.min(1, h * 40);
      if (dL > 0) used += dL;
      drag.z += (ZMAX - drag.z) * Math.min(1, h * 10);
    } else spinV *= Math.exp(-h * 2.6);
    spin += spinV * h;
    for (const s of settling) {
      s.t += h;
      for (let k = 0; k <= NS; k++) {
        // lay-down wave from the far end (k = NS) back to the tear (k = 0)
        const delay = ((NS - k) / NS) * 0.22;
        const goal = s.t < delay ? s.z0[k] : 0;
        s.v[k] += (420 * (goal - s.z[k]) - 2 * 0.35 * Math.sqrt(420) * s.v[k]) * h;
        s.z[k] += s.v[k] * h;
        if (s.z[k] < 0) { s.z[k] = 0; s.v[k] = -s.v[k] * 0.3; }
      }
    }
    const done = settling.filter((s) => s.t > 0.3 && s.z.every((z) => z < 0.15) && s.v.every((v) => Math.abs(v) < 2));
    for (const s of done) { settling.splice(settling.indexOf(s), 1); commit(s); }
  };

  /* ---------- loop ---------- */
  const settled = () => !drag && !auto && settling.length === 0 && Math.abs(spinV) < 0.01;
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (auto) runAuto(dt);
    if (RM) {
      if (drag) { drag.z = ZMAX; step(STEP); }
      spinV = 0;
      for (const s of settling.splice(0)) commit(s);
    } else { acc += dt; while (acc >= STEP) { step(STEP); acc -= STEP; } }
    drawLive();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet < 4 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  /* ---------- input ---------- */
  const local = (e) => { const r = board.getBoundingClientRect(); return { x: clamp(e.clientX - r.left, 4, BW - 4), y: clamp(e.clientY - r.top, 4, BH - 4) }; };
  const beginDrag = (p, id) => {
    drag = { id, p, z: 0, L: Math.hypot(p.x - tangent(p).x, p.y - tangent(p).y), seed: Math.random() * 100, tearAt: clamp(Math.min(BW, BH) * 0.34, 90, 140), carry: null };
    hint.classList.add("is-gone");
  };
  const release = () => {
    if (!drag) return;
    const d = drag; drag = null;
    const a = d.carry ? { x: d.carry.ax, y: d.carry.ay } : tangent(d.p), L = Math.hypot(d.p.x - a.x, d.p.y - a.y);
    if (L < 24 || (!d.carry && Math.hypot(d.p.x - home.x, d.p.y - home.y) < rollR() + 22)) { kick(); return; }                       // too short to tear off: it winds back
    const s = { a, b: d.p, seed: d.seed, tone, t: 0, z: [], z0: [], v: [] };
    for (let k = 0; k <= NS; k++) { const z = d.z * (d.carry ? 0.55 + 0.45 * (k / NS) : (k / NS) ** 1.2); s.z.push(z); s.z0.push(z); s.v.push(0); }
    settling.push(s);
    tone = (tone + 1) % TONES.length;
    if (!d.carry) spinV += 4;                               // the tear jerks the roll
    syncStatus(); kick();
  };
  on(rollBtn, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); rollBtn.focus({ preventScroll: true, focusVisible: false });
    auto = null;
    beginDrag(local(e), e.pointerId);
    try { rollBtn.setPointerCapture(e.pointerId); } catch {}
    rollBtn.classList.add("is-drag"); kick();
  });
  on(rollBtn, "pointermove", (e) => { if (!drag || e.pointerId !== drag.id) return; drag.p = local(e); kick(); });
  const up = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    try { rollBtn.releasePointerCapture(drag.id); } catch {}
    rollBtn.classList.remove("is-drag");
    const short = Math.hypot(drag.p.x - home.x, drag.p.y - home.y) < R + 20;
    release();
    if (short && e && e.type === "pointerup") tapeNext();  // a tap on the roll tapes the next corner for you
  };
  on(rollBtn, "pointerup", up); on(rollBtn, "pointercancel", up); on(rollBtn, "lostpointercapture", up);

  // Enter / tap: a hand pulls a strip diagonally across the next untaped corner
  const tapeNext = () => {
    if (drag || auto) return;
    const cs = corners();
    const order = [1, 3, 0, 2];
    const idx = order.find((i) => !pins.some((p) => Math.hypot(p.x - cs[i].x, p.y - cs[i].y) < Math.min(ph.w, ph.h) * 0.55)) ?? 1;
    const c = cs[idx], dx = c.x - ph.cx, dy = c.y - ph.cy, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    const nx = -uy, ny = ux, len = clamp(Math.min(ph.w, ph.h) * 0.55, 60, 110);
    const from = { x: clamp(c.x - nx * len / 2 - ux * 6, 8, BW - 8), y: clamp(c.y - ny * len / 2 - uy * 6, 8, BH - 8) };
    const to = { x: clamp(c.x + nx * len / 2 - ux * 6, 8, BW - 8), y: clamp(c.y + ny * len / 2 - uy * 6, 8, BH - 8) };
    auto = { t: 0, from, to, phase: 0 };
    hint.classList.add("is-gone");
    kick();
  };
  // auto strip: drawn straight between two points (a hand laying it down), not through the roll
  const runAuto = (dt) => {
    auto.t += dt;
    if (auto.phase === 0 && auto.t > (RM ? 0 : 0.45)) {
      const s = { a: auto.from, b: auto.to, seed: Math.random() * 100, tone, t: 0, z: [], z0: [], v: [] };
      for (let k = 0; k <= NS; k++) { const z = ZMAX * (k / NS); s.z.push(z); s.z0.push(z); s.v.push(0); }
      settling.push(s); tone = (tone + 1) % TONES.length; auto = null; spinV += 3; syncStatus();
    } else if (auto && !RM) spinV = 10;
  };
  on(rollBtn, "keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tapeNext(); } });
  on(clearBtn, "click", () => {
    pieces = []; pins = []; settling = []; redrawStuck(); syncStatus(); drawLive();
    say("Tape peeled off. The photo is loose again.");
  });

  /* ---------- layout ---------- */
  const layout = () => {
    const r = board.getBoundingClientRect();
    if (!r.width) return;
    const sx = BW ? r.width / BW : 1, sy = BH ? r.height / BH : 1;
    BW = r.width; BH = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const small = BW < 480;
    TW = small ? 20 : 26; R = small ? 28 : 36;
    for (const c of [stuck, liveC]) { c.width = Math.ceil(BW * dpr); c.height = Math.ceil(BH * dpr); }
    home = { x: BW - R - (small ? 16 : 26), y: BH - R - (small ? 16 : 24) };
    const pw = Math.round(clamp(BW * (small ? 0.62 : 0.42), 170, 340));
    photo.style.width = pw + "px";
    const pr = photo.getBoundingClientRect();
    ph.w = photo.offsetWidth; ph.h = photo.offsetHeight || pr.height;
    ph.cx = small ? BW * 0.44 : BW * 0.42; ph.cy = BH * 0.45;
    photo.style.transform = `translate(${(ph.cx - ph.w / 2).toFixed(1)}px, ${(ph.cy - ph.h / 2).toFixed(1)}px) rotate(${ph.rot}rad)`;
    if (pieces.length && (sx !== 1 || sy !== 1)) {
      const map = (p) => ({ x: p.x * sx, y: p.y * sy });
      pieces = pieces.map((p) => ({ ...p, a: map(p.a), b: map(p.b) })); pins = pins.map(map);
    }
    rollBtn.style.left = home.x + "px"; rollBtn.style.top = home.y + "px";
    rollBtn.style.width = rollBtn.style.height = (R * 2 + 24) + "px"; rollBtn.style.margin = `${-(R + 12)}px 0 0 ${-(R + 12)}px`;
    redrawStuck(); drawLive();
  };
  const ro = new ResizeObserver(layout); ro.observe(board);
  on(img, "load", layout);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  layout(); syncStatus();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    if (drag) { try { rollBtn.releasePointerCapture(drag.id); } catch {} drag = null; }
  };
}
