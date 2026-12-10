import { clamp, reduced } from "../../js/core.js";

// Tablecloth Pull — "Clear all" as the old party trick. Notifications are printed on the cloth; pinned items are
// dishes standing on it. The cloth is a 1D chain of rows (wave equation across its height, free ends) driven at the
// tab, so its trailing edge bows and ripples as it goes. Every dish obeys Coulomb friction: it rides the cloth while
// the acceleration needed stays under μs·g (static), otherwise slides with μk·g toward the cloth's speed; once the
// cloth edge passes under it, it is on bare wood (higher μ) and skids to a stop. So a fast whip leaves the dishes
// almost where they were (tiny skid) and a slow pull drags them along — off the table edge. Each dish is also a
// rocking body: its tilt is a damped spring driven by the acceleration of its base (the top lags), and the glass has
// a sloshing liquid surface on its own spring. Fast = clear notifications, keep pinned. Slow = everything goes.

const STEP = 1 / 240, ROWS = 14;
const G = 1, MU_S = 900, MU_K = 700, MU_T = 2200, MU_CLOTH = 1400;   // μ·g in px/s²

export default function mount(root) {
  const host = root.querySelector(".ma-tablecloth-pull");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const table = q("[data-tc-table]"), canvas = q("[data-tc-canvas]"), tab = q("[data-tc-tab]");
  const clearBtn = q("[data-tc-clear]"), layBtn = q("[data-tc-lay]"), readout = q("[data-tc-readout]"), live = q("[data-tc-live]");
  const notes = [...q("[data-tc-notes]").children], pinEls = [...q("[data-tc-pins]").children];
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0;
  let W = 0, H = 0, dpr = 1, cl = 14, cr = 0, ct = 14, cb = 0, ging = null, wood = null;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = t; }, 80); };

  const dx = new Float32Array(ROWS), dv = new Float32Array(ROWS), prevV = new Float32Array(ROWS);
  let grab = null, off = false, reported = false, auto = null;
  const dishes = pinEls.map((el, i) => ({ el, i, kind: el.dataset.kind, label: el.textContent.trim(), x: 0, y: 0, x0: 0, y0: 0, vx: 0, r: 40,
    tilt: 0, tv: 0, slosh: 0, sv: 0, on: true, fall: -1, lastA: 0 }));
  const notePos = [];

  const rowAt = (y) => clamp(((y - ct) / (cb - ct)) * (ROWS - 1), 0, ROWS - 1);
  const sampleRow = (arr, y) => { const r = rowAt(y), i = Math.floor(r), f = r - i; return arr[i] * (1 - f) + arr[Math.min(ROWS - 1, i + 1)] * f; };

  /* ---------- physics ---------- */
  const step = (h) => {
    const mid = Math.round((ROWS - 1) / 2);
    for (let r = 0; r < ROWS; r++) prevV[r] = dv[r];
    // cloth chain: tension between rows + sliding friction on the table; the tab row is kinematic while held
    const k = 900;
    for (let r = 0; r < ROWS; r++) {
      if ((grab || auto) && r === mid) continue;
      const up = r > 0 ? dx[r - 1] : dx[r], dn = r < ROWS - 1 ? dx[r + 1] : dx[r];
      let a = k * (up + dn - 2 * dx[r]) - 4 * dv[r];
      if (Math.abs(dv[r]) > 1) a -= Math.sign(dv[r]) * MU_CLOTH; else if (Math.abs(a) < MU_CLOTH) { a = 0; dv[r] = 0; }
      dv[r] += a * h;
    }
    if (grab) { const nx = Math.max(0, grab.x); dv[mid] = (nx - dx[mid]) / h * 0.5 + dv[mid] * 0.5; dx[mid] = nx; }
    // the whip: a hand that keeps hauling at speed until the cloth is off
    if (auto) { auto.t += h; const nx = dx[mid] + auto.v * h; dv[mid] = auto.v; dx[mid] = nx; }
    for (let r = 0; r < ROWS; r++) { if (!((grab || auto) && r === mid)) dx[r] += dv[r] * h; if (dx[r] < 0) { dx[r] = 0; dv[r] = Math.max(0, dv[r]); } }

    // dishes
    for (const d of dishes) {
      if (d.fall >= 0) { d.fall += h; d.vx *= 0.995; d.x += d.vx * h; continue; }
      const edge = cl + sampleRow(dx, d.y), vc = sampleRow(dv, d.y);
      d.on = d.x > edge + d.r * 0.15 && d.x < cr + sampleRow(dx, d.y);
      const v0 = d.vx;
      if (d.on) {
        const rel = d.vx - vc, ac = (vc - sampleRow(prevV, d.y)) / h;
        if (Math.abs(rel) < 2 && Math.abs(ac) <= MU_S) d.vx = vc;
        else d.vx -= Math.sign(rel) * Math.min(Math.abs(rel), MU_K * h);
      } else if (Math.abs(d.vx) > 0) {
        d.vx -= Math.sign(d.vx) * Math.min(Math.abs(d.vx), MU_T * h);
      }
      d.x += d.vx * h;
      const a = (d.vx - v0) / h;
      // rocking: base acceleration drives the tilt; the glass is taller (more lever, slower)
      const tall = d.kind === "glass" ? 1.8 : 1, kt = d.kind === "glass" ? 260 : 520;
      d.tv += (-kt * d.tilt - 2 * 0.16 * Math.sqrt(kt) * d.tv - a * 0.0009 * tall) * h; d.tilt = clamp(d.tilt + d.tv * h, -0.5, 0.5);
      if (d.kind === "glass") { const ks = 140; d.sv += (-ks * d.slosh - 2 * 0.1 * Math.sqrt(ks) * d.sv - a * 0.0016) * h; d.slosh = clamp(d.slosh + d.sv * h, -1, 1); }
      if (d.x - d.r * 0.2 > W - 6) { d.fall = 0; d.vx = Math.max(d.vx, 60); }
    }
    // the cloth is gone once every row has left the table
    if (!off) { let mn = Infinity; for (let r = 0; r < ROWS; r++) mn = Math.min(mn, dx[r]); if (cl + mn > W + 4) { off = true; } }
  };

  /* ---------- render ---------- */
  const mkPattern = (fn, s) => { const c = document.createElement("canvas"); c.width = c.height = s; fn(c.getContext("2d"), s); return ctx.createPattern(c, "repeat"); };
  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = wood; ctx.fillRect(0, 0, W, H);
    { const lg = ctx.createRadialGradient(W * 0.4, H * 0.3, 10, W * 0.5, H * 0.5, Math.max(W, H)); lg.addColorStop(0, "rgba(255,220,170,.10)"); lg.addColorStop(1, "rgba(0,0,0,.3)"); ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H); }
    // cloth bands
    if (!off) {
      const rowY = (r) => ct + (r / (ROWS - 1)) * (cb - ct);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cl + dx[0], ct); for (let r = 1; r < ROWS; r++) ctx.lineTo(cl + dx[r], rowY(r));
      ctx.lineTo(cr + dx[ROWS - 1], cb); for (let r = ROWS - 2; r >= 0; r--) ctx.lineTo(cr + dx[r], rowY(r));
      ctx.closePath();
      ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
      ctx.fillStyle = "#efeadf"; ctx.fill(); ctx.shadowColor = "transparent";
      ctx.clip();
      // pattern rides with the cloth: per band translate
      for (let r = 0; r < ROWS - 1; r++) {
        const y0 = rowY(r), y1 = rowY(r + 1), m = (dx[r] + dx[r + 1]) / 2;
        ctx.save(); ctx.beginPath(); ctx.rect(0, y0 - 0.5, W * 3, y1 - y0 + 1); ctx.clip(); ctx.translate(cl + m, 0); ctx.fillStyle = ging; ctx.fillRect(-cl - m, y0 - 1, W * 3, y1 - y0 + 2);
        // shear shading where rows differ (folds)
        const sh = clamp((dx[r + 1] - dx[r]) * 0.01, -0.25, 0.25);
        if (Math.abs(sh) > 0.01) { ctx.fillStyle = sh > 0 ? `rgba(0,0,0,${sh})` : `rgba(255,255,255,${-sh})`; ctx.fillRect(-cl - m, y0 - 1, W * 3, y1 - y0 + 2); }
        ctx.restore();
      }
      ctx.restore();
      // hem stitching on the trailing edge
      ctx.setLineDash([4, 3]); ctx.strokeStyle = "rgba(23,23,20,.35)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cl + dx[0] + 6, ct + 6); for (let r = 1; r < ROWS; r++) ctx.lineTo(cl + dx[r] + 6, rowY(r) + (r === ROWS - 1 ? -6 : 0)); ctx.stroke(); ctx.setLineDash([]);
      // lime tab at the leading hem
      const mid = Math.round((ROWS - 1) / 2), tx = cr + dx[mid], ty = rowY(mid);
      ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.roundRect(tx - 18, ty - 26, 26, 52, 6); ctx.fill();
      ctx.fillStyle = "rgba(23,23,20,.25)"; for (let k = -1; k <= 1; k++) ctx.fillRect(tx - 10, ty + k * 7 - 0.5, 10, 1);
      tab.style.transform = `translate(${(tx - 10).toFixed(1)}px, ${ty.toFixed(1)}px)`;
    }
    // dishes: shadow, then body
    for (const d of dishes) {
      const fz = d.fall >= 0 ? clamp(d.fall / 0.35, 0, 1) : 0;
      const s = 1 - 0.35 * fz, al = 1 - fz;
      if (al <= 0) { d.el.style.opacity = "0"; continue; }
      ctx.globalAlpha = al;
      const tlt = d.tilt, sx = 1 - Math.abs(tlt) * 0.6;
      ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(d.x + 4 + tlt * d.r * 0.8, d.y + 6, d.r * s * (1 + Math.abs(tlt) * 0.3), d.r * s * 0.96, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(d.x - tlt * d.r * 0.25, d.y + fz * 30); ctx.scale(sx * s, s);
      if (d.kind === "plate") {
        const g = ctx.createRadialGradient(-d.r * 0.3, -d.r * 0.35, d.r * 0.1, 0, 0, d.r);
        g.addColorStop(0, "#ffffff"); g.addColorStop(0.7, "#ece9e1"); g.addColorStop(1, "#c9c5b9");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, d.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,.12)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, d.r * 0.66, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "#171714"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, 0, d.r * 0.9, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, d.r * 0.8, Math.PI * 1.05 + tlt, Math.PI * 1.45 + tlt); ctx.stroke();
      } else {
        // glass from above: rim, liquid with a sloshing surface, highlight
        ctx.fillStyle = "rgba(220,235,240,.35)"; ctx.beginPath(); ctx.arc(0, 0, d.r, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.arc(0, 0, d.r * 0.86, 0, Math.PI * 2); ctx.clip();
        const lg = ctx.createLinearGradient(-d.r, 0, d.r, 0); lg.addColorStop(0, "rgba(208,255,65,.55)"); lg.addColorStop(1, "rgba(160,210,30,.75)");
        ctx.fillStyle = lg; ctx.beginPath(); ctx.ellipse(d.slosh * d.r * 0.45, 0, d.r * (0.86 - Math.abs(d.slosh) * 0.15), d.r * 0.86, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(d.slosh * d.r * 0.45, 0, d.r * 0.5, -0.6, 0.6); ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, d.r, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, d.r - 2, 0.2, 2.6); ctx.stroke();
      }
      ctx.restore(); ctx.globalAlpha = 1;
      d.el.style.opacity = String(al);
      d.el.style.transform = `translate(-50%, -50%) translate(${(d.x - tlt * d.r * 0.25).toFixed(1)}px, ${(d.y + (d.kind === "glass" ? d.r + 12 : 0) + fz * 30).toFixed(1)}px) rotate(${(tlt * 20).toFixed(2)}deg) scale(${s.toFixed(3)})`;
    }
    // notes ride their row of cloth
    notes.forEach((el, i) => { const p = notePos[i]; if (!p) return; const m = sampleRow(dx, p.y + 12); el.style.transform = `translate(${(p.x + m).toFixed(1)}px, ${p.y.toFixed(1)}px)`; el.style.visibility = off ? "hidden" : ""; });
  };

  const syncUI = () => {
    const kept = dishes.filter((d) => d.fall < 0).length;
    readout.textContent = off ? `cleared · ${kept} pinned kept` : `${notes.length} notifications · ${kept} pinned`;
    tab.hidden = off; host.classList.toggle("is-off", off);
    clearBtn.disabled = off; layBtn.disabled = !(off || dx.some((v) => v > 2) || kept < dishes.length);
    if (off && !reported && dishes.every((d) => d.fall >= 0 || Math.abs(d.vx) < 1)) {
      reported = true;
      const lost = dishes.filter((d) => d.fall >= 0).map((d) => d.label);
      say(lost.length === 0 ? `Cleared ${notes.length} notifications. All ${dishes.length} pinned items stayed.` : lost.length === dishes.length ? `Cleared everything, pinned items too. Lay the table to undo.` : `Cleared ${notes.length} notifications. Lost ${lost.join(", ")} off the edge. Lay the table to undo.`);
      host.dispatchEvent(new CustomEvent("tc:clear", { bubbles: true, detail: { kept: dishes.filter((d) => d.fall < 0).map((d) => d.label), lost } }));
    }
  };

  /* ---------- loop ---------- */
  const energy = () => { let e = (grab || auto ? 100 : 0); for (let r = 0; r < ROWS; r++) e += Math.abs(dv[r]) * 0.1; for (const d of dishes) e += Math.abs(d.vx) + Math.abs(d.tv) * 20 + Math.abs(d.tilt) * 100 + Math.abs(d.sv) * 20 + Math.abs(d.slosh) * 50 + (d.fall >= 0 && d.fall < 0.4 ? 100 : 0); return e; };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt; let n = 0; while (acc >= STEP && n < 16) { step(STEP); acc -= STEP; n++; } if (n === 16) acc = 0;
    if (auto && (off || auto.t > 3)) auto = null;
    if (RM) for (const d of dishes) { d.tilt = d.tv = d.slosh = d.sv = 0; }
    draw(); syncUI();
    quiet = energy() > 0.3 ? 0 : quiet + 1;
    if (quiet < 8 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  const whip = () => {
    if (off) return;
    if (RM) { // calm: the cloth is simply gone, the dishes stay
      for (let r = 0; r < ROWS; r++) { dx[r] = W * 2; dv[r] = 0; } off = true; draw(); syncUI(); kick(); return;
    }
    auto = { t: 0, v: 2600 }; kick();
  };
  const lay = () => {
    dx.fill(0); dv.fill(0); off = false; reported = false; auto = null;
    for (const d of dishes) { d.x = d.x0; d.y = d.y0; d.vx = 0; d.fall = -1; d.tilt = 0; d.tv = RM ? 0 : (d.i % 2 ? 2 : -2); d.slosh = 0; d.sv = 0; d.el.style.opacity = ""; }
    say("Table laid again. Everything is back."); draw(); syncUI(); kick();
  };
  on(clearBtn, "click", whip);
  on(layBtn, "click", lay);

  /* ---------- input ---------- */
  const local = (e) => table.getBoundingClientRect();
  let drag = null;
  on(tab, "pointerdown", (e) => {
    if (e.button > 0 || off) return;
    e.preventDefault(); tab.focus({ preventScroll: true, focusVisible: false });
    const mid = Math.round((ROWS - 1) / 2);
    drag = { id: e.pointerId, sx: e.clientX, x0: dx[mid], vx: 0, lx: e.clientX, t: performance.now() }; grab = { x: dx[mid] };
    try { tab.setPointerCapture(e.pointerId); } catch {}
    tab.classList.add("is-drag"); kick();
  });
  on(tab, "pointermove", (e) => { if (!drag || e.pointerId !== drag.id) return; const now = performance.now(), dts = Math.max(0.004, (now - drag.t) / 1000); drag.vx = drag.vx * 0.5 + ((e.clientX - drag.lx) / dts) * 0.5; drag.lx = e.clientX; drag.t = now; grab.x = drag.x0 + (e.clientX - drag.sx); if (RM) { for (let r = 0; r < ROWS; r++) dx[r] = Math.max(0, grab.x); } kick(); });
  const up = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    try { tab.releasePointerCapture(drag.id); } catch {}
    const fling = performance.now() - drag.t < 80 ? drag.vx : 0;
    drag = null; grab = null; tab.classList.remove("is-drag");
    if (fling > 900 && !off) auto = { t: 0, v: Math.min(4200, fling) };   // the throw carries through
    kick();
  };
  on(tab, "pointerup", up); on(tab, "pointercancel", up); on(tab, "lostpointercapture", up);
  on(tab, "keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); whip(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); for (let r = 0; r < ROWS; r++) dv[r] = Math.max(dv[r], 260); kick(); }   // a slow tug
  });

  /* ---------- layout + lifecycle ---------- */
  const layout = () => {
    if (!table.getBoundingClientRect().width) return;
    W = table.clientWidth; H = table.clientHeight; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.ceil(W * dpr); canvas.height = Math.ceil(H * dpr);
    cl = 14; ct = 14; cb = H - 14; cr = W - 26;
    if (!ging) {
      ging = mkPattern((x, s) => { x.fillStyle = "#efeadf"; x.fillRect(0, 0, s, s); x.fillStyle = "rgba(23,23,20,.13)"; x.fillRect(0, 0, s / 2, s); x.fillRect(0, 0, s, s / 2); x.fillStyle = "rgba(23,23,20,.07)"; x.fillRect(0, 0, s / 2, s / 2);
        for (let k = 0; k < 60; k++) { x.fillStyle = "rgba(255,255,255,.25)"; x.fillRect(Math.random() * s, Math.random() * s, 2, 1); } }, 28);
      wood = mkPattern((x, s) => { const g = x.createLinearGradient(0, 0, 0, s); g.addColorStop(0, "#4a3826"); g.addColorStop(1, "#3a2b1c"); x.fillStyle = g; x.fillRect(0, 0, s, s);
        for (let k = 0; k < 90; k++) { x.strokeStyle = `rgba(${k % 2 ? "20,12,4" : "120,90,60"},${0.08 + Math.random() * 0.1})`; x.lineWidth = 1; x.beginPath(); const y = Math.random() * s; x.moveTo(0, y); x.bezierCurveTo(s / 3, y + 3, (2 * s) / 3, y - 3, s, y); x.stroke(); } }, 256);
    }
    const small = W < 520;
    notes.forEach((el, i) => { notePos[i] = small ? { x: 28, y: 28 + i * 32 } : { x: 32, y: 36 + i * 50 }; });
    const R = small ? 34 : 46;
    const spots = small ? [[0.2, 0.8, R], [0.52, 0.74, 22], [0.8, 0.82, R * 0.9]] : [[0.6, 0.32, R], [0.76, 0.62, 26], [0.86, 0.3, R * 0.85]];
    dishes.forEach((d, i) => { const [fx, fy, r] = spots[i] || spots[0]; d.r = r; d.x0 = W * fx; d.y0 = H * fy; if (d.fall < 0 && !off && !dx.some((v) => v > 0)) { d.x = d.x0; d.y = d.y0; } else d.y = d.y0; });
    draw(); syncUI();
  };
  const ro = new ResizeObserver(layout); ro.observe(table);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  layout();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0; clearTimeout(liveT);
    if (drag) { try { tab.releasePointerCapture(drag.id); } catch {} }
  };
}
