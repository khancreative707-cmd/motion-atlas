import { clamp, reduced } from "../../js/core.js";

// Breath Fog — a window you breathe on. Holding exhales warm, wet air onto the cold pane: condensation deposits as a
// Gaussian plume whose radius grows with the length of the breath, the film diffuses a little and evaporates
// thinnest-first (rate rises as the film thins), so the fog shrinks from its edges inward. Water on an oily trace wets
// into a clear film instead of scattering droplets, which is why an old fingertip message shows up only in fog: the
// recovery code is such a trace. Writing in the fog wipes it and leaves new oil, so your note reappears next breath.

const CODE = "ATLAS-0144";

export default function mount(root) {
  const host = root.querySelector(".ma-breath-fog");
  if (!host) return () => {};
  const pane = host.querySelector("[data-bf-pane]"), cv = host.querySelector("[data-bf-canvas]"), img = host.querySelector("[data-bf-img]");
  const btn = host.querySelector("[data-bf-breathe]"), readout = host.querySelector("[data-bf-readout]"), stateEl = host.querySelector("[data-bf-state]"), live = host.querySelector("[data-bf-live]");
  img.src = new URL("../../assets/img/night-sm.webp", import.meta.url).href;
  const RM = reduced();
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const g = cv.getContext("2d");
  const look = document.createElement("canvas"), lg = look.getContext("2d");
  const mask = document.createElement("canvas"), mg = mask.getContext("2d");
  const oil = document.createElement("canvas"), og = oil.getContext("2d");   // fingertip oil at full resolution: crisp letters
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 400, H = 320, dpr = 1, GX = small ? 96 : 128, GY = 100;
  let F = new Float32Array(1), F2 = new Float32Array(1), mimg = null;
  let breath = null, wipe = null, raf = 0, last = 0, visible = true, revealed = false, codeBox = { x0: 0, y0: 0, x1: 1, y1: 1 }, rmTimer = 0;

  const bakeOil = () => {
    // the old fingertip message: draw the code into a tiny canvas and read it back as an oil mask
    const x = og; const sc = oil.width / GX;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, oil.width, oil.height);
    const fsz = Math.round(GX * 0.13 * sc);
    x.translate(oil.width * 0.5, oil.height * 0.56); x.rotate(-0.06);
    x.font = `italic 600 ${fsz}px Fraunces, Georgia, serif`; x.textAlign = "center"; x.textBaseline = "middle";
    x.lineJoin = "round"; x.lineWidth = Math.max(1, fsz * 0.06); x.strokeStyle = "#fff"; x.fillStyle = "#fff";
    x.fillText(CODE, 0, 0); x.strokeText(CODE, 0, 0);
    x.font = `500 ${Math.round(fsz * 0.42)}px "Geist Mono", monospace`; x.fillText("recovery", -oil.width * 0.16, -fsz * 0.95);
    x.setTransform(1, 0, 0, 1, 0, 0);
    codeBox = { x0: GX * 0.14, x1: GX * 0.86, y0: GY * 0.48, y1: GY * 0.64 };
  };
  const bakeLook = () => {
    look.width = cv.width; look.height = cv.height;
    lg.setTransform(1, 0, 0, 1, 0, 0);
    // cheap, portable blur: the photo squashed to a few dozen pixels and stretched back up
    const t = document.createElement("canvas"); t.width = 36; t.height = Math.max(8, Math.round((36 * H) / W)); const tg = t.getContext("2d");
    if (img.complete && img.naturalWidth) {
      const s = Math.max(t.width / img.naturalWidth, t.height / img.naturalHeight), iw = img.naturalWidth * s, ih = img.naturalHeight * s;
      tg.drawImage(img, (t.width - iw) / 2, (t.height - ih) / 2, iw, ih);
    } else { tg.fillStyle = "#3a4048"; tg.fillRect(0, 0, t.width, t.height); }
    lg.imageSmoothingEnabled = true; lg.drawImage(t, 0, 0, look.width, look.height);
    lg.fillStyle = "rgba(214,220,226,.42)"; lg.fillRect(0, 0, look.width, look.height);     // scattering veil
    // condensation droplets: many tiny lenses, brighter on top, dark rim below
    const n = small ? 1400 : 2600, sc = look.width / W;
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const x = rnd() * look.width, y = rnd() * look.height, r = (0.5 + rnd() * rnd() * 2.4) * sc;
      lg.fillStyle = "rgba(255,255,255,.22)"; lg.beginPath(); lg.arc(x, y - r * 0.3, r, 0, 6.283); lg.fill();
      lg.fillStyle = "rgba(20,24,28,.12)"; lg.beginPath(); lg.arc(x, y + r * 0.4, r * 0.7, 0, 6.283); lg.fill();
    }
  };
  const resize = () => {
    const r = pane.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    GY = Math.max(40, Math.round((GX * H) / W));
    const oldF = F, oldOk = F.length === GX * GY;
    F = oldOk ? oldF : new Float32Array(GX * GY); F2 = new Float32Array(GX * GY);
    mask.width = GX; mask.height = GY; mimg = mg.createImageData(GX, GY);
    let keep = null; if (oil.width > 1 && oldOk) { keep = document.createElement("canvas"); keep.width = oil.width; keep.height = oil.height; keep.getContext("2d").drawImage(oil, 0, 0); }
    oil.width = cv.width; oil.height = cv.height;
    if (keep) og.drawImage(keep, 0, 0, oil.width, oil.height); else bakeOil();
    bakeLook(); render();
  };

  /* ---------- physics ---------- */
  const step = (dt) => {
    if (breath) {
      breath.t += dt;
      const sig = Math.min(GX * 0.42, GX * 0.07 + breath.t * GX * 0.22), rate = 2.6 * Math.exp(-breath.t * 0.15);
      const s2 = 2 * sig * sig, r = sig * 2.6;
      for (let y = Math.max(0, (breath.y - r) | 0); y < Math.min(GY, breath.y + r); y++) for (let x = Math.max(0, (breath.x - r) | 0); x < Math.min(GX, breath.x + r); x++) {
        const dx = x - breath.x, dy = (y - breath.y) * 1.15, i = y * GX + x;
        F[i] = Math.min(1.5, F[i] + rate * Math.exp(-(dx * dx + dy * dy) / s2) * dt);
      }
    }
    // diffusion (one Jacobi pass) + evaporation, thin film first
    let mx = 0;
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) {
      const i = y * GX + x, f = F[i];
      const l = x > 0 ? F[i - 1] : f, r = x < GX - 1 ? F[i + 1] : f, u = y > 0 ? F[i - GX] : f, d = y < GY - 1 ? F[i + GX] : f;
      let v = f + (l + r + u + d - 4 * f) * 0.08;
      v -= (0.05 + 0.42 * (1 - Math.min(1, v)) ** 2) * dt * (breath ? 0.35 : 1);
      F2[i] = v > 0.002 ? v : 0; if (F2[i] > mx) mx = F2[i];
    }
    const t = F; F = F2; F2 = t;
    return mx;
  };
  const wipeAt = (x0, y0, x1, y1) => {
    const rr = GX * 0.032, steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.5));
    for (let s = 0; s <= steps; s++) {
      const cx = x0 + ((x1 - x0) * s) / steps, cy = y0 + ((y1 - y0) * s) / steps;
      for (let y = Math.max(0, (cy - rr - 1) | 0); y < Math.min(GY, cy + rr + 1); y++) for (let x = Math.max(0, (cx - rr - 1) | 0); x < Math.min(GX, cx + rr + 1); x++) {
        const d = Math.hypot(x - cx, y - cy), i = y * GX + x;
        if (d < rr) F[i] *= 0.15 + 0.85 * (d / rr) ** 3;
      }
    }
    const k = oil.width / GX;
    og.lineCap = "round"; og.lineJoin = "round"; og.strokeStyle = "rgba(255,255,255,.9)"; og.lineWidth = rr * 1.5 * k;
    og.beginPath(); og.moveTo(x0 * k, y0 * k); og.lineTo(x1 * k + 0.01, y1 * k); og.stroke();
  };

  /* ---------- render ---------- */
  let cover = 0, codeFog = 0;
  const render = () => {
    const px = mimg.data; let sum = 0, cf = 0, cn = 0;
    for (let i = 0; i < GX * GY; i++) {
      const f = F[i], vis = clamp((f - 0.04) * 1.6, 0, 1); const a = vis;
      px[i * 4 + 3] = (a * 0.95) * 255; sum += vis;
      const x = i % GX, y = (i / GX) | 0;
      if (x >= codeBox.x0 && x <= codeBox.x1 && y >= codeBox.y0 && y <= codeBox.y1) { cf += vis; cn++; }
    }
    cover = sum / (GX * GY); codeFog = cn ? cf / cn : 0;
    mg.putImageData(mimg, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(look, 0, 0);
    g.globalCompositeOperation = "destination-in"; g.imageSmoothingEnabled = true; g.drawImage(mask, 0, 0, cv.width, cv.height);
    g.globalCompositeOperation = "destination-out"; g.globalAlpha = 0.9; g.drawImage(oil, 0, 0); g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    const rh = Math.round(48 + cover * 50);
    readout.textContent = breath ? `glass · fogging · ${rh}% RH` : cover > 0.01 ? `glass · clearing · ${rh}% RH` : "glass · clear · 21°C";
    if (codeFog > 0.55 && !revealed) { revealed = true; stateEl.textContent = `code · ${CODE}`; live.textContent = `Revealed in the fog: recovery code ${CODE.split("").join(" ")}.`; }
    else if (codeFog < 0.08 && revealed && !breath) { revealed = false; stateEl.textContent = "nothing to see"; }
  };

  /* ---------- loop ---------- */
  const tick = (now) => {
    raf = 0; if (!visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const mx = step(dt); render();
    if (breath || wipe || mx > 0.003) raf = requestAnimationFrame(tick); else { F.fill(0); render(); last = 0; }
  };
  const kick = () => { if (RM) return; if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // reduced motion: the pane fogs at once, holds while you breathe, and clears in one step a few seconds later
  const rmFog = (onNow) => {
    clearTimeout(rmTimer);
    if (onNow) { for (let i = 0; i < F.length; i++) { const x = i % GX, y = (i / GX) | 0, dx = (x - GX / 2) / GX, dy = (y - GY / 2) / GY; F[i] = Math.max(F[i], 1.2 - (dx * dx + dy * dy) * 2.2); } render(); }
    else rmTimer = setTimeout(() => { F.fill(0); render(); }, 4000);
  };

  /* ---------- input ---------- */
  const toG = (e) => { const r = pane.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * GX, y: ((e.clientY - r.top) / r.height) * GY }; };
  const startBreath = (x, y) => { breath = { x, y, t: 0 }; btn.classList.add("is-on"); if (RM) rmFog(true); else kick(); };
  const endBreath = () => { if (!breath) return; breath = null; btn.classList.remove("is-on"); if (RM) rmFog(false); else kick(); };
  let ptr = null;
  on(pane, "pointerdown", (e) => {
    e.preventDefault(); pane.setPointerCapture?.(e.pointerId);
    const p = toG(e); ptr = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, mode: "wait", t: performance.now() };
    // if there is fog under the finger, it writes; on clear glass, holding still breathes
    if (F[(clamp(p.y | 0, 0, GY - 1)) * GX + clamp(p.x | 0, 0, GX - 1)] > 0.15) { ptr.mode = "write"; wipe = true; kick(); }
    else startBreath(p.x, p.y);
  });
  on(pane, "pointermove", (e) => {
    if (!ptr || e.pointerId !== ptr.id) return;
    const p = toG(e);
    if (ptr.mode !== "write" && Math.hypot(p.x - ptr.x0, p.y - ptr.y0) > GX * 0.04) { endBreath(); ptr.mode = "write"; wipe = true; }
    if (ptr.mode === "write") { wipeAt(ptr.x, ptr.y, p.x, p.y); if (RM) render(); else kick(); }
    ptr.x = p.x; ptr.y = p.y;
  });
  const up = (e) => { if (!ptr || e.pointerId !== ptr.id) return; ptr = null; wipe = null; endBreath(); };
  on(pane, "pointerup", up); on(pane, "pointercancel", up);

  on(btn, "pointerdown", (e) => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (_) {} startBreath(GX * 0.5, GY * 0.55); });
  on(btn, "pointerup", endBreath); on(btn, "pointercancel", endBreath); on(btn, "lostpointercapture", endBreath);
  const keyDown = (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); startBreath(GX * 0.5, GY * 0.55); } else if (e.key === " " || e.key === "Enter") e.preventDefault(); };
  const keyUp = (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); endBreath(); } };
  on(btn, "keydown", keyDown); on(btn, "keyup", keyUp); on(pane, "keydown", keyDown); on(pane, "keyup", keyUp);
  on(btn, "click", (e) => { if (e.detail === 0 && !breath) { startBreath(GX * 0.5, GY * 0.55); setTimeout(endBreath, 1400); } });
  on(btn, "blur", endBreath); on(pane, "blur", () => { if (!ptr) endBreath(); });

  on(img, "load", () => { bakeLook(); render(); });
  const ro = new ResizeObserver(resize); ro.observe(pane);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(pane);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  let dead = false;
  document.fonts?.load?.("italic 600 20px Fraunces").then(() => { if (!dead) { bakeOil(); render(); } }).catch(() => {});
  resize();

  return () => { dead = true; offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); stop(); clearTimeout(rmTimer); btn.classList.remove("is-on"); };
}
