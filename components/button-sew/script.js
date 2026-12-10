import { clamp, reduced } from "../../js/core.js";

// Button Sew — hold-to-confirm by sewing a four-hole button on with two crossed stitches (3 passes per diagonal).
// Holding drives the needle: each pass it rises out of one hole, arcs over the button and dives into the diagonal
// hole. The thread is a verlet rope (inextensible only when taut, so it goes slack and loops) from the hole it came
// up through to the needle's eye; when the needle goes down, that length of thread is hauled through and laid as a
// stitch, which snaps from sag to taut on an under-damped spring. The button floats loose on the cloth (height h,
// tilt about two axes) and each taut stitch pulls its target height down, so it seats a little more per stitch, and
// every piercing knocks it with an impulse. Let go early and the work pulls out: stitches pop from the last one back,
// the needle slides back the way it came and the button falls loose again. Six stitches + a knot = confirmed.

const STEP = 1 / 120, ROPE = 14, PASSES = 6, PASS_T = 0.62;
// pass order: [up hole, down hole]; holes 0 TL, 1 TR, 2 BR, 3 BL
const ORDER = [[3, 1], [3, 1], [3, 1], [0, 2], [0, 2], [0, 2]];

export default function mount(root) {
  const host = root.querySelector(".ma-button-sew");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const cloth = q("[data-bs-cloth]"), canvas = q("[data-bs-canvas]"), hold = q("[data-bs-hold]"), label = q("[data-bs-label]");
  const readout = q("[data-bs-readout]"), live = q("[data-bs-live]"), reset = q("[data-bs-reset]");
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const uid = "bs-" + Math.random().toString(36).slice(2, 8);
  const help = q(".bs-help"); help.id = uid + "-help"; hold.setAttribute("aria-describedby", help.id);
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0;
  let W = 0, H = 0, dpr = 1, cx = 0, cy = 0, R = 40, a = 12, weave = null;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 80); };

  // state
  let holding = false, done = false, phase = 0;          // phase in passes, 0..PASSES (+ knot 1)
  let stitches = [];                                      // {u, d, s (sag), sv, pop:-1|t}
  const btn = { h: 1, hv: 0, tx: 0.12, txv: 0, ty: -0.08, tyv: 0 };
  const rope = { x: new Float32Array(ROPE + 1), y: new Float32Array(ROPE + 1), ox: new Float32Array(ROPE + 1), oy: new Float32Array(ROPE + 1), L: 80 };
  let tail = null;                                        // after the snip: a free falling end
  const holes = () => [[-a, -a], [a, -a], [a, a], [-a, a]].map(([x, y]) => ({ x: cx + x + btn.tx * 6 * btn.h, y: cy + y + btn.ty * 6 * btn.h }));

  /* ---------- the needle path for a pass at f in [0,1] ---------- */
  // returns tip/eye positions, z (height above cloth: <0 = under the cloth) and the visible flag
  const needleAt = (p, f) => {
    const H4 = holes(), [ui, di] = ORDER[Math.min(PASSES - 1, p)], U = H4[ui], D = H4[di];
    const len = R * 1.5;
    if (f < 0.22) {                         // rising through U: tip up and toward D
      const t = f / 0.22, ang = Math.atan2(D.y - U.y, D.x - U.x);
      const out = len * t;
      return { tip: { x: U.x + Math.cos(ang) * out * 0.35, y: U.y + Math.sin(ang) * out * 0.35 - out * 0.55 }, eye: U, z: out, show: t, U, D };
    }
    if (f < 0.78) {                          // arcing over: needle lies along U→D, lifted
      const t = (f - 0.22) / 0.56, e = t * t * (3 - 2 * t);
      const ex = U.x + (D.x - U.x) * e, ey = U.y + (D.y - U.y) * e - Math.sin(Math.PI * e) * R * 0.9 - len * 0.2 * (1 - e);
      const ang = Math.atan2(D.y - ey, D.x - ex) - 0.2 * (1 - e);
      return { tip: { x: ex + Math.cos(ang) * len * (0.55 + 0.45 * e), y: ey + Math.sin(ang) * len * (0.55 + 0.45 * e) }, eye: { x: ex - Math.cos(ang) * len * 0.45 * (1 - e), y: ey - Math.sin(ang) * len * 0.45 * (1 - e) }, z: len * 0.6, show: 1, U, D };
    }
    const t = (f - 0.78) / 0.22;             // diving into D: eye follows the tip down
    const ang = Math.atan2(D.y - U.y, D.x - U.x);
    const up = len * (1 - t);
    return { tip: D, eye: { x: D.x - Math.cos(ang) * up * 0.6, y: D.y - Math.sin(ang) * up * 0.6 - up * 0.3 }, z: up, show: 1 - t * 0.2, U, D };
  };

  /* ---------- physics ---------- */
  const settledStitches = () => stitches.filter((s) => s.pop < 0).length;
  const step = (h) => {
    const prev = phase;
    if (!done) {
      if (holding) phase = Math.min(PASSES + 1, phase + h / PASS_T);
      else if (phase > 0) phase = Math.max(0, phase - h / 0.11);
    }
    // crossing pass boundaries
    const pk = Math.floor(prev), nk = Math.floor(phase);
    if (nk > pk) {
      for (let k = pk; k < nk && k < PASSES; k++) { const [u, d] = ORDER[k]; stitches.push({ u, d, s: 1, sv: 0, pop: -1 }); btn.hv -= 3; btn.txv += (Math.random() - 0.5) * 6; btn.tyv += (Math.random() - 0.5) * 6; }
      if (nk >= PASSES + 1 && !done) finish();
      else if (nk <= PASSES) say(`Stitch ${Math.min(nk, PASSES)} of ${PASSES}.`);
    } else if (nk < pk) {
      for (let k = pk; k > nk; k--) { const s = stitches.filter((x) => x.pop < 0).pop(); if (s) { s.pop = 0; btn.hv += 4; btn.txv += (Math.random() - 0.5) * 8; } }
    }
    // piercing knocks (entering the cloth at f≈0.78 and leaving at f≈0)
    const f = phase - nk, pf = prev - pk;
    if (holding && nk === pk && nk < PASSES && pf < 0.78 && f >= 0.78) { btn.hv -= 2.5; btn.txv += (Math.random() - 0.5) * 4; }
    // stitches: sag→taut spring, pops fly off
    for (const s of stitches) {
      if (s.pop >= 0) { s.pop += h; continue; }
      s.sv += (-170 * s.s - 2 * 0.28 * Math.sqrt(170) * s.sv) * h; s.s += s.sv * h;
    }
    stitches = stitches.filter((s) => s.pop < 0.45);
    // button: height + tilt springs; seated by taut stitches
    const n = settledStitches(), ht = done ? 0 : 1 - (n / PASSES) * 0.88;
    btn.hv += (90 * (ht - btn.h) - 2 * 0.3 * Math.sqrt(90) * btn.hv) * h; btn.h = clamp(btn.h + btn.hv * h, -0.05, 1.3);
    const loose = clamp(btn.h, 0, 1), kt = 60 + 260 * (1 - loose);
    btn.txv += (kt * ((0.12 * loose) - btn.tx) - 2 * 0.25 * Math.sqrt(kt) * btn.txv) * h; btn.tx += btn.txv * h;
    btn.tyv += (kt * ((-0.08 * loose) - btn.ty) - 2 * 0.25 * Math.sqrt(kt) * btn.tyv) * h; btn.ty += btn.tyv * h;
    // thread rope: from the hole it came up through to the eye
    const k = Math.min(Math.floor(phase), PASSES - 1), ff = phase >= PASSES ? 1 : phase - Math.floor(phase);
    const nd = needleAt(k, ff);
    const ax = nd.U.x, ay = nd.U.y, bx = nd.eye.x, by = nd.eye.y;
    const chord = Math.hypot(bx - ax, by - ay);
    rope.L += ((Math.max(chord * 1.02, chord + R * 1.3 * (1 - ff)) ) - rope.L) * Math.min(1, h * 12);
    const seg = rope.L / ROPE;
    for (let i = 1; i < ROPE; i++) { const vx = (rope.x[i] - rope.ox[i]) * 0.96, vy = (rope.y[i] - rope.oy[i]) * 0.96; rope.ox[i] = rope.x[i]; rope.oy[i] = rope.y[i]; rope.x[i] += vx; rope.y[i] += vy + 500 * h * h; }
    for (let it = 0; it < 8; it++) {
      rope.x[0] = ax; rope.y[0] = ay; rope.x[ROPE] = bx; rope.y[ROPE] = by;
      for (let i = 1; i <= ROPE; i++) {
        const dx = rope.x[i] - rope.x[i - 1], dy = rope.y[i] - rope.y[i - 1], d = Math.hypot(dx, dy) || 1e-4; if (d <= seg) continue;
        const kk = (d - seg) / d, wa = i === 1 ? 0 : i === ROPE ? 1 : 0.5;
        rope.x[i - 1] += dx * kk * wa; rope.y[i - 1] += dy * kk * wa; if (i < ROPE) { rope.x[i] -= dx * kk * (1 - wa); rope.y[i] -= dy * kk * (1 - wa); }
      }
    }
    if (tail) {
      tail.vy += 900 * h; tail.vx *= Math.exp(-2 * h); tail.x += tail.vx * h; tail.y += tail.vy * h; tail.r += tail.vr * h; tail.t += h;
      if (tail.y > H + 60) tail = null;
    }
  };
  const finish = () => {
    done = true; holding = false; hold.classList.remove("is-holding");
    phase = PASSES + 1; btn.hv -= 5;
    tail = { x: cx + a, y: cy + a, vx: 90, vy: -160, r: 0, vr: 5, t: 0 };
    host.classList.add("is-done"); reset.hidden = false; label.textContent = "Sewn on";
    hold.setAttribute("aria-disabled", "true");
    say("Sewn on. Order 0412 confirmed, €86.");
    host.dispatchEvent(new CustomEvent("bs:confirm", { bubbles: true }));
  };

  /* ---------- render ---------- */
  const mkWeave = () => {
    const c = document.createElement("canvas"); c.width = c.height = 48; const x = c.getContext("2d");
    x.fillStyle = "#d6cfbd"; x.fillRect(0, 0, 48, 48);
    // a herringbone-ish twill
    for (let i = -48; i < 96; i += 4) { x.strokeStyle = (i / 4) % 2 ? "rgba(70,60,40,.10)" : "rgba(255,255,255,.12)"; x.lineWidth = 1.6; x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 24, 24); x.lineTo(i, 48); x.stroke(); }
    for (let k = 0; k < 140; k++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? "60,50,30" : "255,255,255"},${0.05 + Math.random() * 0.08})`; x.fillRect(Math.random() * 48, Math.random() * 48, 1 + Math.random() * 2, 1); }
    return ctx.createPattern(c, "repeat");
  };
  const threadPath = (pts) => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); };
  const thread = (draw, w = 2.4) => { draw(); ctx.strokeStyle = "rgba(40,52,0,.55)"; ctx.lineWidth = w + 1.4; ctx.stroke(); draw(); ctx.strokeStyle = "#d0ff41"; ctx.lineWidth = w; ctx.stroke(); draw(); ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 0.7; ctx.stroke(); };
  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = weave; ctx.fillRect(0, 0, W, H);
    const vg = ctx.createRadialGradient(cx, cy, R, cx, cy, Math.max(W, H) * 0.8); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(40,30,15,.25)"); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    // placket seam + buttonhole column on the left edge
    ctx.setLineDash([5, 4]); ctx.strokeStyle = "rgba(70,60,40,.35)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(cx - R * 2.1, 0); ctx.lineTo(cx - R * 2.1, H); ctx.stroke(); ctx.setLineDash([]);
    const H4 = holes(), loose = clamp(btn.h, 0, 1.3);
    // button shadow (offset by height)
    ctx.fillStyle = `rgba(30,22,10,${0.22 + 0.1 * (1 - loose)})`;
    ctx.beginPath(); ctx.ellipse(cx + 3 + loose * 7, cy + 5 + loose * 10, R * (1 + 0.04 * loose), R * (1 + 0.04 * loose), 0, 0, Math.PI * 2); ctx.filter = "blur(3px)"; ctx.fill(); ctx.filter = "none";
    // button body: horn, slightly squashed by tilt
    const sx = 1 - Math.abs(btn.tx) * 0.5, sy = 1 - Math.abs(btn.ty) * 0.5;
    ctx.save(); ctx.translate(cx + btn.tx * 6 * loose, cy + btn.ty * 6 * loose); ctx.scale(sx * (1 + 0.03 * loose), sy * (1 + 0.03 * loose));
    const g = ctx.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
    g.addColorStop(0, "#5a4a38"); g.addColorStop(0.6, "#2a2219"); g.addColorStop(1, "#15110c");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
    // horn mottling + rim + dished centre
    ctx.globalAlpha = 0.25; for (let k = 0; k < 7; k++) { ctx.fillStyle = k % 2 ? "#8a6c48" : "#0e0b07"; ctx.beginPath(); ctx.ellipse(Math.cos(k * 2.3) * R * 0.45, Math.sin(k * 1.7) * R * 0.4, R * 0.35, R * 0.12, k, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(255,240,220,.22)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, R * 0.82, Math.PI * 0.9, Math.PI * 1.7); ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,.4)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, R * 0.62, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    for (const p of H4) { ctx.fillStyle = "#0b0906"; ctx.beginPath(); ctx.arc(p.x, p.y, R * 0.09, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = "rgba(255,240,220,.15)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p.x, p.y, R * 0.1, Math.PI, Math.PI * 1.6); ctx.stroke(); }
    // laid stitches (sag bows them toward the viewer = slightly up and fat)
    stitches.forEach((s, k) => {
      const U = H4[s.u], D = H4[s.d], off = (k % 3 - 1) * 1.6, nx = -(D.y - U.y), ny = D.x - U.x, nl = Math.hypot(nx, ny) || 1;
      const ox = (nx / nl) * off, oy = (ny / nl) * off, sag = s.s * R * 0.35;
      if (s.pop >= 0) { ctx.globalAlpha = 1 - s.pop / 0.45; }
      const lift = s.pop >= 0 ? s.pop * 120 : 0;
      thread(() => { ctx.beginPath(); ctx.moveTo(U.x + ox, U.y + oy - lift * 0.2); ctx.quadraticCurveTo((U.x + D.x) / 2 + ox, (U.y + D.y) / 2 + oy + sag - lift, D.x + ox, D.y + oy - lift * 0.2); }, 2.2);
      ctx.globalAlpha = 1;
    });
    // knot when done
    if (done) { ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.arc(H4[2].x + 1, H4[2].y + 1, 3.2, 0, Math.PI * 2); ctx.fill(); }
    // working thread + needle
    if (!done && phase > 0.001) {
      const k = Math.min(Math.floor(phase), PASSES - 1), ff = phase >= PASSES ? 1 : phase - Math.floor(phase);
      const nd = needleAt(k, ff);
      const pts = []; for (let i = 0; i <= ROPE; i++) pts.push([rope.x[i], rope.y[i]]);
      thread(() => threadPath(pts), 2);
      // needle: steel, eye at the back
      const { tip, eye } = nd, ang = Math.atan2(tip.y - eye.y, tip.x - eye.x), L = Math.hypot(tip.x - eye.x, tip.y - eye.y);
      if (L > 2) {
        ctx.save(); ctx.translate(eye.x, eye.y); ctx.rotate(ang);
        ctx.fillStyle = "rgba(20,15,8,.25)"; ctx.beginPath(); ctx.moveTo(4, 6); ctx.lineTo(L + 4, 6.6); ctx.lineTo(4, 9); ctx.fill();
        const ng = ctx.createLinearGradient(0, -2, 0, 2); ng.addColorStop(0, "#f2f0ea"); ng.addColorStop(0.5, "#9a978d"); ng.addColorStop(1, "#55534b");
        ctx.fillStyle = ng; ctx.beginPath(); ctx.moveTo(-3, -1.8); ctx.lineTo(L * 0.7, -1.5); ctx.lineTo(L, 0); ctx.lineTo(L * 0.7, 1.5); ctx.lineTo(-3, 1.8); ctx.arc(-3, 0, 1.8, Math.PI / 2, Math.PI * 1.5); ctx.fill();
        ctx.fillStyle = "#3b3a34"; ctx.beginPath(); ctx.ellipse(1.5, 0, 2.6, 0.7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    } else if (!done) {
      // waiting: needle parked in the cloth beside the button, thread trailing
      ctx.save(); ctx.translate(cx + R * 1.6, cy + R * 1.2); ctx.rotate(-0.7);
      const ng = ctx.createLinearGradient(0, -2, 0, 2); ng.addColorStop(0, "#f2f0ea"); ng.addColorStop(1, "#55534b");
      ctx.fillStyle = ng; ctx.fillRect(-R * 0.9, -1.6, R * 0.9, 3.2); ctx.restore();
      thread(() => { ctx.beginPath(); ctx.moveTo(cx + R * 1.6 - Math.cos(-0.7) * R * 0.9, cy + R * 1.2 - Math.sin(-0.7) * R * 0.9); ctx.bezierCurveTo(cx + R * 0.2, cy + R * 2.2, cx + R * 2.6, cy + R * 2.6, cx + R * 2.2, H + 4); }, 2);
    }
    if (tail) {
      ctx.save(); ctx.translate(tail.x, tail.y); ctx.rotate(tail.r);
      thread(() => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(14, 18, -10, 30, 8, 48); }, 2); ctx.restore();
    }
  };

  const syncUI = () => {
    const n = settledStitches();
    readout.textContent = done ? "sewn on · confirmed" : holding ? `sewing · ${n} / ${PASSES} stitches` : phase > 0 ? `pulling out · ${n} / ${PASSES}` : `loose · 0 / ${PASSES} stitches`;
  };

  /* ---------- loop ---------- */
  const energy = () => {
    let e = Math.abs(btn.hv) + Math.abs(btn.txv) + Math.abs(btn.tyv) + (holding || (phase > 0 && !done) || tail ? 100 : 0);
    for (const s of stitches) e += Math.abs(s.sv) + Math.abs(s.s) * 10 + (s.pop >= 0 ? 100 : 0);
    for (let i = 0; i <= ROPE; i++) e += Math.abs(rope.x[i] - rope.ox[i]) + Math.abs(rope.y[i] - rope.oy[i]);
    return e;
  };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt; let n = 0; while (acc >= STEP && n < 8) { step(STEP); acc -= STEP; n++; } if (n === 8) acc = 0;
    if (RM) { for (const s of stitches) { s.s = 0; s.sv = 0; } btn.hv = btn.txv = btn.tyv = 0; btn.h = done ? 0 : 1 - (settledStitches() / PASSES) * 0.88; btn.tx = 0.12 * clamp(btn.h, 0, 1); btn.ty = -0.08 * clamp(btn.h, 0, 1); stitches = stitches.filter((s) => s.pop < 0); tail = null; }
    draw(); syncUI();
    quiet = energy() > 0.2 ? 0 : quiet + 1;
    if (quiet < 8 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  /* ---------- input ---------- */
  const start = () => { if (done || holding) return; holding = true; hold.classList.add("is-holding"); label.textContent = "Keep holding…"; say("Sewing."); kick(); };
  const stop = () => { if (!holding) return; holding = false; hold.classList.remove("is-holding"); if (!done) { label.textContent = "Hold to sew it on"; if (phase > 0.05) say("Let go early. The stitches pull out."); } kick(); };
  let pid = null;
  on(hold, "pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); hold.focus({ preventScroll: true, focusVisible: false }); pid = e.pointerId; try { hold.setPointerCapture(pid); } catch {} start(); });
  const up = (e) => { if (pid === null || (e && e.pointerId !== pid)) return; try { hold.releasePointerCapture(pid); } catch {} pid = null; stop(); };
  on(hold, "pointerup", up); on(hold, "pointercancel", up); on(hold, "lostpointercapture", up);
  on(hold, "contextmenu", (e) => e.preventDefault());
  on(hold, "keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); start(); } else if (e.key === " " || e.key === "Enter") e.preventDefault(); });
  on(hold, "keyup", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); stop(); } });
  on(hold, "blur", stop);
  on(reset, "click", () => {
    done = false; phase = 0; stitches = []; btn.h = 1; btn.hv = -2; btn.txv = 3; tail = null;
    host.classList.remove("is-done"); reset.hidden = true; label.textContent = "Hold to sew it on"; hold.removeAttribute("aria-disabled");
    say("Unpicked. The button is loose again."); hold.focus({ preventScroll: true }); kick();
  });

  /* ---------- layout + lifecycle ---------- */
  const layout = () => {
    if (!cloth.getBoundingClientRect().width) return;
    W = cloth.clientWidth; H = cloth.clientHeight; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.ceil(W * dpr); canvas.height = Math.ceil(H * dpr);
    R = clamp(Math.min(W, H) * 0.17, 34, 56); a = R * 0.27; cx = W * 0.52; cy = H * 0.44;
    if (!weave) weave = mkWeave();
    const H4 = holes(); for (let i = 0; i <= ROPE; i++) { rope.x[i] = rope.ox[i] = H4[3].x; rope.y[i] = rope.oy[i] = H4[3].y + i * 2; }
    draw(); syncUI(); kick();
  };
  const ro = new ResizeObserver(layout); ro.observe(cloth);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  layout();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0; clearTimeout(liveT);
    if (pid !== null) { try { hold.releasePointerCapture(pid); } catch {} }
  };
}
