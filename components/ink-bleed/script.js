// Wet Ink Type — a headline that rests as wet iron-gall ink on paper.
// Linger on it and water wicks outward along the paper's fibres (anisotropic diffusion on a
// low-res grid whose edge conductances come from a fibre-direction noise field); ink follows the
// water, then the sheet slowly dries: blue-black wet sheen → warm matte black.
import { reduced, loopWhileVisible, finePointer } from "../../js/core.js";

// angle/jitter: fibre direction field; spread: per-fibre deviation; spacing: px² of sheet per fibre;
// len: fibre length (min, extra); matrix/gain: conductance between / along fibres; evap: drying per substep.
const PAPERS = {
  cotton:  { name: "cotton rag, 300gsm",     label: "long fibre", angle: 0.14, jitter: 1.0, spread: 0.5, spacing: 380, len: [12, 50], matrix: 0.012, gain: 2.0, base: 1.0, evap: 0.0013, rain: 1.0 },
  laid:    { name: "laid writing, 90gsm",    label: "laid lines", angle: 0.0,  jitter: 0.3, spread: 0.12, spacing: 330, len: [24, 80], matrix: 0.01, gain: 2.0, base: 1.0, evap: 0.0019, rain: 0.9 },
  blotter: { name: "blotting paper, 250gsm", label: "felted",     angle: 0.7,  jitter: 2.6, spread: 2.4, spacing: 190, len: [6, 24],  matrix: 0.05, gain: 1.6, base: 1.0, evap: 0.0013, rain: 1.3 },
};
const PAD = 30;                  // bleed margin around the type box (css px)
const SUB = 4;                   // sim substeps per frame
const RATE = 0.105;              // explicit diffusion rate (stable: RATE * ΣK < 1)
const WET = [24, 34, 68];        // fresh iron gall: blue-black
const DRY = [27, 23, 19];        // oxidised: warm black

function hash(x, y, s) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** fibre direction (radians) at sheet coordinate (px, py) */
const fibreAngle = (P, px, py) => P.angle + (vnoise(px * 0.006, py * 0.006, 11) - 0.5) * P.jitter;

export default function mount(root) {
  const host = root.querySelector(".ma-ink-bleed");
  if (!host) return () => {};
  const sheet = host.querySelector(".ib-sheet");
  const type = host.querySelector(".ib-type");
  const head = host.querySelector(".ib-headline");
  const cv = host.querySelector(".ib-ink");
  const fib = host.querySelector(".ib-fibres");
  const read = host.querySelector("[data-ib-read]");
  const pname = host.querySelector("[data-ib-papername]");
  const nibEl = host.querySelector("[data-ib-nib]"), blotEl = host.querySelector("[data-ib-blots]"), grainEl = host.querySelector("[data-ib-grain]");
  let blots = 1;
  const deg = (a) => { let d = Math.round((a * 180) / Math.PI) % 180; if (d < 0) d += 180; if (d > 90) d -= 180; return d; };
  const showGrain = () => { if (grainEl) grainEl.textContent = `${deg(P.angle)}° · ${P.label}`; };
  const showNib = (x, y) => { if (nibEl) nibEl.textContent = `${String(deg(fibreAngle(P, ox + x, oy + y))).padStart(3, "\u2007")}°`; };
  const ctx = cv.getContext("2d");
  const fctx = fib.getContext("2d");
  if (!ctx || !fctx) return () => {};

  let dead = false, P = PAPERS[host.dataset.paper] || PAPERS.cotton;
  let gw = 0, gh = 0, cell = 3, ox = 0, oy = 0, img = null;
  let W, I, M, Kx, Ky, G, dW, dI;
  let awake = false, frame = 0, built = false;
  const ptr = { on: false, x: 0, y: 0, still: 0, lx: 0, ly: 0 };
  let intro = null;               // scripted pointer path
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  // ---------- build grid, mask, conductances ----------
  function build() {
    const tr = type.getBoundingClientRect(), sr = sheet.getBoundingClientRect();
    if (tr.width < 10) return false;
    const Wd = tr.width + PAD * 2, Hd = tr.height + PAD * 2;
    cell = Math.max(2, Math.sqrt((Wd * Hd) / (finePointer() ? 62000 : 24000)));
    gw = Math.ceil(Wd / cell); gh = Math.ceil(Hd / cell);
    ox = tr.left - sr.left - PAD; oy = tr.top - sr.top - PAD;
    cv.width = gw; cv.height = gh;
    Object.assign(cv.style, { left: -PAD + "px", top: -PAD + "px", width: gw * cell + "px", height: gh * cell + "px" });
    const n = gw * gh;
    W = new Float32Array(n); I = new Float32Array(n); M = new Float32Array(n);
    Kx = new Float32Array(n); Ky = new Float32Array(n); G = new Float32Array(n);
    dW = new Float32Array(n); dI = new Float32Array(n);
    img = ctx.createImageData(gw, gh);

    // letter mask: redraw the DOM's own word boxes at grid resolution
    const mc = document.createElement("canvas"); mc.width = gw; mc.height = gh;
    const m = mc.getContext("2d");
    m.scale(1 / cell, 1 / cell); m.translate(PAD, PAD); m.fillStyle = "#000"; m.textBaseline = "alphabetic";
    const walker = document.createTreeWalker(head, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const cs = getComputedStyle(node.parentElement);
      m.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if ("letterSpacing" in m) m.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
      for (const match of node.data.matchAll(/\S+/g)) {
        range.setStart(node, match.index); range.setEnd(node, match.index + match[0].length);
        const r = range.getClientRects()[0]; if (!r) continue;
        const mt = m.measureText(match[0]);
        const asc = mt.fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.9, desc = mt.fontBoundingBoxDescent || parseFloat(cs.fontSize) * 0.25;
        m.fillText(match[0], r.left - tr.left, r.top - tr.top + (r.height - asc - desc) / 2 + asc);
      }
    }
    const md = m.getImageData(0, 0, gw, gh).data;
    for (let i = 0; i < n; i++) { M[i] = md[i * 4 + 3] / 255; I[i] = M[i]; }

    // conductance comes from the paper's actual fibres: rasterise them at grid resolution.
    // Ink races along a fibre (both cells high) and crawls across it (one cell low) — anisotropy for free.
    fibres = makeFibres(sr);
    const fc = document.createElement("canvas"); fc.width = gw; fc.height = gh;
    const f = fc.getContext("2d");
    f.scale(1 / cell, 1 / cell); f.translate(-ox, -oy);
    f.globalCompositeOperation = "lighter"; f.lineCap = "round";
    f.strokeStyle = "rgba(255,255,255,0.55)"; f.lineWidth = Math.max(1, cell * 0.7);
    const x0 = ox - 40, x1 = ox + Wd + 40, y0 = oy - 40, y1 = oy + Hd + 40;
    for (const fb of fibres) {
      if (fb.bx < x0 || fb.ax > x1 || fb.by < y0 || fb.ay > y1) continue;
      f.beginPath(); f.moveTo(fb.pts[0], fb.pts[1]);
      for (let k = 2; k < fb.pts.length; k += 2) f.lineTo(fb.pts[k], fb.pts[k + 1]);
      f.stroke();
    }
    const fd = f.getImageData(0, 0, gw, gh).data;
    const Kc = new Float32Array(n);
    for (let i = 0; i < n; i++) Kc[i] = P.base * (P.matrix + P.gain * Math.min(1, fd[i * 4] / 255));
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x;
      Kx[i] = x < gw - 1 ? Math.min(2, Math.min(Kc[i], Kc[i + 1])) : 0;
      Ky[i] = y < gh - 1 ? Math.min(2, Math.min(Kc[i], Kc[i + gw])) : 0;
      G[i] = 0.84 + 0.3 * hash(x, y, 5);
    }
    drawFibres(sr);
    built = true;
    return true;
  }

  let fibres = [], fibreKey = "";
  function makeFibres(sr) {
    const key = `${P.name}|${Math.round(sr.width)}x${Math.round(sr.height)}`;
    if (key === fibreKey) return fibres;
    fibreKey = key;
    const out = [], count = Math.min(7000, Math.round((sr.width * sr.height) / P.spacing));
    for (let k = 0; k < count; k++) {
      let x = hash(k, 1, 91) * sr.width, y = hash(k, 2, 91) * sr.height;
      const len = P.len[0] + hash(k, 3, 91) ** 2 * P.len[1];
      const pts = [x, y]; let ax = x, bx = x, ay = y, by = y;
      const curl = (hash(k, 6, 91) - 0.5) * 0.08;
      let a = fibreAngle(P, x, y) + (hash(k, 7, 91) - 0.5) * P.spread;
      for (let t = 0; t < len; t += 3) { a += curl; x += Math.cos(a) * 3; y += Math.sin(a) * 3; pts.push(x, y); ax = Math.min(ax, x); bx = Math.max(bx, x); ay = Math.min(ay, y); by = Math.max(by, y); }
      out.push({ pts, ax, bx, ay, by, al: 0.025 + hash(k, 4, 91) * 0.06, lw: 0.4 + hash(k, 5, 91) * 0.6 });
    }
    return (fibres = out);
  }

  // the same fibres, drawn faintly on the sheet, so you can see where the ink will run
  function drawFibres(sr) {
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    fib.width = Math.round(sr.width * dpr); fib.height = Math.round(sr.height * dpr);
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fctx.clearRect(0, 0, sr.width, sr.height);
    fctx.lineCap = "round";
    for (const fb of fibres) {
      fctx.strokeStyle = `rgba(110, 98, 74, ${fb.al})`; fctx.lineWidth = fb.lw;
      fctx.beginPath(); fctx.moveTo(fb.pts[0], fb.pts[1]);
      for (let k = 2; k < fb.pts.length; k += 2) fctx.lineTo(fb.pts[k], fb.pts[k + 1]);
      fctx.stroke();
    }
    if (P === PAPERS.laid) { // chain lines + laid lines, as watermark-faint as the real thing
      fctx.strokeStyle = "rgba(110, 98, 74, 0.07)"; fctx.lineWidth = 1;
      for (let x = 18; x < sr.width; x += 26) { fctx.beginPath(); fctx.moveTo(x, 0); fctx.lineTo(x, sr.height); fctx.stroke(); }
      fctx.strokeStyle = "rgba(110, 98, 74, 0.035)";
      for (let y = 0; y < sr.height; y += 3) { fctx.beginPath(); fctx.moveTo(0, y); fctx.lineTo(sr.width, y); fctx.stroke(); }
    }
  }

  // ---------- simulation ----------
  function addWater(cx, cy, amount, radius) {
    const R = radius / cell, gx = cx / cell, gy = cy / cell, R2 = R * R;
    const x0 = Math.max(0, Math.floor(gx - R * 2)), x1 = Math.min(gw - 1, Math.ceil(gx + R * 2));
    const y0 = Math.max(0, Math.floor(gy - R * 2)), y1 = Math.min(gh - 1, Math.ceil(gy + R * 2));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const d2 = (x - gx) ** 2 + (y - gy) ** 2; if (d2 > R2 * 4) continue;
      const i = y * gw + x;
      W[i] = Math.min(1.3, W[i] + amount * Math.exp(-d2 / R2) * (0.7 + 0.6 * G[i] - 0.3));
    }
    awake = true;
  }

  function step() {
    dW.fill(0); dI.fill(0);
    for (let y = 0; y < gh; y++) {
      const row = y * gw;
      for (let x = 0; x < gw; x++) {
        const i = row + x, w = W[i], ink = I[i];
        if (x < gw - 1) {
          const j = i + 1, k = Kx[i], wj = W[j];
          if (w > 0.0005 || wj > 0.0005) {
            const fw = k * (wj - w); dW[i] += fw; dW[j] -= fw;
            const g = w < wj ? w : wj;
            if (g > 0.015) { const fi = k * (g > 0.6 ? 1 : g * 1.67) * (I[j] - ink); dI[i] += fi; dI[j] -= fi; }
          }
        }
        if (y < gh - 1) {
          const j = i + gw, k = Ky[i], wj = W[j];
          if (w > 0.0005 || wj > 0.0005) {
            const fw = k * (wj - w); dW[i] += fw; dW[j] -= fw;
            const g = w < wj ? w : wj;
            if (g > 0.015) { const fi = k * (g > 0.6 ? 1 : g * 1.67) * (I[j] - ink); dI[i] += fi; dI[j] -= fi; }
          }
        }
      }
    }
    const ev = P.evap;
    let maxW = 0;
    for (let i = 0, n = W.length; i < n; i++) {
      let w = W[i] + RATE * dW[i];
      w = w > ev ? w - ev * (0.6 + w * 0.8) : 0; // evaporation, a touch faster when soaked
      W[i] = w; if (w > maxW) maxW = w;
      const v = I[i] + RATE * 0.75 * dI[i];
      I[i] = v < M[i] ? M[i] : v > 1 ? 1 : v; // the letters are a reservoir
    }
    return maxW;
  }

  function render() {
    const d = img.data;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x, o = i * 4, w = W[i];
      const wet = w > 0.55 ? 1 : w * 1.8, m = M[i];
      const bleed = I[i] - m;
      // pigment deposits with a crisp, grain-dependent edge: feathers, not fog
      const thr = 0.07 + 0.1 * (G[i] - 0.84) * 3.3;
      let A = bleed > thr ? Math.min(1, (bleed - thr) * 7) * (0.3 + 0.62 * Math.min(1, bleed * 1.6)) * (0.8 + 0.2 * wet) : 0;
      A = A + m * wet * 0.32 * (1 - A); // fresh letters look swollen and blue
      if (A > 1) A = 1;
      const cr = DRY[0] + (WET[0] - DRY[0]) * wet, cg = DRY[1] + (WET[1] - DRY[1]) * wet, cb = DRY[2] + (WET[2] - DRY[2]) * wet;
      const pw = wet * 0.11 * (1 - A) * (1 - m); // damp paper darkens a little
      let R = cr * A + 120 * pw, Gc = cg * A + 108 * pw, B = cb * A + 88 * pw, al = A + pw;
      if (wet > 0.05 && x > 0 && y > 0 && x < gw - 1 && y < gh - 1) { // wet sheen: light from the top-left
        const h = (j) => I[j] * (W[j] > 0.55 ? 1 : W[j] * 1.8);
        const sl = (h(i - 1) - h(i + 1)) + (h(i - gw) - h(i + gw));
        let s = (sl * 1.3 - 0.06) * wet; s = s < 0 ? 0 : s > 0.75 ? 0.75 : s;
        R = R * (1 - s) + 255 * s; Gc = Gc * (1 - s) + 253 * s; B = B * (1 - s) + 246 * s; al = al * (1 - s) + s;
      }
      if (al > 0.001) { d[o] = R / al; d[o + 1] = Gc / al; d[o + 2] = B / al; d[o + 3] = al * 255; }
      else d[o + 3] = 0;
    }
    ctx.putImageData(img, 0, 0);
  }

  function readout(maxW) {
    if (!read) return;
    if (maxW < 0.004) { read.textContent = "dry · matte"; host.classList.remove("is-wet"); return; }
    host.classList.add("is-wet");
    const secs = maxW / (P.evap * 1.2 * SUB * 60);
    read.textContent = `wet ${String(Math.min(99, Math.round(maxW * 76))).padStart(2, "0")}% · dry ${secs.toFixed(1)}s`;
  }

  // ---------- loop ----------
  let last = 0;
  const tick = (t) => {
    if (!built) return;
    const dt = Math.min(0.05, last ? t - last : 0.016); last = t;
    if (intro) {
      intro.t += dt;
      const k = intro.t / intro.dur;
      if (k >= 1) intro = null;
      else { const p = intro.at(k); addWater(p.x, p.y, dt * 2.6 * P.rain, 17); }
    }
    if (ptr.on) {
      const mv = Math.hypot(ptr.x - ptr.lx, ptr.y - ptr.ly); ptr.lx = ptr.x; ptr.ly = ptr.y;
      ptr.still = mv < 1.5 ? Math.min(1.5, ptr.still + dt) : Math.max(0, ptr.still - dt * 3);
      addWater(ptr.x, ptr.y, dt * (0.9 + ptr.still * 1.6) * P.rain, 13 + ptr.still * 8); // lingering soaks deeper
    }
    if (!awake) return;
    let maxW = 0;
    for (let s = 0; s < SUB; s++) maxW = step();
    render();
    if ((frame++ & 7) === 0) readout(maxW);
    if (maxW < 0.002 && !ptr.on && !intro) { awake = false; for (let i = 0; i < W.length; i++) W[i] = 0; render(); readout(0); }
  };
  const stopLoop = loopWhileVisible(host, (_, t) => tick(t / 1000));

  // reduced motion: a single calm, already-dried bleed where you tap
  function settleAt(x, y) {
    addWater(x, y, 1.1 * P.rain, 22);
    for (let s = 0; s < 260; s++) step();
    W.fill(0); awake = false; render(); readout(0);
  }

  // ---------- input ----------
  const local = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * (gw * cell / r.width), y: (e.clientY - r.top) * (gh * cell / r.height) }; };
  const onMove = (e) => { if (!built) return; const p = local(e); showNib(p.x, p.y); if (reduced()) return; ptr.x = p.x; ptr.y = p.y; if (e.pointerType === "mouse") { if (!ptr.on) countBlot(); ptr.on = true; } };
  const countBlot = () => { blots++; if (blotEl) blotEl.textContent = String(blots).padStart(2, "0"); };
  const onDown = (e) => {
    if (!built) return;
    host.classList.add("is-touched"); intro = null;
    const p = local(e); showNib(p.x, p.y); if (e.pointerType !== "mouse" || reduced()) countBlot();
    if (reduced()) return settleAt(p.x, p.y);
    ptr.x = ptr.lx = p.x; ptr.y = ptr.ly = p.y; ptr.on = true; ptr.still = 0.4;
    addWater(p.x, p.y, 0.35 * P.rain, 16); // the nib touches down
  };
  const onUp = (e) => { if (e.pointerType !== "mouse") ptr.on = false; };
  const onLeave = () => { ptr.on = false; };
  type.addEventListener("pointermove", onMove);
  type.addEventListener("pointerdown", onDown);
  type.addEventListener("pointerup", onUp);
  type.addEventListener("pointercancel", onLeave);
  type.addEventListener("pointerleave", onLeave);

  function fresh(then) {
    if (reduced()) { if (then) then(); I.set(M); W.fill(0); render(); readout(0); return; }
    host.classList.add("is-fresh");
    later(() => { if (then) then(); if (built) { I.set(M); W.fill(0); render(); readout(0); } host.classList.remove("is-fresh"); }, 460);
  }
  const onClick = (e) => {
    const b = e.target.closest("button"); if (!b || !host.contains(b)) return;
    if (b.dataset.paper) {
      if (PAPERS[b.dataset.paper] === P) return;
      host.querySelectorAll("[data-paper]").forEach((x) => x.tagName === "BUTTON" && x.setAttribute("aria-pressed", String(x === b)));
      fresh(() => { P = PAPERS[b.dataset.paper]; host.dataset.paper = b.dataset.paper; if (pname) pname.textContent = P.name; showGrain(); build(); });
    } else if ("ibFresh" in b.dataset) { blots = 0; countBlot(); blots = 0; if (blotEl) blotEl.textContent = "00"; fresh(); }
  };
  host.addEventListener("click", onClick);

  // scripted first drop: the nib drags slowly through the italic word
  function startIntro() {
    if (reduced()) return;
    const em = head.querySelector("em"); if (!em) return;
    const er = em.getBoundingClientRect(), cr = cv.getBoundingClientRect();
    const x0 = er.left - cr.left + er.width * 0.08, x1 = er.left - cr.left + er.width * 0.92, yc = er.top - cr.top + er.height * 0.55;
    intro = { t: 0, dur: 3.2, at: (k) => { const e = k * k * (3 - 2 * k); return { x: x0 + (x1 - x0) * e, y: yc + Math.sin(k * 9) * er.height * 0.12 }; } };
  }

  let roT = 0, lastW = 0;
  const ro = new ResizeObserver(() => {
    const w = type.clientWidth; if (Math.abs(w - lastW) < 2) return; lastW = w;
    clearTimeout(roT); roT = setTimeout(() => { if (!dead) { build(); render(); } }, 160);
  });

  const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  fontsReady.then(() => {
    if (dead) return;
    lastW = type.clientWidth;
    showGrain();
    if (build()) { render(); readout(0); later(startIntro, 500); }
    ro.observe(type);
  });

  return () => {
    dead = true; stopLoop(); ro.disconnect(); clearTimeout(roT);
    timers.forEach(clearTimeout); timers.clear();
    type.removeEventListener("pointermove", onMove);
    type.removeEventListener("pointerdown", onDown);
    type.removeEventListener("pointerup", onUp);
    type.removeEventListener("pointercancel", onLeave);
    type.removeEventListener("pointerleave", onLeave);
    host.removeEventListener("click", onClick);
    host.classList.remove("is-wet", "is-fresh", "is-touched");
  };
}
