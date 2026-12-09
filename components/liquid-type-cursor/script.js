import { reduced, loopWhileVisible, clamp, lerp, finePointer } from "../../js/core.js";

// Melting Letters — a Fraunces word that behaves like warm wax.
// Physics: a 1D heat field across the word (source = the cursor/lamp, diffusion along x, Newtonian cooling)
// drives a viscous creep of each glyph column: the lower body of every column sags and stretches. Feet that get
// hot enough grow beads; beads neck, detach, fall under gravity and pool on a lime shelf, where they spread out
// and slowly set. A goo filter (blur + alpha threshold) gives beads, necks and pools a metaball surface.
// When the heat leaves, the columns creep back and the word re-solidifies.

const GOLD = 0.45; // where along the glyph height the sag begins

export default function mount(root) {
  const scene = root.querySelector(".ma-liquid-type-cursor") || root;
  const stage = scene.querySelector(".lt-stage");
  const wordC = scene.querySelector(".lt-word"), wctx = wordC.getContext("2d");
  const dripC = scene.querySelector(".lt-drip"), dctx = dripC.getContext("2d");
  const shelf = scene.querySelector(".lt-shelf");
  const lamp = scene.querySelector(".lt-lamp");
  const tempEl = scene.querySelector(".lt-temp");
  const heatBtn = scene.querySelector(".lt-heat");
  const wordBtns = [...scene.querySelectorAll(".lt-seg [data-word]")];
  const src = document.createElement("canvas"), sctx = src.getContext("2d", { willReadFrequently: true });
  const fine = finePointer();
  if (fine) scene.classList.add("is-fine");
  const RM = reduced();

  let word = scene.dataset.word || "melt";
  let W = 0, H = 0, dpr = 1, sw = 2, cols = 0, fs = 100;
  let baseY = 0, shelfY = 0, topY = 0, botY = 0, bandTop = 0, bandH = 0, wordL = 0, wordR = 0;
  let heat = new Float32Array(0), tmp = new Float32Array(0), droop = new Float32Array(0), ink = new Uint8Array(0);
  let feet = []; // { c0, c1, cx, cool, bead }
  const falling = [], pools = [];
  let color = "#f2f1ea";
  let pointer = null; // { x, y } in stage px
  let lampOn = false, lampT = 0, introT = -1;
  let ready = false, disposed = false, dirty = true;

  // ---------------- layout + glyph sampling ----------------
  function layout() {
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    W = r.width; H = r.height;
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    sw = fine ? 1 : 2;
    color = getComputedStyle(scene).color || color;
    for (const c of [wordC, src]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    // fit the word
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.font = `560 100px Fraunces, "Iowan Old Style", Georgia, serif`;
    const m = sctx.measureText(word);
    fs = Math.min(H * 0.68, (W * 0.86 * 100) / m.width, 320);
    // centre the word + its drip run + the shelf as one block, a touch above middle
    const fall = clamp((H - fs * 0.95) * 0.3, 34, 110); // a longer drop when the stage has room for one
    const block = fs * 0.95 + fall;
    baseY = Math.round(Math.max(8, (H - 22 - block) * 0.5) + fs * 0.75);
    shelfY = Math.round(Math.min(H - 26, baseY + fs * 0.2 + fall));
    sctx.clearRect(0, 0, src.width, src.height);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.font = `560 ${fs}px Fraunces, "Iowan Old Style", Georgia, serif`;
    sctx.textAlign = "center"; sctx.textBaseline = "alphabetic";
    sctx.fillStyle = color;
    sctx.fillText(word, W / 2, baseY);
    const mm = sctx.measureText(word);
    topY = Math.floor(baseY - (mm.actualBoundingBoxAscent || fs * 0.75)) - 2;
    botY = Math.ceil(baseY + (mm.actualBoundingBoxDescent || 0)) + 2;
    wordL = W / 2 - mm.width / 2; wordR = W / 2 + mm.width / 2;
    // sample each column's lowest inked pixel to find the glyph "feet"
    cols = Math.ceil(W / sw);
    heat = new Float32Array(cols); tmp = new Float32Array(cols); droop = new Float32Array(cols); ink = new Uint8Array(cols);
    const img = sctx.getImageData(0, 0, src.width, src.height).data, SW = src.width;
    const feetCols = new Uint8Array(cols);
    const yTop = Math.max(0, Math.floor(topY * dpr)), yBot = Math.min(src.height - 1, Math.ceil(botY * dpr));
    for (let c = 0; c < cols; c++) {
      const x = Math.min(SW - 1, Math.round((c * sw + sw / 2) * dpr));
      let low = -1;
      for (let y = yBot; y >= yTop; y--) if (img[(y * SW + x) * 4 + 3] > 140) { low = y / dpr; break; }
      if (low >= 0) { ink[c] = 1; if (low >= baseY - 3 && low <= baseY + 4) feetCols[c] = 1; }
    }
    feet = [];
    for (let c = 0; c < cols; c++) {
      if (!feetCols[c]) continue;
      let e = c; while (e + 1 < cols && feetCols[e + 1]) e++;
      if ((e - c + 1) * sw >= 4) feet.push({ c0: c, c1: e, cx: ((c + e + 1) / 2) * sw, cool: 0.2 + Math.random() * 0.6, bead: null });
      c = e;
    }
    // the drip band: just under the glyph feet down to the shelf
    bandTop = Math.max(0, Math.floor(baseY - fs * 0.12)); bandH = Math.max(8, shelfY + 1 - bandTop);
    Object.assign(dripC.style, { top: bandTop + "px", height: bandH + "px" });
    dripC.width = Math.round(W * dpr); dripC.height = Math.round(bandH * dpr);
    shelf.style.top = shelfY + "px";
    shelf.style.setProperty("--lt-shelf-l", Math.max(0, wordL - 18) + "px");
    shelf.style.setProperty("--lt-shelf-w", Math.min(W, wordR - wordL + 36) + "px");
    falling.length = 0; pools.length = 0;
    stage.setAttribute("aria-label", word);
    ready = true; dirty = true;
    if (RM) sculptStill();
    draw();
  }

  // ---------------- reduced motion: a still, already-melted sculpture ----------------
  function sculptStill() {
    for (let c = 0; c < cols; c++) { const x = c * sw; const u = (x - wordL) / (wordR - wordL); heat[c] = 0; droop[c] = ink[c] ? fs * 0.16 * Math.max(0, Math.sin(u * Math.PI * 1.3 + 0.4)) ** 2 : 0; }
    const f = feet.slice(1, 3);
    for (const ft of f) ft.bead = { r: Math.max(4, fs * 0.034), L: fs * 0.05 };
    pools.push({ x: (wordL + wordR) / 2 + fs * 0.4, vol: fs * 3.2, w: fs * 0.5 }, { x: wordL + fs * 0.3, vol: fs * 1.4, w: fs * 0.28 });
  }

  // ---------------- simulation ----------------
  function step(dt) {
    let hs = pointer; // the heat source this frame
    if (lampOn || introT >= 0) {
      const t = lampOn ? lampT : introT;
      const span = wordR - wordL;
      hs = lampOn ? { x: wordL + span * (0.5 - 0.48 * Math.cos(t * 0.9)), y: baseY - fs * 0.3 } : { x: wordL + span * (0.2 + 0.32 * (1 - Math.cos(Math.min(t, 3.2) * 0.98))), y: baseY - fs * 0.32 };
      lamp.style.setProperty("--lx", hs.x + "px"); lamp.style.setProperty("--ly", hs.y + "px");
    }
    const sigma = Math.max(18, fs * 0.2);
    if (hs) {
      // vertical proximity: full heat over the glyphs, fading 0.8em above/below
      const vy = hs.y < topY ? (topY - hs.y) : hs.y > botY ? (hs.y - botY) : 0;
      const vf = Math.exp(-(vy * vy) / (2 * (fs * 0.35) ** 2));
      for (let c = 0; c < cols; c++) { const dx = c * sw + sw / 2 - hs.x; heat[c] += 1.8 * vf * Math.exp(-(dx * dx) / (2 * sigma * sigma)) * dt; }
    }
    // diffusion (explicit FTCS, stable for D*dt/dx² < .5) + Newtonian cooling
    const k = clamp((260 * dt) / (sw * sw), 0, 0.24);
    for (let it = 0; it < 2; it++) {
      for (let c = 0; c < cols; c++) { const l = heat[c > 0 ? c - 1 : c], r = heat[c < cols - 1 ? c + 1 : c]; tmp[c] = heat[c] + k * (l - 2 * heat[c] + r); }
      heat.set(tmp);
    }
    let maxH = 0, moving = 0;
    const cool = Math.exp(-dt * (hs ? 0.42 : 0.75));
    const maxD = fs * 0.22;
    for (let c = 0; c < cols; c++) {
      heat[c] = Math.min(1.25, heat[c] * cool);
      if (heat[c] > maxH) maxH = heat[c];
      // viscous creep toward the sag this temperature allows; setting back is slower than slumping
      const s = clamp((heat[c] - 0.22) / 0.78, 0, 1), target = ink[c] ? maxD * s * s * (3 - 2 * s) : 0;
      const rate = target > droop[c] ? 1.5 : 0.9;
      const d = (target - droop[c]) * (1 - Math.exp(-dt * rate));
      droop[c] += d; moving += Math.abs(d);
    }
    // beads at the feet
    const rMax = clamp(fs * 0.05, 6, 11);
    for (const f of feet) {
      let hf = 0; for (let c = f.c0; c <= f.c1; c++) hf = Math.max(hf, heat[c]);
      const cc = Math.round((f.c0 + f.c1) / 2);
      if (!f.bead) {
        f.cool -= dt;
        if (hf > 0.78 && f.cool <= 0 && falling.length < 14) f.bead = { r: 0.5, L: 0, wob: Math.random() * 6 };
        continue;
      }
      const b = f.bead;
      if (hf > 0.5) { b.r += dt * (3 + 9 * (hf - 0.5)); b.L = lerp(b.L, b.r * 1.7, 1 - Math.exp(-dt * 3)); }
      else { b.r -= dt * 6; b.L *= Math.exp(-dt * 4); }
      b.ay = baseY + droop[cc];
      if (b.r >= rMax) { // pinch off
        falling.push({ x: f.cx, y: b.ay + b.L + b.r, vy: 40, r: b.r });
        f.bead = null; f.cool = 0.35 + Math.random() * 0.9;
      } else if (b.r <= 0.3) { f.bead = null; f.cool = 0.4; }
    }
    // falling beads → pools
    for (let i = falling.length - 1; i >= 0; i--) {
      const d = falling[i];
      d.vy += 1500 * dt; d.y += d.vy * dt;
      if (d.y + d.r * 0.4 >= shelfY) {
        const vol = Math.PI * d.r * d.r;
        let p = pools.find((p) => Math.abs(p.x - d.x) < p.w * 0.5 + 16);
        if (p) { p.x = (p.x * p.vol + d.x * vol) / (p.vol + vol); p.vol += vol; p.kick = 1; }
        else if (pools.length < 10) pools.push({ x: d.x, vol, w: d.r * 2.2, kick: 1 });
        falling.splice(i, 1);
      }
    }
    // pools spread (viscous) and slowly set / sublimate once the heat is gone
    const loss = maxH < 0.25 ? 0.12 : 0.02;
    for (let i = pools.length - 1; i >= 0; i--) {
      const p = pools[i];
      const wT = Math.max(16, Math.sqrt(p.vol) * 3.4);
      p.w += (wT - p.w) * (1 - Math.exp(-dt * 1.4));
      p.kick = (p.kick || 0) * Math.exp(-dt * 7);
      p.vol *= Math.exp(-dt * loss);
      if (p.vol < 14) pools.splice(i, 1);
    }
    return { maxH, active: maxH > 0.01 || moving > 0.02 || falling.length || pools.length || feet.some((f) => f.bead) };
  }

  // ---------------- drawing ----------------
  function draw() {
    if (!ready) return;
    wctx.setTransform(1, 0, 0, 1, 0, 0); wctx.clearRect(0, 0, wordC.width, wordC.height);
    const swd = sw * dpr, t0 = topY * dpr, b0 = botY * dpr, split = (topY + (botY - topY) * GOLD) * dpr;
    let runStart = -1;
    const flush = (c) => { if (runStart < 0) return; const x = runStart * swd, w = (c - runStart) * swd; wctx.drawImage(src, x, t0, w, b0 - t0, x, t0, w, b0 - t0); runStart = -1; };
    for (let c = 0; c <= cols; c++) {
      if (c === cols) { flush(c); break; }
      if (!ink[c]) { flush(c); continue; }
      const d = droop[c] * dpr;
      if (d < 0.35) { if (runStart < 0) runStart = c; continue; }
      flush(c);
      const x = c * swd;
      // upper body barely creeps; the lower body stretches and carries most of the sag
      wctx.drawImage(src, x, t0, swd, split - t0, x, t0, swd + 0.5, split - t0 + d * 0.18);
      wctx.drawImage(src, x, split, swd, b0 - split, x, split + d * 0.18, swd + 0.5, b0 - split + d * 0.82);
    }
    // drips, necks and pools on the goo layer
    dctx.setTransform(1, 0, 0, 1, 0, 0); dctx.clearRect(0, 0, dripC.width, dripC.height);
    dctx.setTransform(dpr, 0, 0, dpr, 0, -bandTop * dpr);
    dctx.fillStyle = color;
    for (const f of feet) {
      const b = f.bead; if (!b) continue;
      const cc = Math.round((f.c0 + f.c1) / 2);
      const ay = (b.ay ?? baseY + droop[cc]) - 3;
      const nw = Math.max(7, Math.min((f.c1 - f.c0 + 1) * sw * 0.6, b.r * 1.6));
      dctx.beginPath(); // neck: a tapered teardrop from the foot to the bead
      dctx.moveTo(f.cx - nw / 2, ay); dctx.quadraticCurveTo(f.cx - b.r * 0.35, ay + b.L * 0.7, f.cx - b.r * 0.8, ay + b.L + b.r * 0.4);
      dctx.lineTo(f.cx + b.r * 0.8, ay + b.L + b.r * 0.4); dctx.quadraticCurveTo(f.cx + b.r * 0.35, ay + b.L * 0.7, f.cx + nw / 2, ay); dctx.fill();
      dctx.beginPath(); dctx.arc(f.cx, ay + b.L + b.r, b.r, 0, 7); dctx.fill();
    }
    for (const d of falling) {
      const e = Math.min(0.42, d.vy / 2600);
      dctx.beginPath(); dctx.ellipse(d.x, d.y, d.r * (1 - e * 0.5), d.r * (1 + e), 0, 0, 7); dctx.fill();
    }
    for (const p of pools) {
      const h = clamp(p.vol / (p.w * 0.7), 6, Math.max(8, fs * 0.055)) * (1 + (p.kick || 0) * 0.5);
      dctx.beginPath(); dctx.ellipse(p.x, shelfY + 1, p.w / 2 * (1 - (p.kick || 0) * 0.15), h, 0, Math.PI, Math.PI * 2); dctx.fill();
      dctx.fillRect(p.x - p.w / 2, shelfY - 1, p.w, 2);
    }
  }

  // ---------------- readouts ----------------
  let lastLabel = "";
  function readout(maxH) {
    const T = Math.round(21 + clamp(maxH, 0, 1.1) * 54);
    const st = T < 32 ? "solid" : T < 48 ? "softening" : "molten";
    const vol = pools.reduce((a, p) => a + p.vol, 0);
    const s = RM ? "wax · set mid-melt" : `wax ${T}°c · ${st}`;
    if (s !== lastLabel) { tempEl.textContent = s; lastLabel = s; }
    shelf.dataset.pool = `pooled ${(vol / 90).toFixed(1)} g`;
    if (T >= 48) scene.setAttribute("data-hot", ""); else scene.removeAttribute("data-hot");
  }

  // ---------------- loop ----------------
  let prev = 0, labelAcc = 0, idle = 0;
  const stop = RM ? () => {} : loopWhileVisible(scene, (_, now) => {
    if (!ready || document.hidden) { prev = now; return; }
    const dt = Math.min(0.033, prev ? (now - prev) / 1000 : 0.016); prev = now;
    if (lampOn) lampT += dt;
    if (introT >= 0) { introT += dt; if (introT > 3.4) { introT = -1; if (!lampOn) lamp.classList.remove("is-on"); } }
    const { maxH, active } = step(dt);
    if (active || dirty) { draw(); dirty = false; idle = 0; } else idle++;
    labelAcc += dt; if (labelAcc > 0.12) { labelAcc = 0; readout(maxH); }
  });

  // ---------------- input ----------------
  const local = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const onMove = (e) => {
    if (RM) return;
    if (e.pointerType !== "mouse" && e.pointerType !== "pen" && e.buttons === 0 && e.type !== "pointerdown") return;
    pointer = local(e);
    if (!lampOn) { lamp.style.setProperty("--lx", pointer.x + "px"); lamp.style.setProperty("--ly", pointer.y + "px"); lamp.classList.add("is-on"); }
  };
  const onLeave = () => { pointer = null; if (!lampOn && introT < 0) lamp.classList.remove("is-on"); };
  const onUp = (e) => { if (e.pointerType !== "mouse") onLeave(); };
  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerdown", onMove);
  stage.addEventListener("pointerleave", onLeave);
  stage.addEventListener("pointerup", onUp);
  stage.addEventListener("pointercancel", onLeave);

  const onClick = (e) => {
    const wb = e.target.closest(".lt-seg [data-word]");
    if (wb) {
      word = wb.dataset.word; scene.dataset.word = word;
      wordBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === wb)));
      layout();
      return;
    }
    if (e.target.closest(".lt-heat")) {
      if (RM) return;
      lampOn = !lampOn; lampT = 0; introT = -1;
      heatBtn.setAttribute("aria-pressed", String(lampOn));
      heatBtn.querySelector("span:last-child").textContent = lampOn ? "Lamp on" : "Heat lamp";
      lamp.classList.toggle("is-on", lampOn);
    }
  };
  scene.addEventListener("click", onClick);

  const ro = new ResizeObserver(() => { if (ready) layout(); });
  ro.observe(stage);
  // a single slow pass of the lamp the first time the word is seen, so it introduces itself
  let introduced = false;
  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !introduced && ready && !RM) { introduced = true; introT = 0; lamp.classList.add("is-on"); }
  }, { threshold: 0.5 });

  const fontsReady = document.fonts && document.fonts.load ? document.fonts.load(`560 100px Fraunces`).catch(() => {}) : Promise.resolve();
  fontsReady.then(() => { if (disposed) return; layout(); readout(0); io.observe(scene); });

  return () => {
    disposed = true; stop(); ro.disconnect(); io.disconnect();
    stage.removeEventListener("pointermove", onMove);
    stage.removeEventListener("pointerdown", onMove);
    stage.removeEventListener("pointerleave", onLeave);
    stage.removeEventListener("pointerup", onUp);
    stage.removeEventListener("pointercancel", onLeave);
    scene.removeEventListener("click", onClick);
  };
}
