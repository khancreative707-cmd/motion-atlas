// Kaleidoscope Gallery — a two-mirror kaleidoscope (mirror angle α = π / fold) over a photo.
// Segment i of 2·fold is the base wedge [0, α] mapped by: rotation 2kα, plus (i odd) a reflection across the
// line at angle α. Each segment is darkened by loss^b, b = its bounce count min(i, 2·fold − i).
// The tube is a flywheel: θ'' = −friction·θ' while free, θ follows the hand while held; the object cell drifts
// on an eccentric path tied to θ so the pattern never cycles. Redraws only while turning or cross-fading.
import { clamp, reduced } from "../../js/core.js";

const FRICTION = 1.6, TAU = Math.PI * 2;
const IMG = (n) => new URL(`../../assets/img/${n}-sm.webp`, import.meta.url).href;
const BIG = (n) => new URL(`../../assets/img/${n}.webp`, import.meta.url).href;   // the eyepiece magnifies: use the full-size photo

export default function mount(root) {
  const host = root.querySelector(".ma-kaleidoscope-gallery");
  if (!host) return () => {};
  const eye = host.querySelector(".kg-eye"), canvas = eye.querySelector("canvas"), ctx = canvas.getContext("2d");
  const objC = host.querySelector(".kg-object canvas"), octx = objC ? objC.getContext("2d") : null;
  const thumbs = [...host.querySelectorAll(".kg-thumb")], folds = [...host.querySelectorAll("[data-kg-fold]")];
  const out = { ang: host.querySelector("[data-kg-ang]"), seg: host.querySelector("[data-kg-seg]"), live: host.querySelector("[data-kg-live]"), hint: host.querySelector("[data-kg-hint]") };
  const calm = reduced(), loss = clamp(parseFloat(host.dataset.loss) || 0.93, 0.5, 1);
  let fold = clamp(parseInt(host.dataset.fold, 10) || 6, 3, 12);
  const listeners = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); listeners.push(() => el.removeEventListener(ev, fn, o)); };
  thumbs.forEach((b) => { const im = b.querySelector("img"); if (im && !im.getAttribute("src")) im.src = IMG(b.dataset.img); });
  if (!ctx) return () => {};

  // ---- photos → square source canvases (pre-scaled once per size)
  const imgs = new Map(); let alive = true;
  const load = (name) => imgs.get(name) || (imgs.set(name, new Promise((res) => { const im = new Image(); im.decoding = "async"; im.onload = () => res(im); im.onerror = () => res(null); im.src = BIG(name); })), imgs.get(name));
  let S = 0, R = 0, dpr = 1, srcSize = 0, cur = null, prev = null, fade = 1, index = 0;
  const makeSrc = (im) => {
    if (!im || !srcSize) return null;
    const c = document.createElement("canvas"); c.width = c.height = srcSize; const g = c.getContext("2d");
    const s = Math.max(srcSize / im.naturalWidth, srcSize / im.naturalHeight);
    g.drawImage(im, (srcSize - im.naturalWidth * s) / 2, (srcSize - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
    c.im = im; return c;
  };
  const layout = () => {
    const r = eye.getBoundingClientRect(); if (!r.width) return false;
    S = r.width; R = S / 2; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(S * dpr);
    srcSize = Math.round(R * 2.7 * dpr);
    if (cur) cur = makeSrc(cur.im); if (prev) prev = makeSrc(prev.im);
    if (objC) { objC.width = Math.round(132 * dpr); objC.height = Math.round(88 * dpr); }
    return true;
  };

  // ---- tube state
  const tube = { a: 0.35, v: calm ? 0 : 0.9 };   // a gentle opening spin that coasts out
  const drift = (a) => ({ x: Math.cos(a * 0.37 + 0.6) * R * 0.2 + Math.sin(a * 0.11) * R * 0.06, y: Math.sin(a * 0.53) * R * 0.17 });

  const drawEye = () => {
    if (!S || !cur) return;
    const A = Math.PI / fold, n = fold * 2, sz = srcSize / dpr, o = drift(tube.a);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, S, S);
    for (let i = 0; i < n; i++) {
      ctx.save(); ctx.translate(R, R); ctx.rotate(-Math.PI / 2 + Math.floor(i / 2) * 2 * A);
      if (i % 2) { ctx.rotate(A); ctx.scale(1, -1); ctx.rotate(-A); }
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R + 1, -0.004, A + 0.004); ctx.closePath(); ctx.clip();
      ctx.rotate(tube.a);
      if (prev && fade < 1) { ctx.globalAlpha = 1; ctx.drawImage(prev, -sz / 2 + o.x, -sz / 2 + o.y, sz, sz); ctx.globalAlpha = fade; }
      ctx.drawImage(cur, -sz / 2 + o.x, -sz / 2 + o.y, sz, sz);
      ctx.globalAlpha = 1;
      const b = Math.min(i, n - i);
      if (b) { ctx.rotate(-tube.a); ctx.fillStyle = `rgba(6,6,5,${1 - Math.pow(loss, b)})`; ctx.fillRect(0, 0, R + 2, R + 2); ctx.fillRect(0, -R - 2, R + 2, R + 2); }
      ctx.restore();
    }
    // mirror seams (where the two glass strips and their images meet)
    ctx.save(); ctx.translate(R, R); ctx.strokeStyle = "rgba(255,255,255,0.07)"; ctx.lineWidth = 1;
    for (let i = 0; i < n; i++) { const t = -Math.PI / 2 + i * A; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(t) * R, Math.sin(t) * R); ctx.stroke(); }
    // eyepiece: vignette, a glass glint
    const vg = ctx.createRadialGradient(0, 0, R * 0.55, 0, 0, R);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(0.85, "rgba(0,0,0,0.35)"); vg.addColorStop(1, "rgba(0,0,0,0.85)");
    ctx.fillStyle = vg; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
    const gl = ctx.createLinearGradient(-R, -R, R * 0.1, R * 0.1); gl.addColorStop(0, "rgba(255,255,255,0.13)"); gl.addColorStop(0.45, "rgba(255,255,255,0)");
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, R, Math.PI * 1.02, Math.PI * 1.48); ctx.arc(-R * 0.16, -R * 0.16, R * 0.8, Math.PI * 1.48, Math.PI * 1.02, true); ctx.fill();
    ctx.restore();
  };
  // the object cell: the photo with the one wedge the mirrors are fed from
  const drawObject = () => {
    if (!octx || !cur) return;
    const w = objC.width / dpr, h = objC.height / dpr, sz = srcSize / dpr, k = w / sz;   // the square source, cover-fit
    const paint = () => octx.drawImage(cur, 0, (h - w) / 2, w, w);
    octx.setTransform(dpr, 0, 0, dpr, 0, 0); paint();
    octx.fillStyle = "rgba(10,10,9,0.55)"; octx.fillRect(0, 0, w, h);
    // map the base wedge back into photo space: p_src = R(−θ)·p − o, scaled from the source square into this box
    const A = Math.PI / fold, o = drift(tube.a);
    const pts = [[0, 0]]; for (let j = 0; j <= 8; j++) { const t = (A * j) / 8; pts.push([Math.cos(t) * R, Math.sin(t) * R]); }
    const c = Math.cos(-tube.a), sn = Math.sin(-tube.a);
    octx.save(); octx.beginPath();
    pts.forEach(([x, y], j) => { const X = (x * c - y * sn - o.x) * k + w / 2, Y = (x * sn + y * c - o.y) * k + h / 2; j ? octx.lineTo(X, Y) : octx.moveTo(X, Y); });
    octx.closePath(); octx.clip(); paint();
    octx.restore();
    octx.strokeStyle = "#d0ff41"; octx.lineWidth = 1; octx.beginPath();
    pts.forEach(([x, y], j) => { const X = (x * c - y * sn - o.x) * k + w / 2, Y = (x * sn + y * c - o.y) * k + h / 2; j ? octx.lineTo(X, Y) : octx.moveTo(X, Y); });
    octx.closePath(); octx.stroke();
  };
  let shownDeg = -1;
  const readout = () => {
    const d = Math.round((((tube.a * 180) / Math.PI) % 360 + 360) % 360);
    if (d !== shownDeg) { shownDeg = d; out.ang.textContent = `${d}°`; eye.setAttribute("aria-valuenow", String(d)); eye.setAttribute("aria-valuetext", `${d} degrees`); }
  };

  // ---- loop
  let raf = 0, last = 0, visible = false, held = false;
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.04, (t - (last || t)) / 1000) || 1 / 60; last = t;
    if (!held && !calm) { tube.v *= Math.exp(-FRICTION * dt); tube.a += tube.v * dt; }
    if (fade < 1) { fade = calm ? 1 : Math.min(1, fade + dt / 0.7); if (fade >= 1) prev = null; }
    drawEye(); drawObject(); readout();
    if (held || Math.abs(tube.v) > 0.004 || fade < 1) kick(); else tube.v = 0;
  };
  const kick = () => { if (!raf && visible && !document.hidden) { if (performance.now() - last > 100) last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // ---- gallery
  let liveT = 0;
  const say = (m) => { clearTimeout(liveT); liveT = setTimeout(() => { out.live.textContent = m; }, 250); };
  const choose = async (i, focus) => {
    index = i;
    thumbs.forEach((b, k) => { b.setAttribute("aria-checked", String(k === i)); b.tabIndex = k === i ? 0 : -1; });
    if (focus) thumbs[i].focus();
    eye.setAttribute("aria-description", thumbs[i].getAttribute("aria-label"));
    host.dispatchEvent(new CustomEvent("kg:change", { detail: { index: i } }));
    say(`${thumbs[i].getAttribute("aria-label")}, seen through ${fold * 2} mirror segments.`);
    const im = await load(thumbs[i].dataset.img);
    if (!alive || index !== i || !im) return;
    if (cur && !calm) { prev = cur; fade = 0; tube.v += 1.4 * (Math.random() < 0.5 ? -1 : 1); } else fade = 1;
    cur = makeSrc(im); kick();
  };
  thumbs.forEach((b, i) => {
    on(b, "click", () => choose(i));
    on(b, "keydown", (e) => {
      const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (d) { choose((i + d + thumbs.length) % thumbs.length, true); e.preventDefault(); }
    });
  });
  folds.forEach((b) => on(b, "click", () => {
    fold = +b.dataset.kgFold; folds.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    out.seg.textContent = String(fold * 2); say(`${(180 / fold).toFixed(1).replace(/\.0$/, "")} degree mirrors, ${fold * 2} segments.`);
    if (!calm) tube.v += 0.6; drawEye(); drawObject(); kick();
  }));
  out.seg.textContent = String(fold * 2);
  folds.forEach((x) => x.setAttribute("aria-pressed", String(+x.dataset.kgFold === fold)));

  // ---- turning the tube
  let drag = null;
  const angAt = (e) => { const r = eye.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
  on(eye, "pointerdown", (e) => {
    if (e.button > 0) return;
    drag = { id: e.pointerId, a: angAt(e), t: performance.now(), w: 0 }; held = true; tube.v = 0;
    eye.setPointerCapture(e.pointerId); e.preventDefault(); kick();
  });
  on(eye, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const a = angAt(e), now = performance.now(); let da = a - drag.a; da = Math.atan2(Math.sin(da), Math.cos(da));
    const dt = Math.max(0.008, (now - drag.t) / 1000);
    tube.a += da; drag.w = drag.w * 0.6 + (da / dt) * 0.4; drag.a = a; drag.t = now;
    if (calm) { drawEye(); drawObject(); readout(); }
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    held = false; tube.v = calm ? 0 : clamp(performance.now() - drag.t > 80 ? 0 : drag.w, -14, 14); drag = null; kick();
  };
  on(eye, "pointerup", end); on(eye, "pointercancel", end);
  on(eye, "keydown", (e) => {
    const step = (e.shiftKey ? 45 : 15) * Math.PI / 180;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") { if (calm) tube.a += step; else tube.v += step * 3.2; e.preventDefault(); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { if (calm) tube.a -= step; else tube.v -= step * 3.2; e.preventDefault(); }
    else return;
    if (calm) { drawEye(); drawObject(); readout(); } kick();
  });
  if (!matchMedia("(pointer: fine)").matches) out.hint.textContent = "Spin with a finger";

  const ro = new ResizeObserver(() => { if (layout()) { drawEye(); drawObject(); } });
  ro.observe(eye);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? kick() : stop(); });
  io.observe(eye);
  const onVis = () => (document.hidden ? stop() : kick());
  document.addEventListener("visibilitychange", onVis);
  layout();
  choose(Math.max(0, thumbs.findIndex((b) => b.getAttribute("aria-checked") === "true")));

  return () => {
    alive = false; stop(); clearTimeout(liveT); io.disconnect(); ro.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    listeners.forEach((u) => u());
    canvas.width = canvas.height = 0; if (objC) objC.width = objC.height = 0; cur = prev = null;
  };
}
