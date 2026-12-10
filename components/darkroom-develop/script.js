// Darkroom Develop — a print developing in a tray, as an image-loading state.
// Fields on a low-res grid over the tray (GX × GY), upscaled by drawImage:
//   h      developer surface, damped 2D wave equation (h'' = c²∇²h − γh'), stirred by the pointer and by rocking
//   fresh  fresh-developer exposure F: F += |∂h/∂t|·K, decays with τ 0.8 s; development rate = 0.55 + 0.9·min(1, F)
//   tau    development time per cell, τ' = rate·k(load); developed fraction f = 1 − e^(−κ·max(0, τ − T0))
// Print density = (photo density map, read once) × f — so shadows show first, highlights last — composited onto
// paper; the safelight tint lifts to white light when the stop bath freezes τ.
import { clamp, reduced } from "../../js/core.js";

const GX = 72, T0 = 0.55, KAPPA = 0.95, C2 = 0.24, DAMP = 0.985;
const PHOTOS = [
  { src: new URL("../../assets/img/sculpture-sm.webp", import.meta.url).href, alt: "A vase on a plinth under a single spotlight" },
  { src: new URL("../../assets/img/forest-sm.webp", import.meta.url).href, alt: "Misty pine forest at dawn" },
  { src: new URL("../../assets/img/concrete-sm.webp", import.meta.url).href, alt: "A brutalist concrete building at blue hour" },
];

export default function mount(root) {
  const host = root.querySelector(".ma-darkroom-develop");
  if (!host) return () => {};
  const tray = host.querySelector(".dr-tray"), canvas = tray.querySelector("canvas"), ctx = canvas.getContext("2d");
  const out = { stage: host.querySelector("[data-dr-stage]"), time: host.querySelector("[data-dr-time]"), p: host.querySelector("[data-dr-p]"), bar: host.querySelector("[data-dr-bar]"), live: host.querySelector("[data-dr-live]"), hint: host.querySelector("[data-dr-hint]") };
  const calm = reduced(), simulate = host.dataset.simulate !== "false";
  const listeners = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); listeners.push(() => el.removeEventListener(ev, fn, o)); };
  if (!ctx) return () => {};

  // ---- canvases
  let W = 0, H = 0, dpr = 1, GY = 48, pr = { x: 0, y: 0, w: 0, h: 0 };
  let h = new Float32Array(0), hp = new Float32Array(0), fresh = new Float32Array(0), tau = new Float32Array(0);
  const fCan = document.createElement("canvas"), fCtx = fCan.getContext("2d");
  const sCan = document.createElement("canvas"), sCtx = sCan.getContext("2d");
  const dCan = document.createElement("canvas"), dCtx = dCan.getContext("2d");      // working: density × f
  let dens = null, fImg = null, sImg = null;                                         // dens: photo → density map (canvas)

  const layout = () => {
    const r = tray.getBoundingClientRect(); if (!r.width) return false;
    W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const gy = Math.max(24, Math.round((GX * H) / W));
    if (gy !== GY || h.length !== GX * gy) {
      GY = gy; const n = GX * GY;
      h = new Float32Array(n); hp = new Float32Array(n); fresh = new Float32Array(n); tau = new Float32Array(n);
      fCan.width = sCan.width = GX; fCan.height = sCan.height = GY; fImg = fCtx.createImageData(GX, GY); sImg = sCtx.createImageData(GX, GY);
    }
    const m = Math.min(W, H) * 0.12; pr = { x: m * 1.15, y: m, w: W - m * 2.3, h: H - m * 2 };
    dCan.width = Math.round(pr.w * dpr); dCan.height = Math.round(pr.h * dpr);
    if (img) buildDensity();
    return true;
  };

  // ---- the sheet: photo luminance → print density (cover-fit to the paper's image area)
  let img = null, photoI = 0, alt = PHOTOS[0].alt;
  const buildDensity = () => {
    const w = dCan.width, hh = dCan.height; if (!w || !hh || !img) return;
    const c = document.createElement("canvas"); c.width = w; c.height = hh; const g = c.getContext("2d");
    const s = Math.max(w / img.naturalWidth, hh / img.naturalHeight), iw = img.naturalWidth * s, ih = img.naturalHeight * s;
    g.drawImage(img, (w - iw) / 2, (hh - ih) / 2, iw, ih);
    try {
      const d = g.getImageData(0, 0, w, hh), a = d.data;
      for (let i = 0; i < a.length; i += 4) {
        const L = (0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]) / 255;
        const x = clamp((0.97 - L) / 0.9, 0, 1), D = x * x * (3 - 2 * x);  // grade-3 paper: S-curve, toe and shoulder
        a[i] = 22; a[i + 1] = 18; a[i + 2] = 14; a[i + 3] = Math.round(D * 232);   // warm-black silver
      }
      g.putImageData(d, 0, 0);
    } catch (e) { g.globalCompositeOperation = "saturation"; g.fillStyle = "#000"; g.fillRect(0, 0, w, hh); }
    dens = c;
  };
  const loadPhoto = (src, a) => new Promise((res) => {
    const im = new Image(); im.decoding = "async";
    im.onload = () => res(im); im.onerror = () => res(null); im.src = src; alt = a || "";
  });

  // ---- state
  let stage = "idle", t = 0, p = 0, lights = 0, simP = 0, stall = 0, sheetFade = 1, rockT = 0, rockSide = 1;
  const setStage = (s, msg) => {
    stage = s; out.stage.textContent = { developer: "Developer", stop: "Stop", fix: "Fixer", done: "Wash", idle: "—" }[s] || s;
    tray.classList.toggle("fixed", s === "done");
    tray.setAttribute("aria-busy", String(s === "developer"));
    if (s === "done") tray.setAttribute("aria-label", alt);
    if (msg) say(msg);
  };
  let liveT = 0;
  const say = (m) => { clearTimeout(liveT); liveT = setTimeout(() => { out.live.textContent = m; }, 200); };
  const newSheet = async (src, a) => {
    const job = ++jobId;
    tau.fill(0); fresh.fill(0); h.fill(0); hp.fill(0); t = 0; p = 0; simP = 0; lights = 0; sheetFade = 0;
    setStage("developer", "New sheet in the developer."); tray.setAttribute("aria-label", "Developing photo, 0 percent");
    const im = await loadPhoto(src, a);
    if (!alive || job !== jobId) return;
    img = im; buildDensity(); kick();
  };
  let jobId = 0;

  // ---- simulation
  const splash = (gx, gy, amp, rad) => {
    const R = Math.ceil(rad * 2);
    for (let y = Math.max(1, (gy - R) | 0); y < Math.min(GY - 1, gy + R); y++) for (let x = Math.max(1, (gx - R) | 0); x < Math.min(GX - 1, gx + R); x++) {
      const d2 = (x - gx) ** 2 + (y - gy) ** 2; h[y * GX + x] += amp * Math.exp(-d2 / (rad * rad));
    }
  };
  // rocking lifts one end of the tray: a broad, smooth swell enters from that wall (slightly skewed, never a ruler line)
  const rock = (side) => {
    const skew = (Math.random() - 0.5) * 0.6;
    for (let y = 1; y < GY - 1; y++) for (let k = 0; k < 6; k++) {
      const x = side > 0 ? 1 + k : GX - 2 - k, v = (y / GY - 0.5) * skew;
      h[y * GX + x] += 0.5 * Math.exp(-k * k / 6) * (1 + v) * (0.75 + 0.25 * Math.sin(y * 0.35 + skew * 9));
    }
  };

  const step = (dt) => {
    // waves (two substeps for stability at 60 fps)
    for (let s = 0; s < 2; s++) {
      for (let y = 1; y < GY - 1; y++) for (let x = 1; x < GX - 1; x++) {
        const i = y * GX + x, lap = h[i - 1] + h[i + 1] + h[i - GX] + h[i + GX] - 4 * h[i];
        hp[i] = (2 * h[i] - hp[i] + C2 * lap) * DAMP;
      }
      for (let x = 0; x < GX; x++) { hp[x] = hp[x + GX]; hp[(GY - 1) * GX + x] = hp[(GY - 2) * GX + x]; }   // reflective walls
      for (let y = 0; y < GY; y++) { hp[y * GX] = hp[y * GX + 1]; hp[y * GX + GX - 1] = hp[y * GX + GX - 2]; }
      const tmp = h; h = hp; hp = tmp;
    }
    // development
    const k = stage === "developer" ? 0.35 + 0.85 * p : 0, fd = Math.exp(-dt / 0.8);
    let sum = 0;
    for (let i = 0; i < h.length; i++) {
      fresh[i] = Math.min(1.5, fresh[i] * fd + Math.abs(h[i] - hp[i]) * 2.2);
      if (k) tau[i] += (0.55 + 0.9 * Math.min(1, fresh[i])) * k * dt;
      sum += tau[i];
    }
    return sum / h.length;
  };

  const draw = () => {
    if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // tray floor + developer pool
    const bg = ctx.createLinearGradient(0, 0, W, H); bg.addColorStop(0, "#1d1c1a"); bg.addColorStop(1, "#0f0e0d");
    ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // paper (fades in when a fresh sheet slides in)
    ctx.globalAlpha = sheetFade;
    ctx.fillStyle = "#eeeae0"; ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
    // density × developed fraction
    if (dens) {
      const d = fImg.data;
      for (let i = 0, j = 0; i < tau.length; i++, j += 4) {
        const f = calm ? clamp(tau[i] / 2.2, 0, 1) : 1 - Math.exp(-KAPPA * Math.max(0, tau[i] - T0));
        d[j] = d[j + 1] = d[j + 2] = 0; d[j + 3] = f * 255;
      }
      fCtx.putImageData(fImg, 0, 0);
      dCtx.globalCompositeOperation = "source-over"; dCtx.clearRect(0, 0, dCan.width, dCan.height); dCtx.drawImage(dens, 0, 0);
      dCtx.globalCompositeOperation = "destination-in"; dCtx.imageSmoothingEnabled = true;
      dCtx.drawImage(fCan, (pr.x / W) * GX, (pr.y / H) * GY, (pr.w / W) * GX, (pr.h / H) * GY, 0, 0, dCan.width, dCan.height);
      ctx.drawImage(dCan, pr.x, pr.y, pr.w, pr.h);
    }
    ctx.globalAlpha = 1;
    // paper edge + a soft shadow line where it lies in the tray
    ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1; ctx.strokeRect(pr.x - 0.5, pr.y - 0.5, pr.w + 1, pr.h + 1);
    // liquid: specular glints from the surface slope (light from the top-left)
    if (!calm) {
      const s = sImg.data;
      for (let y = 1; y < GY - 1; y++) for (let x = 1; x < GX - 1; x++) {
        const i = y * GX + x, nx = h[i + 1] - h[i - 1], ny = h[i + GX] - h[i - GX];
        const sp = clamp(-(nx * 0.7 + ny * 0.7) * 1.3, 0, 1), j = i * 4;
        s[j] = 255; s[j + 1] = 250; s[j + 2] = 238; s[j + 3] = sp * sp * 95;
      }
      sCtx.putImageData(sImg, 0, 0);
      ctx.globalCompositeOperation = "lighter"; ctx.imageSmoothingEnabled = true; ctx.drawImage(sCan, 0, 0, W, H);
    }
    // a still sheen across the developer
    ctx.globalCompositeOperation = "lighter";
    const sh = ctx.createLinearGradient(0, 0, W * 0.6, H); sh.addColorStop(0, "rgba(255,255,255,0.05)"); sh.addColorStop(0.5, "rgba(255,255,255,0)");
    ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
    // safelight: everything is seen through amber until the lights come on
    const sl = 1 - lights;
    if (sl > 0.001) {
      ctx.globalCompositeOperation = "multiply"; ctx.fillStyle = `rgba(255,${Math.round(150 + 105 * lights)},${Math.round(112 + 143 * lights)},${0.5 * sl})`; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = `rgba(0,0,0,${0.16 * sl})`; ctx.fillRect(0, 0, W, H);
    }
    ctx.globalCompositeOperation = "source-over";
  };

  const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
  let raf = 0, last = 0, visible = false, idleFrames = 0, shownP = -1;
  const tick = (now) => {
    raf = 0;
    const dt = Math.min(0.04, (now - (last || now)) / 1000) || 1 / 60; last = now;
    sheetFade = Math.min(1, sheetFade + dt * 3);
    if (stage === "developer") {
      t += dt;
      if (simulate) {              // a believable network: bursts and stalls
        if (stall > 0) stall -= dt; else { simP += dt * (0.07 + Math.random() * 0.22); if (Math.random() < dt * 0.9) stall = 0.15 + Math.random() * 0.5; }
        p = Math.min(1, simP);
      }
      // rock the tray every ~1.7 s, alternating sides, like a printer would
      rockT -= dt; if (rockT <= 0 && !calm) { rock(rockSide); rockSide *= -1; rockT = 1.7; }
    }
    const meanTau = step(dt);
    if (stage === "developer" && p >= 1 && (meanTau > T0 + 3.2 || calm && meanTau > 2.2)) { setStage("stop"); say("Stop bath. Fixing."); fixT = 0; }
    if (stage === "stop" || stage === "fix") { fixT += dt; if (fixT > 0.45) stage = "fix", out.stage.textContent = "Fixer"; lights = Math.min(1, lights + dt / (calm ? 0.4 : 0.9)); if (lights >= 1) { setStage("done", "Fixed. Lights on."); host.dispatchEvent(new CustomEvent("dr:fixed", { detail: { seconds: t } })); } }
    if (stage === "developer") out.time.textContent = fmt(t);
    const pp = Math.round(p * 100);
    if (pp !== shownP) { shownP = pp; out.p.textContent = `${pp}%`; out.bar.style.setProperty("--p", p.toFixed(3)); if (stage === "developer") tray.setAttribute("aria-label", `Developing photo, ${pp} percent`); }
    draw();
    // keep going while anything is happening; sleep once fixed and the liquid is still
    let energy = 0; for (let i = 0; i < h.length; i += 7) energy += Math.abs(h[i] - hp[i]);
    idleFrames = stage === "done" && sheetFade >= 1 && energy < 0.02 ? idleFrames + 1 : 0;
    if (idleFrames < 3) kick();
  };
  let fixT = 0;
  const kick = () => { if (!raf && visible && !document.hidden) { if (performance.now() - last > 100) last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // ---- input
  const toGrid = (e) => { const r = tray.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * GX, y: ((e.clientY - r.top) / r.height) * GY }; };
  let lastG = null, down = false;
  on(tray, "pointerdown", (e) => { down = true; lastG = toGrid(e); if (!calm) splash(lastG.x, lastG.y, 1.6, 2.2); kick(); });
  on(tray, "pointermove", (e) => {
    if (calm || (!down && e.pointerType !== "mouse")) return;
    const g = toGrid(e);
    if (lastG) { const d = Math.hypot(g.x - lastG.x, g.y - lastG.y); if (d > 0.3) splash(g.x, g.y, Math.min(1.2, d * (down ? 0.55 : 0.22)), 1.8); }
    lastG = g; kick();
  });
  const up = () => { down = false; };
  on(tray, "pointerup", up); on(tray, "pointercancel", up); on(tray, "pointerleave", () => { up(); lastG = null; });
  const agitate = () => { if (calm) { say("Agitated."); return; } rock(rockSide); rockSide *= -1; rock(rockSide); kick(); say("Agitating."); };
  on(host.querySelector("[data-dr-rock]"), "click", agitate);
  on(tray, "keydown", (e) => { if (e.key === " " || e.key === "Enter") { agitate(); e.preventDefault(); } });
  on(host.querySelector("[data-dr-next]"), "click", () => { photoI = (photoI + 1) % PHOTOS.length; newSheet(PHOTOS[photoI].src, PHOTOS[photoI].alt); });
  on(host, "dr:progress", (e) => { p = clamp(+e.detail?.p || 0, 0, 1); kick(); });
  on(host, "dr:load", (e) => { if (e.detail?.src) newSheet(e.detail.src, e.detail.alt); });
  if (!matchMedia("(pointer: fine)").matches) out.hint.textContent = "Drag to stir";

  let alive = true, started = false;
  const ro = new ResizeObserver(() => { if (layout()) draw(); });
  ro.observe(tray);
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !started) { started = true; newSheet(PHOTOS[0].src, PHOTOS[0].alt); }
    visible ? kick() : stop();
  });
  io.observe(tray);
  const onVis = () => (document.hidden ? stop() : kick());
  document.addEventListener("visibilitychange", onVis);
  layout(); draw();

  return () => {
    alive = false; stop(); clearTimeout(liveT); io.disconnect(); ro.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    listeners.forEach((u) => u());
    for (const c of [canvas, fCan, sCan, dCan]) c.width = c.height = 0;
    dens = null; img = null;
  };
}
