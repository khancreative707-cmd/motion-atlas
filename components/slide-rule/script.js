import { clamp, reduced } from "../../js/core.js";

// Slide Rule — a quick multiply on true log scales. Positions are logarithms: the slide offset s = log a, the cursor
// c = log a + log b, and D under the hairline is 10^c = a·b. Slide and cursor are masses on felt: while dragged they
// chase the hand through a stiff, near-critical spring (a hair of lag), and on release they coast on their own
// velocity against heavy friction (FELT) and stop dead — no snapping, slide rules don't snap. The cursor glass is a
// lens: the scales under it are redrawn magnified. Scales are painted once per size into offscreen canvases.

const FELT = 10, LENS = 1.5, K = 1100, ZETA = 0.92, STEP = 1 / 120;
const fmt3 = (v) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
const grad = (v) => (v < 2 ? 0.01 : v < 4 ? 0.02 : 0.05);

export default function mount(root) {
  const host = root.querySelector(".ma-slide-rule");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const wrap = q("[data-sr-wrap]"), canvas = q(".sr-canvas"), hSlide = q("[data-sr-hslide]"), hCursor = q("[data-sr-hcursor]");
  const aEl = q("[data-sr-a]"), bEl = q("[data-sr-b]"), pEl = q("[data-sr-p]"), readout = q("[data-sr-readout]"), live = q("[data-sr-live]");
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  if (!ctx) return () => {};

  const a0 = clamp(parseFloat(host.dataset.a) || 2.4, 1, 9.99), b0 = clamp(parseFloat(host.dataset.b) || 3.15, 1, 9.99);
  // state in units of the scale length L (1 = one decade of C/D)
  let s = Math.log10(a0), sv = 0, sT = s;
  let c = Math.log10(a0 * b0); if (c > 1) c -= 1; let cv = 0, cT = c;
  let drag = null, raf = 0, last = 0, acc = 0, visible = true, quiet = 0, lastSaid = "", alive = true;
  let W = 0, H = 0, dpr = 1, g = 1, pad = 30, L = 300, cw = 56;
  let stockC = null, slideC = null, Y = {};
  const mono = getComputedStyle(host).getPropertyValue("--ma-font-mono").trim() || "ui-monospace, monospace";
  const serif = getComputedStyle(host).getPropertyValue("--ma-font-serif").trim() || "Georgia, serif";

  /* ---------- painting the scales (once per size) ---------- */
  const ticks = (cx, x0, len, decades, yEdge, dir) => {
    const Ld = len / decades;
    cx.strokeStyle = "#171714"; cx.fillStyle = "#171714"; cx.lineCap = "butt";
    cx.textAlign = "center"; cx.textBaseline = dir > 0 ? "top" : "alphabetic";
    for (let d = 0; d < decades; d++) {
      for (const [lo, hi] of [[1, 2], [2, 4], [4, 10]]) {
        let st = 1;
        for (const cand of [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1]) { if (Ld * (Math.log10(hi) - Math.log10(hi - cand)) >= 2.4 * g) { st = cand; break; } }
        const n = Math.round((hi - lo) / st);
        for (let i = 0; i <= n; i++) {
          const v = lo + i * st;
          if (i === n && hi !== 10) continue;
          const x = x0 + Ld * (d + Math.log10(v));
          const r = Math.round(v * 100);
          const isInt = r % 100 === 0, isHalf = r % 50 === 0, isTenth = r % 10 === 0;
          const tl = (isInt ? 15 : isHalf ? 10 : isTenth ? 7.5 : 4.5) * g;
          cx.lineWidth = (isInt ? 1.25 : 0.8);
          cx.beginPath(); cx.moveTo(x, yEdge); cx.lineTo(x, yEdge + dir * tl); cx.stroke();
          if (isInt && !(v === 10 && d < decades - 1) && (Ld > 330 || [1, 2, 3, 5, 10].includes(v) || (Ld > 190 && v !== 7 && v !== 9))) {
            cx.font = `${v === 1 || v === 10 ? 600 : 500} ${Math.round(10.5 * g)}px ${mono}`; cx.fillText(v === 10 ? "1" : String(v), x, yEdge + dir * (tl + 3 * g));
          } else if (isHalf && !isInt && Ld > 260 && v < 4) {
            cx.font = `500 ${Math.round(8 * g)}px ${mono}`; cx.globalAlpha = .6; cx.fillText(String(v), x, yEdge + dir * (tl + 2.5 * g)); cx.globalAlpha = 1;
          }
        }
      }
    }
  };
  const letter = (cx, t, sub, y) => {
    cx.fillStyle = "#171714"; cx.textAlign = "left"; cx.textBaseline = "middle";
    cx.font = `italic 600 ${Math.round(14 * g)}px ${serif}`; cx.fillText(t, 9 * g, y);
    cx.textAlign = "right"; cx.font = `500 ${Math.round(9 * g)}px ${mono}`; cx.globalAlpha = .55; cx.fillText(sub, W - 8 * g, y); cx.globalAlpha = 1;
  };
  const paint = () => {
    const hr = Math.min(2.25, dpr * LENS);   // painted sharper than the screen so the lens stays crisp
    const mk = (w, h) => { const el = document.createElement("canvas"); el.width = Math.round(w * hr); el.height = Math.round(h * hr); const c2 = el.getContext("2d"); c2.scale(hr, hr); return [el, c2]; };
    // stock
    let sc; [stockC, sc] = mk(W, H);
    const body = sc.createLinearGradient(0, 0, 0, H); body.addColorStop(0, "#efe9d8"); body.addColorStop(.5, "#f7f3e8"); body.addColorStop(1, "#e4dcc6");
    sc.fillStyle = body; rr(sc, 0, Y.top, W, Y.bot - Y.top, 8 * g); sc.fill();
    const gv = sc.createLinearGradient(0, Y.s0, 0, Y.s1); gv.addColorStop(0, "#0d0d0c"); gv.addColorStop(.25, "#26251f"); gv.addColorStop(1, "#1b1a17");
    sc.fillStyle = gv; sc.fillRect(0, Y.s0 - 1, W, Y.s1 - Y.s0 + 2);                     // the groove
    sc.fillStyle = "oklch(0 0 0 / .08)"; sc.fillRect(0, Y.top, W, 2 * g);
    ticks(sc, pad, L, 2, Y.s0 - 2, -1); letter(sc, "A", "x²", Y.top + 15 * g);
    ticks(sc, pad, L, 1, Y.s1 + 2, 1); letter(sc, "D", "x", Y.bot - 15 * g);
    // slide (same length as the stock; it slides out of it)
    let lc; const sh = Y.s1 - Y.s0;
    [slideC, lc] = mk(W, sh);
    const sb = lc.createLinearGradient(0, 0, 0, sh); sb.addColorStop(0, "#fbf8ef"); sb.addColorStop(1, "#ece6d3");
    lc.fillStyle = sb; lc.fillRect(0, 0, W, sh);
    lc.fillStyle = "oklch(0 0 0 / .12)"; lc.fillRect(0, 0, W, 1); lc.fillRect(0, sh - 1, W, 1);
    ticks(lc, pad, L, 2, 1, 1); letter(lc, "B", "x²", 17 * g);
    ticks(lc, pad, L, 1, sh - 1, -1); letter(lc, "C", "x", sh - 17 * g);
  };
  function rr(cx, x, y, w, h, r) { cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }

  const layout = () => {
    const r = wrap.getBoundingClientRect();
    if (!r.width) return;
    W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1); g = H / 216;
    pad = W < 520 ? 24 : 34; L = W - 2 * pad; cw = W < 520 ? 52 : 60;
    Y = { top: 10 * g, s0: 78 * g, s1: 140 * g, bot: 206 * g };
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    hSlide.style.top = Y.s0 + "px"; hSlide.style.height = Y.s1 - Y.s0 + "px";
    paint(); draw(); if (lastSaid) text(); else announce(true);
  };

  /* ---------- per frame: three drawImage calls + the glass ---------- */
  const scene = (cx) => {
    cx.drawImage(stockC, 0, 0, W, H);
    cx.save(); cx.beginPath(); cx.rect(0, Y.s0, W, Y.s1 - Y.s0); cx.clip();
    cx.drawImage(slideC, s * L, Y.s0, W, Y.s1 - Y.s0);
    // the slide's shadow on the groove where it has left the stock
    cx.restore();
  };
  const draw = () => {
    if (!stockC) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    scene(ctx);
    const x = pad + c * L, gx = x - cw / 2;
    // lens
    ctx.save(); ctx.beginPath(); ctx.rect(gx + 3, Y.top + 2, cw - 6, Y.bot - Y.top - 4); ctx.clip();
    ctx.translate(x, (Y.s0 + Y.s1) / 2); ctx.scale(LENS, LENS); ctx.translate(-x, -(Y.s0 + Y.s1) / 2);
    scene(ctx);
    ctx.restore();
    // glass + frame
    const gl = ctx.createLinearGradient(gx, 0, gx + cw, 0);
    gl.addColorStop(0, "oklch(1 0 0 / .28)"); gl.addColorStop(.18, "oklch(1 0 0 / .05)"); gl.addColorStop(.8, "oklch(1 0 0 / .02)"); gl.addColorStop(1, "oklch(1 0 0 / .2)");
    ctx.fillStyle = gl; ctx.fillRect(gx, Y.top, cw, Y.bot - Y.top);
    ctx.strokeStyle = "oklch(0.2 0 0 / .35)"; ctx.lineWidth = 1; ctx.strokeRect(gx + .5, Y.top + .5, cw - 1, Y.bot - Y.top - 1);
    ctx.fillStyle = "#1d1d1a"; rr(ctx, gx - 2, 0, cw + 4, Y.top + 4, 4 * g); ctx.fill(); rr(ctx, gx - 2, Y.bot - 4, cw + 4, H - Y.bot + 4, 4 * g); ctx.fill();
    ctx.fillStyle = "#d0ff41"; rr(ctx, x - 9 * g, 2.5 * g, 18 * g, 4 * g, 2 * g); ctx.fill();
    ctx.strokeStyle = "#171714"; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(Math.round(x) + .5, Y.top); ctx.lineTo(Math.round(x) + .5, Y.bot); ctx.stroke();
    hCursor.style.left = x + "px";
  };

  /* ---------- readings ---------- */
  const read = () => {
    const a = Math.pow(10, s >= 0 ? s : s + 1);
    const u = c - s;                                           // C under the hairline (left index)
    let b = null;
    if (u >= -0.0005 && u <= 1.0005) b = Math.pow(10, clamp(u, 0, 1));
    else if (u + 1 >= 0 && u + 1 <= 1.0005 && s > 0) b = Math.pow(10, u + 1);       // reading through the right index
    else if (u - 1 >= 0 && u - 1 <= 1 && s < 0) b = Math.pow(10, u - 1);
    return { a, b, p: b === null ? null : a * b };
  };
  const announce = (quietly) => {
    const msg = text(); const { a, b, p } = read();
    if (msg === lastSaid) return;
    lastSaid = msg;
    if (live && !quietly) live.textContent = msg;
    host.dispatchEvent(new CustomEvent("sr:change", { bubbles: true, detail: { a, b, product: p } }));
  };
  const text = () => {
    const { a, b, p } = read();
    const as = fmt3(a), bs = b === null ? "—" : fmt3(b), ps = p === null ? "—" : fmt3(p);
    if (aEl.textContent !== as) aEl.textContent = as;
    if (bEl.textContent !== bs) bEl.textContent = bs;
    if (pEl.textContent !== ps) pEl.textContent = ps;
    if (readout) readout.textContent = b === null ? "off the slide · try the other index" : `log ${as} + log ${bs}`;
    hSlide.setAttribute("aria-valuenow", as); hSlide.setAttribute("aria-valuetext", `slide set to ${as}`);
    hCursor.setAttribute("aria-valuenow", b === null ? "0" : bs); hCursor.setAttribute("aria-valuetext", b === null ? "cursor is off the slide" : `cursor on ${bs}, reads ${ps}`);
    return b === null ? "Cursor is off the slide." : `${as} times ${bs} is about ${ps}.`;
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    const w = 2 * ZETA * Math.sqrt(K);
    for (const k of ["s", "c"]) {
      let x = k === "s" ? s : c, v = k === "s" ? sv : cv; const T = k === "s" ? sT : cT;
      if (RM) { if (T !== null) x = T; v = 0; }
      else if (T !== null) { v += (K * (T - x) - w * v) * h; }
      else v *= Math.exp(-FELT * h);
      x += v * h;
      const lo = k === "s" ? -1 : 0, hi = 1;
      if (x < lo) { x = lo; v = 0; } if (x > hi) { x = hi; v = 0; }
      if (k === "s") { s = x; sv = v; } else { c = x; cv = v; }
    }
  };
  const settled = () => !drag && Math.abs(sv) < 0.002 && Math.abs(cv) < 0.002 && (sT === null || Math.abs(sT - s) < 1e-4) && (cT === null || Math.abs(cT - c) < 1e-4);

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    draw(); text();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 3) { sv = cv = 0; if (sT !== null) s = sT; if (cT !== null) c = cT; draw(); announce(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  /* ---------- pointer ---------- */
  on(wrap, "pointerdown", (e) => {
    if (e.button > 0 || !L) return;
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const cx = pad + c * L;
    let what;
    if (Math.abs(x - cx) <= cw / 2) what = "c";
    else if (y >= Y.s0 && y <= Y.s1) what = "s";
    else { what = "c"; cT = clamp((x - pad) / L, 0, 1); }
    (what === "s" ? hSlide : hCursor).focus({ preventScroll: true }); host.classList.remove("is-kbd");
    drag = { id: e.pointerId, what, x0: e.clientX, base: what === "s" ? s : (cT ?? c) };
    if (what === "s") sT = s; else if (cT === null) cT = c;
    try { wrap.setPointerCapture(e.pointerId); } catch {}
    (what === "s" ? hSlide : hCursor).classList.add("is-drag");
    e.preventDefault();
    kick();
  });
  on(wrap, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const t = drag.base + (e.clientX - drag.x0) / L;
    if (drag.what === "s") sT = clamp(t, -1, 1); else cT = clamp(t, 0, 1);
    kick();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    try { wrap.releasePointerCapture(drag.id); } catch {}
    hSlide.classList.remove("is-drag"); hCursor.classList.remove("is-drag");
    if (drag.what === "s") sT = null; else cT = null;          // let go: coast on felt
    if (RM) { sv = cv = 0; }
    drag = null;
    kick();
  };
  on(wrap, "pointerup", release); on(wrap, "pointercancel", release); on(wrap, "lostpointercapture", release);

  /* ---------- keyboard ---------- */
  const keyStep = (e, which) => {
    let dir = 0;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") dir = 1; else if (e.key === "ArrowLeft" || e.key === "ArrowDown") dir = -1;
    const mult = e.shiftKey ? 10 : 1;
    if (which === "s") {
      const base = sT ?? s;
      if (e.key === "Home") sT = 0; else if (e.key === "End") sT = 1; else if (!dir) return false;
      else { const side = base < 0 ? -1 : 0; const a = Math.pow(10, base - side); const na = clamp(Math.round((a + dir * grad(a) * mult) / grad(a)) * grad(a), 1, 9.99); sT = Math.log10(na) + side; }
    } else {
      const base = cT ?? c;
      if (e.key === "Home") cT = clamp(sT ?? s, 0, 1); else if (e.key === "End") cT = clamp((sT ?? s) + 1, 0, 1); else if (!dir) return false;
      else {
        const sv0 = sT ?? s; let u = base - sv0; if (u < 0) u += 1; if (u > 1) u -= 1;
        const b = Math.pow(10, u), nb = clamp(Math.round((b + dir * grad(b) * mult) / grad(b)) * grad(b), 1, 10);
        let nc = sv0 + Math.log10(nb); if (nc > 1) nc -= 1; if (nc < 0) nc += 1;
        cT = clamp(nc, 0, 1);
      }
    }
    e.preventDefault(); host.classList.add("is-kbd"); kick(); return true;
  };
  on(hSlide, "keydown", (e) => keyStep(e, "s"));
  on(hCursor, "keydown", (e) => keyStep(e, "c"));

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(() => { layout(); });
  ro.observe(wrap);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });
  const fontsReady = document.fonts && document.fonts.ready;
  if (fontsReady) fontsReady.then(() => { if (alive && stockC) { paint(); draw(); } });

  layout();
  sT = null; cT = null;

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    stockC = slideC = null; alive = false;
    drag = null;
  };
}
