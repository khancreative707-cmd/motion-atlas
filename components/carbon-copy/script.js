import { clamp, reduced } from "../../js/core.js";

// Carbon Copy — a two-part delivery note. Whatever you write on the original (typed fields and a signature)
// is pressed through a carbon sheet onto the copy underneath, and the transfer is simulated as a material:
// every stroke deposits a pressure field (soft discs, wider than the pen, deeper when you move slowly or press
// harder), and carbon only sticks where that pressure beats the copy paper's tooth (a value-noise height map),
// so light writing comes out grainy and broken and firm writing comes out solid. Peel the corner and the
// original folds back across a moving crease (reflection about the perpendicular bisector of corner→finger)
// showing the black coated side of the carbon with your writing lifted out of it, mirrored.

const DPR_CAP = 1.5;

function noiseTooth(w, h, seed) {
  // two octaves of value noise + fibre speckle, 0..1
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const grid = (cell) => {
    const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2, g = new Float32Array(gw * gh);
    for (let i = 0; i < g.length; i++) g[i] = rnd();
    return { g, gw, cell };
  };
  const o1 = grid(5), o2 = grid(2);
  const sample = ({ g, gw, cell }, x, y) => {
    const fx = x / cell, fy = y / cell, ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = clamp(sample(o1, x, y) * 0.6 + sample(o2, x, y) * 0.3 + rnd() * 0.18 - 0.04, 0, 1);
  return out;
}

export default function mount(root) {
  const host = root.querySelector(".ma-carbon-copy");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stack = q("[data-cc-stack]"), top = q("[data-cc-top]"), copy = q(".cc-copy"), carbon = q(".cc-carbon"), cast = q(".cc-cast");
  const flap = q(".cc-flap"), flapc = q(".cc-flapc"), shade = q(".cc-shade"), ear = q(".cc-ear");
  const sig = q("[data-cc-sig]"), inputs = [...host.querySelectorAll("[data-cc-in]")];
  const readout = q("[data-cc-readout]"), live = q("[data-cc-live]"), peelBtn = q("[data-cc-peel]"), clearBtn = q("[data-cc-clear]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const cctx = carbon.getContext("2d"), sctx = sig.getContext("2d"), fctx = flapc.getContext("2d");

  let W = 0, H = 0, dpr = 1, pw = 0, ph = 0;
  let tooth = null, sigP = null, txtP = null, img = null;
  let strokes = [];                  // signature strokes in sigbox-local css px: [{x,y,p}...]
  let sigOff = { x: 0, y: 0, w: 0, h: 0 };
  let flapDirty = true, liveT = 0;

  /* ---------- carbon transfer ---------- */
  const SPREAD = 1.7;                // carbon line is wider/softer than the pen line
  const deposit = (x, y, p) => {      // x,y in sheet css px
    const r = (0.9 + 1.5 * p) * SPREAD * dpr, cx = x * dpr, cy = y * dpr;
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(pw - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(ph - 1, Math.ceil(cy + r));
    const r2 = r * r;
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const d2 = (xx - cx) * (xx - cx) + (yy - cy) * (yy - cy);
      if (d2 > r2) continue;
      const v = p * (1 - d2 / r2) * 1.15, i = yy * pw + xx;
      if (v > sigP[i]) sigP[i] = v;
    }
    return [x0, y0, x1, y1];
  };
  // carbon colour where pressure beats the tooth; writes the dirty rect of the copy canvas
  const resolve = (x0, y0, x1, y1) => {
    if (!img || x1 < x0 || y1 < y0) return;
    const d = img.data;
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const i = yy * pw + xx, p = Math.max(sigP[i], txtP[i]);
      const a = p <= 0 ? 0 : clamp((p - 0.62 * tooth[i] - 0.04) / 0.2, 0, 1) * 0.9;
      const j = i * 4;
      d[j] = 38; d[j + 1] = 44; d[j + 2] = 74; d[j + 3] = (a * 255) | 0;
    }
    cctx.putImageData(img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    flapDirty = true;
  };
  const resolveAll = () => resolve(0, 0, pw - 1, ph - 1);

  // typed fields: rasterise each value where the input sits, as a slightly blurred hand-pressure field
  const tc = document.createElement("canvas");
  const rel = (el) => { const a = el.getBoundingClientRect(), b = top.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height }; };
  const transferText = () => {
    if (!pw) return;
    tc.width = pw; tc.height = ph;
    const t = tc.getContext("2d");
    t.clearRect(0, 0, pw, ph);
    t.setTransform(dpr, 0, 0, dpr, 0, 0);
    t.fillStyle = "#000"; t.textBaseline = "middle";
    for (const el of inputs) {
      const v = el.value; if (!v) continue;
      const r = rel(el), cs = getComputedStyle(el);
      t.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      t.save(); t.beginPath(); t.rect(r.x, r.y, r.w, r.h); t.clip();
      const pad = parseFloat(cs.paddingLeft) || 0;
      // carbon spreads: draw a halo pass and a core pass
      t.globalAlpha = 0.45; t.lineWidth = 1.6; t.strokeStyle = "#000"; t.strokeText(v, r.x + pad - el.scrollLeft, r.y + r.h / 2 + 1);
      t.globalAlpha = 1; t.fillText(v, r.x + pad - el.scrollLeft, r.y + r.h / 2 + 1);
      t.restore();
    }
    const a = t.getImageData(0, 0, pw, ph).data;
    for (let i = 0; i < txtP.length; i++) txtP[i] = (a[i * 4 + 3] / 255) * 0.82;
    resolveAll();
  };

  /* ---------- signature on the original ---------- */
  const drawSig = () => {
    const w = sig.width, h = sig.height;
    sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, w, h);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.lineCap = "round"; sctx.lineJoin = "round"; sctx.strokeStyle = getComputedStyle(host).getPropertyValue("--cc-pen").trim() || "#1d2550";
    for (const s of strokes) {
      for (let i = 1; i < s.length; i++) {
        const a = s[i - 1], b = s[i];
        sctx.lineWidth = 0.8 + 1.5 * b.p;
        sctx.beginPath(); sctx.moveTo(a.x, a.y);
        const n = s[i + 1];
        if (n) sctx.quadraticCurveTo(b.x, b.y, (b.x + n.x) / 2, (b.y + n.y) / 2); else sctx.lineTo(b.x, b.y);
        sctx.stroke();
      }
      if (s.length === 1) { sctx.beginPath(); sctx.arc(s[0].x, s[0].y, 0.8 + 0.8 * s[0].p, 0, Math.PI * 2); sctx.fillStyle = sctx.strokeStyle; sctx.fill(); }
    }
  };
  const depositSeg = (a, b) => {
    // deposit along the segment at ~0.6 px spacing; returns the dirty rect in device px
    const ax = a.x + sigOff.x, ay = a.y + sigOff.y, bx = b.x + sigOff.x, by = b.y + sigOff.y;
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.6));
    let r = [1e9, 1e9, -1, -1];
    for (let i = 0; i <= n; i++) {
      const t = i / n, d = deposit(ax + (bx - ax) * t, ay + (by - ay) * t, a.p + (b.p - a.p) * t);
      r = [Math.min(r[0], d[0]), Math.min(r[1], d[1]), Math.max(r[2], d[2]), Math.max(r[3], d[3])];
    }
    return r;
  };
  const replaySig = () => { sigP.fill(0); for (const s of strokes) { if (s.length === 1) depositSeg(s[0], s[0]); for (let i = 1; i < s.length; i++) depositSeg(s[i - 1], s[i]); } };

  let pen = null;
  const sigLocal = (e) => { const r = sig.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  on(sig, "pointerdown", (e) => {
    if (e.button > 0 || mode === "peeled") return;
    e.preventDefault();
    try { sig.setPointerCapture(e.pointerId); } catch {}
    const p = sigLocal(e);
    pen = { id: e.pointerId, last: p, t: performance.now(), v: 0 };
    const pr = e.pressure && e.pointerType === "pen" ? clamp(e.pressure, 0.15, 1) : 0.8;
    const s = [{ x: p.x, y: p.y, p: pr }];
    strokes.push(s);
    resolve(...depositSeg(s[0], s[0])); drawSig();
  });
  on(sig, "pointermove", (e) => {
    if (!pen || e.pointerId !== pen.id) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    const s = strokes[strokes.length - 1];
    let dirty = [1e9, 1e9, -1, -1];
    for (const ev of evs.length ? evs : [e]) {
      const p = sigLocal(ev), now = ev.timeStamp || performance.now(), dt = Math.max(1, now - pen.t);
      const v = Math.hypot(p.x - pen.last.x, p.y - pen.last.y) / dt;   // px/ms
      if (v * dt < 0.8) continue;
      pen.v = pen.v * 0.7 + v * 0.3;
      // a fast hand presses lighter; a real pen reports its own pressure
      const pr = ev.pointerType === "pen" && ev.pressure ? clamp(ev.pressure, 0.15, 1) : clamp(1.02 - pen.v * 0.32, 0.3, 1);
      const pt = { x: p.x, y: p.y, p: pr };
      const r = depositSeg(s[s.length - 1], pt);
      dirty = [Math.min(dirty[0], r[0]), Math.min(dirty[1], r[1]), Math.max(dirty[2], r[2]), Math.max(dirty[3], r[3])];
      s.push(pt); pen.last = p; pen.t = now;
    }
    if (dirty[2] >= 0) { resolve(...dirty); drawSig(); syncReadout(); }
  });
  const penUp = (e) => { if (!pen || (e && e.pointerId !== pen.id)) return; try { sig.releasePointerCapture(pen.id); } catch {} pen = null; syncReadout(); };
  on(sig, "pointerup", penUp); on(sig, "pointercancel", penUp); on(sig, "lostpointercapture", penUp);

  // keyboard / no-hand signing: write the name above in script as a pressure-varying stroke field
  const autoSign = () => {
    const name = (inputs[0].value || "A. Customer").trim();
    const w = sigOff.w, h = sigOff.h;
    const c = document.createElement("canvas"); c.width = Math.ceil(w); c.height = Math.ceil(h);
    const t = c.getContext("2d");
    t.font = `italic 500 ${Math.round(clamp(h * 0.34, 26, 40))}px Fraunces, Georgia, serif`;
    t.textBaseline = "alphabetic"; t.fillText(name, 30, h - 36);
    const a = t.getImageData(0, 0, c.width, c.height).data;
    // sample inked pixels into short strokes, column by column (left to right, like a hand)
    const pts = [];
    for (let x = 0; x < c.width; x += 1) for (let y = 0; y < c.height; y += 1) if (a[(y * c.width + x) * 4 + 3] > 140 && (x + y) % 2 === 0) pts.push({ x, y, p: 0.55 + 0.4 * Math.sin(x * 0.05) ** 2 });
    strokes = pts.map((p) => [p]);
    replaySig(); resolveAll(); drawSig(); syncReadout();
    say(`Signed as ${name}. The carbon copy has it too.`);
  };
  on(sig, "keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); autoSign(); } });

  let txtT = 0;
  inputs.forEach((el) => on(el, "input", () => { clearTimeout(txtT); txtT = setTimeout(() => { transferText(); syncReadout(); }, 30); }));

  /* ---------- peel (page fold) ---------- */
  // Q is where the corner has been dragged to; the fold is the perpendicular bisector of corner→Q
  let Q = { x: 0, y: 0 }, V = { x: 0, y: 0 }, T = { x: 0, y: 0 }, peel = 0, drag = null, hover = false, mode = "flat"; // flat | peeled
  let raf = 0, last = 0, visible = true, quiet = 0;
  const C = () => ({ x: W, y: H });
  const restT = () => { const k = hover ? 1.7 : 1; return { x: W - 22 * k, y: H - 18 * k }; };
  const fullT = () => ({ x: W - 2.2 * W - 40, y: H - 2.2 * H - 40 });

  const clipHalf = (pts, M, n, keepPos) => {
    const out = [], s = (p) => ((p.x - M.x) * n.x + (p.y - M.y) * n.y) * (keepPos ? 1 : -1);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], sa = s(a), sb = s(b);
      if (sa >= 0) out.push(a);
      if ((sa >= 0) !== (sb >= 0)) { const t = sa / (sa - sb); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
    }
    return out;
  };
  const poly = (pts) => pts.length < 3 ? "polygon(0 0, 0 0, 0 0)" : `polygon(${pts.map((p) => `${p.x.toFixed(2)}px ${p.y.toFixed(2)}px`).join(",")})`;

  const renderFlap = () => {
    // the coated side of the carbon: glossy black, lighter where carbon left it for the copy
    const w = flapc.width, h = flapc.height;
    const id = fctx.createImageData(w, h), d = id.data;
    for (let i = 0; i < pw * ph; i++) {
      const p = Math.max(sigP[i], txtP[i]), a = p <= 0 ? 0 : clamp((p - 0.5 * tooth[i]) / 0.25, 0, 1);
      const base = 24 + tooth[i] * 7, lift = a * 70;
      d[i * 4] = base + lift; d[i * 4 + 1] = base + 1 + lift; d[i * 4 + 2] = base + 5 + lift * 1.08; d[i * 4 + 3] = 255;
    }
    fctx.putImageData(id, 0, 0);
    const g = fctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "rgba(255,255,255,0.08)"); g.addColorStop(0.5, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(255,255,255,0.05)");
    fctx.fillStyle = g; fctx.fillRect(0, 0, w, h);
    flapDirty = false;
  };

  const renderFold = () => {
    if (!W) return;
    const c = C(), dx = c.x - Q.x, dy = c.y - Q.y, L = Math.hypot(dx, dy);
    peel = clamp(L / Math.hypot(W, H), 0, 1);
    if (L < 0.5) {
      top.style.clipPath = ""; flap.style.visibility = "hidden"; cast.style.opacity = "0";
      return;
    }
    const n = { x: dx / L, y: dy / L }, M = { x: (c.x + Q.x) / 2, y: (c.y + Q.y) / 2 };
    const rectTop = [{ x: -2, y: -2 }, { x: W + 2, y: -2 }, { x: W + 2, y: H + 2 }, { x: -2, y: H + 2 }];
    const rect = [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }];
    const keep = clipHalf(rectTop, M, n, false);
    top.style.clipPath = poly(keep);
    top.classList.toggle("is-away", keep.length < 3);
    const fl = clipHalf(rect, M, n, true);
    if (flapDirty && fl.length >= 3) renderFlap();
    const fade = 1 - clamp((peel - 0.62) / 0.3, 0, 1);   // once it is well over, the original is out of the way
    flap.style.visibility = fl.length >= 3 && fade > 0.01 ? "visible" : "hidden";
    flap.style.opacity = fade.toFixed(3);
    flap.style.clipPath = poly(fl);
    const a = 1 - 2 * n.x * n.x, b = -2 * n.x * n.y, d = 1 - 2 * n.y * n.y, k = 2 * (M.x * n.x + M.y * n.y);
    flap.style.transform = `matrix(${a.toFixed(5)},${b.toFixed(5)},${b.toFixed(5)},${d.toFixed(5)},${(k * n.x).toFixed(2)},${(k * n.y).toFixed(2)})`;
    // strips along the crease: a curl highlight on the flap, a soft shadow cast on the revealed copy
    const ang = Math.atan2(n.x, -n.y), D = Math.hypot(W, H) * 2.2;
    const strip = `translate(${M.x.toFixed(2)}px, ${M.y.toFixed(2)}px) rotate(${ang.toFixed(5)}rad) translate(${(-D / 2).toFixed(1)}px, -100%)`;
    shade.style.width = cast.style.width = D + "px";
    shade.style.transform = strip; cast.style.transform = strip;
    cast.style.opacity = String(clamp(L / 40, 0, 1) * (1 - clamp((peel - 0.75) / 0.25, 0, 1)));
  };

  const syncPeelAria = () => {
    const pct = Math.round(peel * 100);
    ear.setAttribute("aria-valuenow", String(pct));
    ear.setAttribute("aria-valuetext", mode === "peeled" ? "Original folded back, copy showing" : pct < 3 ? "Lying flat" : `${pct}% peeled`);
  };

  const step = (h) => {
    if (drag) { T = { x: drag.px - drag.ox, y: drag.py - drag.oy }; }
    else if (mode === "flat") T = restT();
    else T = fullT();
    // keep the corner from being pushed through the sheet
    T.x = Math.min(T.x, W); T.y = Math.min(T.y, H);
    const k = drag ? 900 : mode === "peeled" ? 90 : 260, z = drag ? 0.85 : mode === "peeled" ? 0.9 : 0.45;
    const c = 2 * z * Math.sqrt(k);
    V.x += (k * (T.x - Q.x) - c * V.x) * h; V.y += (k * (T.y - Q.y) - c * V.y) * h;
    Q.x += V.x * h; Q.y += V.y * h;
    if (Q.x > W) { Q.x = W; V.x = Math.min(0, V.x); } if (Q.y > H) { Q.y = H; V.y = Math.min(0, V.y); }
  };
  const settled = () => !drag && Math.abs(T.x - Q.x) < 0.05 && Math.abs(T.y - Q.y) < 0.05 && Math.hypot(V.x, V.y) < 0.5;
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    if (RM) { step(0); Q = { ...T }; V = { x: 0, y: 0 }; }
    else { const n = Math.ceil(dt / (1 / 240)); for (let i = 0; i < n; i++) step(dt / n); }
    renderFold(); syncPeelAria();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet < 8 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); raf = requestAnimationFrame(frame); };

  const setMode = (m) => {
    if (mode === m) return;
    mode = m;
    host.classList.toggle("is-peeled", m === "peeled");
    peelBtn.textContent = m === "peeled" ? "Lay it back" : "Peel copy";
    say(m === "peeled" ? (hasWriting() ? "Original folded back. Your carbon copy is showing." : "Original folded back. The copy is blank so far.") : "Original laid back down.");
    host.dispatchEvent(new CustomEvent(m === "peeled" ? "cc:peel" : "cc:flat", { bubbles: true }));
    syncReadout(); kick();
  };
  const stackLocal = (e) => { const r = stack.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  on(ear, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); ear.focus({ preventScroll: true, focusVisible: false });
    const p = stackLocal(e);
    drag = { id: e.pointerId, px: p.x, py: p.y, ox: p.x - Q.x, oy: p.y - Q.y, sx: p.x, sy: p.y };
    try { ear.setPointerCapture(e.pointerId); } catch {}
    ear.classList.add("is-drag"); kick();
  });
  on(ear, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) { if (e.pointerType === "mouse" && !hover) { hover = true; kick(); } return; }
    const p = stackLocal(e); drag.px = p.x; drag.py = p.y; kick();
  });
  on(ear, "pointerleave", () => { if (hover) { hover = false; kick(); } });
  const earUp = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const moved = Math.hypot(drag.px - drag.sx, drag.py - drag.sy);
    try { ear.releasePointerCapture(drag.id); } catch {}
    drag = null; ear.classList.remove("is-drag");
    // past ~40% it carries on over; a tap on the corner peels it too
    if (peel > 0.4 || moved < 4) setMode("peeled"); else { mode = "flat"; }
    kick();
  };
  on(ear, "pointerup", earUp); on(ear, "pointercancel", earUp); on(ear, "lostpointercapture", earUp);
  on(ear, "keydown", (e) => {
    if (e.key === "Enter" || e.key === " " || e.key === "End") { e.preventDefault(); setMode("peeled"); }
    else if (e.key === "Home" || e.key === "Escape") { e.preventDefault(); setMode("flat"); }
  });
  on(peelBtn, "click", () => setMode(mode === "peeled" ? "flat" : "peeled"));
  on(clearBtn, "click", () => {
    strokes = []; sigP.fill(0);
    inputs[0].value = "";
    transferText(); drawSig(); syncReadout();
    say("Cleared. Both sheets are blank again.");
  });

  /* ---------- misc ---------- */
  const say = (t) => { if (!live) return; live.textContent = ""; clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 40); };
  const hasWriting = () => strokes.length > 0 || inputs.some((el) => el.value);
  const syncReadout = () => {
    if (!readout) return;
    readout.textContent = mode === "peeled" ? "customer copy" : strokes.length ? "original · signed" : "original · unsigned";
  };

  const layout = () => {
    const r = stack.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const was = W ? { qx: (W - Q.x) / W, qy: (H - Q.y) / H } : null;
    W = r.width; H = r.height; dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
    pw = Math.ceil(W * dpr); ph = Math.ceil(H * dpr);
    carbon.width = flapc.width = pw; carbon.height = flapc.height = ph;
    flap.style.width = W + "px"; flap.style.height = H + "px";
    tooth = noiseTooth(pw, ph, 241);
    sigP = new Float32Array(pw * ph); txtP = new Float32Array(pw * ph);
    img = cctx.createImageData(pw, ph);
    const sb = rel(sig);
    sigOff = sb;
    sig.width = Math.ceil(sb.w * dpr); sig.height = Math.ceil(sb.h * dpr);
    replaySig(); transferText(); drawSig();
    if (was) { Q = { x: W - was.qx * W, y: H - was.qy * H }; }
    else { Q = RM ? restT() : { x: W, y: H }; }
    if (mode === "peeled") Q = fullT();
    flapDirty = true; renderFold(); kick();
  };

  const ro = new ResizeObserver(() => layout());
  ro.observe(stack);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  let alive = true;
  if (document.fonts && document.fonts.load) document.fonts.load('italic 450 19px "Fraunces"').then(() => { if (alive && W) transferText(); }).catch(() => {});

  layout();
  syncReadout(); syncPeelAria();

  return () => {
    alive = false;
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT); clearTimeout(txtT);
    if (drag) { try { ear.releasePointerCapture(drag.id); } catch {} drag = null; }
    if (pen) { try { sig.releasePointerCapture(pen.id); } catch {} pen = null; }
  };
}
