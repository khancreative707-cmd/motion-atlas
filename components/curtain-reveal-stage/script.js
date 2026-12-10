import { clamp, reduced } from "../../js/core.js";

// Curtain Reveal Stage — a hero behind a pair of velvet stage curtains.
// Each half is a verlet cloth (COLS × ROWS points) hanging from carrier rings on a traverse rail. The rings are
// masses with rail friction: the lead ring is hauled by the draw cord (a speed-capped motor), the others chase
// their even share of the gap on springs that get softer away from the lead, so a pull travels down the rail as a
// wave and the rings bunch into a stack. Horizontally the cloth only resists stretching (one-sided constraints),
// so wherever it is compressed it folds: each panel between two columns becomes an accordion pleat whose depth is
// solved from its own length, z = ½√(L² − d²), alternating sign column to column. Pleat normals are lit like velvet
// (diffuse + grazing-angle sheen, the nap glows where it turns away). Once a half is open, a tieback cord sweeps its
// cloth at 58% height toward the wall holdback and the swag forms by itself between the lead ring and the tie.
// The hem puddles on the stage floor with friction. Pointer motion over the cloth is a breath of air.

const COLS = 22, ROWS = 20, STEP = 1 / 120, ITER = 7;
const FULL = 1.22;             // fabric is 22% fuller than the half-opening (closed curtains stay pleated)
const STACK = 0.26;            // open: the lead ring parks this fraction of the half-width from the wall
const TIE_ROW = Math.round(ROWS * 0.58);
const TONES = { ink: [38, 38, 33], wine: [86, 24, 32] };

export default function mount(root) {
  const host = root.querySelector(".ma-curtain-reveal-stage");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-cr-stage]"), canvas = q("[data-cr-canvas]"), hit = q("[data-cr-hit]"), hero = q("[data-cr-hero]");
  const btn = q("[data-cr-toggle]"), readout = q("[data-cr-readout]"), live = q("[data-cr-live]"), photo = q("[data-cr-photo]");
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const TONE = TONES[host.dataset.tone] || TONES.wine;
  if (photo) photo.style.backgroundImage = `url("${new URL("../../assets/img/hall.webp", import.meta.url).href}")`;

  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0, alive = true;
  let W = 0, H = 0, dpr = 1, railY = 14, floorY = 0, Lh = 10, Lv = 10;
  let wantOpen = false, announced = false;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 80); };

  // two halves: side −1 = left (wall at x=0), +1 = right (wall at x=W)
  const halves = [-1, 1].map((side) => ({
    side, rings: new Float32Array(COLS), rv: new Float32Array(COLS), lead: 0, leadV: 0, cord: 0, tie: 0,
    px: new Float32Array(COLS * ROWS), py: new Float32Array(COLS * ROWS), ox: new Float32Array(COLS * ROWS), oy: new Float32Array(COLS * ROWS),
    z: new Float32Array(COLS * ROWS), grab: null,
  }));
  const wallX = (h) => (h.side < 0 ? 0 : W);
  const centreX = () => W / 2;
  // openness 0 (lead at centre) .. 1 (lead at stack position)
  const openOf = (h) => clamp((h.lead - centreX() + h.side * 7) / (h.side * ((W / 2) * (1 - STACK) + 7)), 0, 1);
  const leadFor = (o) => (h) => centreX() - h.side * 7 * (1 - o) + h.side * (W / 2) * (1 - STACK) * o;   // closed halves overlap a little

  const place = (h, o) => {
    h.lead = h.cord = leadFor(o)(h); h.leadV = 0; h.tie = o > 0.5 ? 1 : 0;
    const wx = wallX(h);
    for (let c = 0; c < COLS; c++) { h.rings[c] = wx + (h.lead - wx) * ((c + (c && c < COLS - 1 ? 0.16 * Math.sin(c * 2.1 + h.side) : 0)) / (COLS - 1)); h.rv[c] = 0; }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c; h.px[i] = h.ox[i] = h.rings[c]; h.py[i] = h.oy[i] = railY + r * Lv;
    }
  };

  /* ---------- simulation ---------- */
  const stepHalf = (h, dt, wind) => {
    const wx = wallX(h), s = h.side, dir = -s;   // d: direction from the wall toward centre
    // draw cord motor: lead ring chases the cord with a capped speed (hand-hauled), then rail friction
    if (h.grab) h.cord = h.grab.cord;
    const err = h.cord - h.lead, vmax = W * 1.25;
    const want = clamp(err * 9, -vmax, vmax);
    h.leadV += (want - h.leadV) * Math.min(1, dt * (h.grab ? 30 : 7));
    h.lead += h.leadV * dt;
    h.lead = s < 0 ? clamp(h.lead, wx + 6, W / 2 + 9) : clamp(h.lead, W / 2 - 9, wx - 6);
    h.rings[COLS - 1] = h.lead; h.rings[0] = wx;
    for (let c = 1; c < COLS - 1; c++) {
      const tgt = wx + (h.lead - wx) * ((c + 0.16 * Math.sin(c * 2.1 + h.side)) / (COLS - 1));   // uneven, hand-hung pleats
      const k = 30 + 140 * (c / (COLS - 1)) ** 2;                  // softer toward the wall: the pull arrives late there
      h.rv[c] += (k * (tgt - h.rings[c]) - 2 * 0.55 * Math.sqrt(k) * h.rv[c]) * dt;
      h.rings[c] += h.rv[c] * dt;
    }
    // rings can't pass each other or be further apart than the fabric between them
    for (let pass = 0; pass < 2; pass++) for (let c = 1; c < COLS; c++) {
      const g = (h.rings[c] - h.rings[c - 1]) * dir;
      if (g < 2) { h.rings[c] = h.rings[c - 1] + 2 * dir; h.rv[c] *= 0.5; }
      else if (g > Lh) { h.rings[c] = h.rings[c - 1] + Lh * dir; }
    }
    // tieback amount eases in once the half is mostly open, out when closing
    const tieT = wantOpen && openOf(h) > 0.72 ? 1 : 0;
    h.tie += (tieT - h.tie) * Math.min(1, dt * (tieT ? 1.6 : 6));

    // verlet integrate
    const { px, py, ox, oy } = h, g = 1700, damp = 0.978;
    for (let i = COLS; i < COLS * ROWS; i++) {
      const vx = (px[i] - ox[i]) * damp, vy = (py[i] - oy[i]) * damp;
      ox[i] = px[i]; oy[i] = py[i];
      px[i] += vx + (wind ? wind(px[i], py[i]) : 0) * dt * dt; py[i] += vy + g * dt * dt;
    }
    for (let c = 0; c < COLS; c++) { px[c] = ox[c] = h.rings[c]; py[c] = oy[c] = railY; }
    const tieX = wx + dir * (W / 2) * STACK * 0.42, tieY = railY + TIE_ROW * Lv * 0.93;
    for (let it = 0; it < ITER; it++) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const i = r * COLS + c;
          // vertical (two-sided) to the point above
          if (r > 0) {
            const j = i - COLS, dx = px[i] - px[j], dy = py[i] - py[j], d = Math.hypot(dx, dy) || 1e-4, k = (d - Lv) / d;
            if (r === 1) { px[i] -= dx * k; py[i] -= dy * k; }
            else { px[i] -= dx * k * 0.5; py[i] -= dy * k * 0.5; px[j] += dx * k * 0.5; py[j] += dy * k * 0.5; }
          }
          // bending: a softer link two rows up keeps each column from zig-zagging (fabric has some body)
          if (r > 1) {
            const j = i - 2 * COLS, dx = px[i] - px[j], dy = py[i] - py[j], d = Math.hypot(dx, dy) || 1e-4;
            if (d < 2 * Lv) { const k = (d - 2 * Lv) / d * 0.3; px[i] -= dx * k * 0.5; py[i] -= dy * k * 0.5; if (r > 2) { px[j] += dx * k * 0.5; py[j] += dy * k * 0.5; } }
          }
          // horizontal: only resists stretching (folds freely), never crosses its neighbour
          if (c > 0 && r > 0) {
            const j = i - 1, dx = px[i] - px[j], dy = py[i] - py[j], d = Math.hypot(dx, dy) || 1e-4;
            let k = 0;
            if (d > Lh) k = (d - Lh) / d; else if (dx * dir < 1.2) k = (d - 1.2) / d * 0.5; else if (d < Lh * 0.62) k = (d - Lh * 0.62) / d * 0.05;   // pleats spring open a little
            if (k) { px[i] -= dx * k * 0.5; py[i] -= dy * k * 0.5; px[j] += dx * k * 0.5; py[j] += dy * k * 0.5; }
          }
        }
      }
      // tieback: gathers row TIE_ROW toward the holdback
      if (h.tie > 0.01) {
        const r = TIE_ROW;
        for (let c = 0; c < COLS; c++) {
          const i = r * COLS + c, tx = tieX + dir * c * 0.9, a = 0.12 * h.tie;
          px[i] += (tx - px[i]) * a; py[i] += (tieY - py[i]) * a;
        }
      }
      // grabbed point follows the hand softly
      if (h.grab && h.grab.i >= COLS) { const i = h.grab.i; px[i] += (h.grab.x - px[i]) * 0.35; py[i] += (h.grab.y - py[i]) * 0.35; }
      // floor + walls
      for (let i = COLS; i < COLS * ROWS; i++) {
        if (py[i] > floorY) { py[i] = floorY; ox[i] = px[i] - (px[i] - ox[i]) * 0.6; }
        if (s < 0 ? px[i] < -2 : px[i] > W + 2) px[i] = s < 0 ? -2 : W + 2;
      }
    }
  };

  let windFn = null;
  const settle = (n) => { for (let k = 0; k < n; k++) for (const h of halves) stepHalf(h, STEP, null); };

  /* ---------- render ---------- */
  const shadeCol = (nx, ny, nz, depth) => {
    // light from upper front-left (footlights + top spot); velvet sheen at grazing (|n·v| small)
    const l = [-0.35, -0.55, 0.76], ndl = Math.max(0, nx * l[0] + ny * l[1] + nz * l[2]);
    const graz = 1 - Math.abs(nz), sheen = graz * graz * 0.85;
    const amb = 0.38 - depth * 0.1;
    const k = amb + 0.55 * ndl + sheen * 0.75;
    return k;
  };
  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let opn = 0;
    for (const h of halves) {
      opn += openOf(h) / 2;
      const { px, py, z } = h, s = h.side;
      // accordion pleat depth from local compression, alternating sign
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        let amp = 0, n = 0;
        if (c > 0) { const d = Math.abs(px[i] - px[i - 1]); amp += Math.sqrt(Math.max(0, Lh * Lh - d * d)) * 0.5; n++; }
        if (c < COLS - 1) { const d = Math.abs(px[i + 1] - px[i]); amp += Math.sqrt(Math.max(0, Lh * Lh - d * d)) * 0.5; n++; }
        z[i] = (c % 2 ? 1 : -1) * (n ? amp / n : 0);
      }
      // floor shadow under the hem
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ctx.beginPath(); ctx.ellipse((h.rings[0] + h.lead) / 2, floorY + 3, Math.abs(h.lead - h.rings[0]) / 2 + 10, 7, 0, 0, Math.PI * 2); ctx.fill();
      // cells, drawn from the wall side inward so the lead edge sits on top
      for (let c0 = 0; c0 < COLS - 1; c0++) {
        const c = c0;
        for (let r = 0; r < ROWS - 1; r++) {
          const a = r * COLS + c, b = a + 1, d = a + COLS, e = d + 1;
          const ux = (px[b] + px[e] - px[a] - px[d]) * 0.5, uy = (py[b] + py[e] - py[a] - py[d]) * 0.5, uz = (z[b] + z[e] - z[a] - z[d]) * 0.5;
          const vx = (px[d] + px[e] - px[a] - px[b]) * 0.5, vy = (py[d] + py[e] - py[a] - py[b]) * 0.5, vz = (z[d] + z[e] - z[a] - z[b]) * 0.5;
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
          if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
          const depth = r / (ROWS - 1);
          const k = shadeCol(nx, ny, nz, depth);
          const R = Math.min(255, TONE[0] * k * 1.9 + 6 * k), G = Math.min(255, TONE[1] * k * 1.9 + 5 * k), B = Math.min(255, TONE[2] * k * 1.9 + 5 * k);
          ctx.fillStyle = `rgb(${R | 0},${G | 0},${B | 0})`;
          ctx.beginPath(); ctx.moveTo(px[a], py[a]); ctx.lineTo(px[b], py[b]); ctx.lineTo(px[e], py[e] + 0.6); ctx.lineTo(px[d], py[d] + 0.6); ctx.closePath();
          ctx.fill(); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.8; ctx.stroke();
        }
      }
      // fold ridges: a fine highlight down every outward fold
      ctx.lineWidth = 1;
      for (let c = 1; c < COLS - 1; c += 2) {
        ctx.beginPath();
        for (let r = 0; r < ROWS; r++) { const i = r * COLS + c; r ? ctx.lineTo(px[i], py[i]) : ctx.moveTo(px[i], py[i]); }
        ctx.strokeStyle = "rgba(255,240,235,.07)"; ctx.stroke();
      }
      // lead edge: hem binding, lime tassel cord at the tieback
      ctx.beginPath();
      for (let r = 0; r < ROWS; r++) { const i = r * COLS + COLS - 1; r ? ctx.lineTo(px[i], py[i]) : ctx.moveTo(px[i], py[i]); }
      ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.lineWidth = 2; ctx.stroke();
      // hem
      ctx.beginPath();
      for (let c = 0; c < COLS; c++) { const i = (ROWS - 1) * COLS + c; c ? ctx.lineTo(px[i], py[i]) : ctx.moveTo(px[i], py[i]); }
      ctx.strokeStyle = "rgba(0,0,0,.4)"; ctx.lineWidth = 3; ctx.stroke();
      if (h.tie > 0.02) {
        const i0 = TIE_ROW * COLS, i1 = i0 + COLS - 1, wx = wallX(h);
        ctx.globalAlpha = Math.min(1, h.tie * 1.4);
        ctx.strokeStyle = "#d0ff41"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(wx, py[i0] - 4); ctx.quadraticCurveTo((px[i0] + px[i1]) / 2, py[i0] + 7, px[i1] + s * 3, py[i1]); ctx.stroke();
        ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.ellipse(px[i1] + s * 3, py[i1] + 9, 3.2, 8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // rings on the rail
      ctx.fillStyle = "rgba(200,196,180,.5)";
      for (let c = 0; c < COLS; c += 1) { ctx.beginPath(); ctx.arc(h.rings[c], railY - 2, 2, 0, Math.PI * 2); ctx.fill(); }
    }
    host.style.setProperty("--cr-lights", opn.toFixed(3));
    return opn;
  };

  const syncUI = (opn) => {
    const pct = Math.round(opn * 100);
    hit.setAttribute("aria-valuenow", String(pct));
    hit.setAttribute("aria-valuetext", pct < 3 ? "closed" : pct > 97 ? "open" : `${pct}% open`);
    readout.textContent = pct > 97 ? "curtain up · on stage" : `house lights · ${pct}% open`;
    const open = opn > 0.6;
    host.classList.toggle("is-open", open);
    if (open) hero.removeAttribute("inert"); else hero.setAttribute("inert", "");
    if (open && !announced) { announced = true; say("Curtain up. Opening night — take your seat."); }
    if (opn < 0.1 && announced) { announced = false; say("Curtain closed."); }
  };

  /* ---------- loop ---------- */
  const energy = () => {
    let e = 0;
    for (const h of halves) {
      e += Math.abs(h.leadV) * 0.05 + Math.abs(h.cord - h.lead) + Math.abs(h.tie - (wantOpen && openOf(h) > 0.72 ? 1 : 0)) * 10;
      for (let c = 0; c < COLS; c++) e += Math.abs(h.rv[c]) * 0.05;
      for (let i = COLS; i < COLS * ROWS; i++) e += Math.abs(h.px[i] - h.ox[i]) + Math.abs(h.py[i] - h.oy[i]);
      if (h.grab) e += 100;
    }
    return e;
  };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (RM) { settle(260); }
    else { acc += dt; let n = 0; while (acc >= STEP && n < 8) { for (const h of halves) stepHalf(h, STEP, windFn); acc -= STEP; n++; } if (n === 8) acc = 0; }
    windFn = null;
    syncUI(draw());
    const e = energy();
    quiet = e > 0.6 ? 0 : quiet + 1;
    if (!RM && quiet < 20 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  const setOpen = (v, from) => {
    wantOpen = v;
    for (const h of halves) h.cord = leadFor(v ? 1 : 0)(h);
    btn.textContent = v ? "Close the curtain" : "Raise the curtain";
    btn.setAttribute("aria-pressed", String(v));
    if (RM) { for (const h of halves) place(h, v ? 1 : 0); settle(240); syncUI(draw()); return; }
    kick();
  };

  /* ---------- input ---------- */
  const local = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const nearest = (p) => {
    let best = null, bd = 34 * 34;
    for (const h of halves) for (let i = 0; i < COLS * ROWS; i++) {
      const dx = h.px[i] - p.x, dy = h.py[i] - p.y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = { h, i }; }
    }
    // inside the cloth (between wall and lead edge) counts too
    if (!best) for (const h of halves) {
      const lo = Math.min(wallX(h), h.lead), hi = Math.max(wallX(h), h.lead);
      if (p.x > lo && p.x < hi && p.y < floorY) {
        const r = clamp(Math.round((p.y - railY) / Lv), 1, ROWS - 1), c = clamp(Math.round(((p.x - wallX(h)) / (h.lead - wallX(h) || 1)) * (COLS - 1)), 0, COLS - 1);
        best = { h, i: r * COLS + c };
      }
    }
    return best;
  };
  let drag = null, hov = null;
  on(stage, "pointerdown", (e) => {
    if (e.button > 0) return;
    const p = local(e), n = nearest(p);
    if (!n) return;
    e.preventDefault();
    hit.focus({ preventScroll: true });
    drag = { id: e.pointerId, h: n.h, sx: p.x, x0: n.h.cord, vx: 0, t: performance.now(), lx: p.x, moved: 0 };
    n.h.grab = { i: n.i, x: p.x, y: p.y, cord: n.h.lead };
    drag.x0 = n.h.lead;
    try { stage.setPointerCapture(e.pointerId); } catch {}
    stage.classList.add("is-drag"); kick();
  });
  on(stage, "pointermove", (e) => {
    const p = local(e);
    if (drag && e.pointerId === drag.id) {
      const h = drag.h, now = performance.now(), dts = Math.max(0.004, (now - drag.t) / 1000);
      drag.vx = drag.vx * 0.6 + ((p.x - drag.lx) / dts) * 0.4; drag.lx = p.x; drag.t = now; drag.moved = Math.max(drag.moved, Math.abs(p.x - drag.sx));
      const lo = h.side < 0 ? 6 : W / 2 - 9, hi = h.side < 0 ? W / 2 + 9 : W - 6;
      h.grab.cord = clamp(drag.x0 + (p.x - drag.sx), lo, hi); h.grab.x = p.x; h.grab.y = p.y;
      kick(); return;
    }
    if (e.pointerType !== "mouse") return;
    const over = !!nearest(p);
    stage.classList.toggle("is-grab", over);
    // a breath of air from the moving hand
    if (hov) {
      const vx = p.x - hov.x, vy = p.y - hov.y, x0 = p.x, y0 = p.y;
      if (Math.abs(vx) + Math.abs(vy) > 1) { windFn = (x, y) => { const d2 = (x - x0) ** 2 + (y - y0) ** 2; return d2 < 3600 ? vx * 900 * (1 - d2 / 3600) : 0; }; kick(); }
    }
    hov = p;
  });
  on(stage, "pointerleave", () => { hov = null; stage.classList.remove("is-grab"); });
  const up = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const h = drag.h, o = openOf(h), tap = drag.moved < 4;
    try { stage.releasePointerCapture(drag.id); } catch {}
    h.grab = null; stage.classList.remove("is-drag");
    const fling = drag.vx * h.side;
    drag = null;
    if (tap) setOpen(!wantOpen);
    else setOpen(fling > 260 ? true : fling < -260 ? false : o > 0.42);
  };
  on(stage, "pointerup", up); on(stage, "pointercancel", up); on(stage, "lostpointercapture", up);
  on(btn, "click", () => setOpen(!wantOpen));
  on(hit, "keydown", (e) => {
    const cur = (openOf(halves[0]) + openOf(halves[1])) / 2;
    let o = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") o = cur + 0.15;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") o = cur - 0.15;
    else if (e.key === "Home") o = 0; else if (e.key === "End") o = 1;
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(!wantOpen); return; }
    if (o === null) return;
    e.preventDefault(); o = clamp(o, 0, 1);
    if (o >= 0.99) { setOpen(true); return; }
    if (o <= 0.01) { setOpen(false); return; }
    wantOpen = o > 0.72;
    for (const h of halves) h.cord = leadFor(o)(h);
    btn.textContent = wantOpen ? "Close the curtain" : "Raise the curtain"; btn.setAttribute("aria-pressed", String(wantOpen));
    if (RM) { for (const h of halves) place(h, o); settle(240); syncUI(draw()); } else kick();
  });

  /* ---------- layout + lifecycle ---------- */
  const layout = () => {
    const r = stage.getBoundingClientRect();
    if (!r.width) return;
    const keep = halves.map(openOf);
    const first = !W;
    W = stage.clientWidth; H = stage.clientHeight; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.ceil(W * dpr); canvas.height = Math.ceil(H * dpr);
    railY = 16; floorY = H - 4;
    Lh = (W / 2) / (COLS - 1) * FULL;
    Lv = (floorY - railY - 3) / (ROWS - 1);   // hem just kisses the floor (a puddle shoves the hem sideways)
    halves.forEach((h, k) => place(h, first ? (wantOpen ? 1 : 0) : keep[k]));
    settle(RM ? 240 : 90);
    syncUI(draw()); kick();
  };
  const ro = new ResizeObserver(layout); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  layout();

  return () => {
    alive = false;
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    if (drag) { try { stage.releasePointerCapture(drag.id); } catch {} }
    host.style.removeProperty("--cr-lights");
  };
}
