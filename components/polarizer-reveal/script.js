// Polarizer Reveal — the card emits light linearly polarized at 0°. A polarizer with its axis at θ passes
//   card:  T = cos²θ                                   (Malus)
//   ink:   T = cos²θ − cos2θ · sin²(δ/2),  δ = π·λ0/λ   (Jones: retarder at 45°, half-wave at λ0 = 550 nm)
// per channel (R 610, G 550, B 465 nm). Outside the glass the eye sees both at the same brightness, so the
// ink is invisible. Inside, a multiply canvas scales the card by those transmissions (× the filter's own tint).
// The ring is a friction flywheel while free; the glass follows the hand on a stiff critically-damped spring.
import { clamp, reduced } from "../../js/core.js";

const FRICTION = 3.2, LAM = [610, 550, 465], TINT = [0.9, 0.93, 0.95], DEG = Math.PI / 180;
const PHOTO = new URL("../../assets/img/night-sm.webp", import.meta.url).href;

export default function mount(root) {
  const host = root.querySelector(".ma-polarizer-reveal");
  if (!host) return () => {};
  const card = host.querySelector(".pr-card"), mul = host.querySelector(".pr-mul"), glass = host.querySelector(".pr-glass"), filter = host.querySelector(".pr-filter"), tab = host.querySelector(".pr-tab");
  const secretBox = host.querySelector(".pr-secret"), copyBtn = host.querySelector("[data-pr-copy]"), copyT = host.querySelector("[data-pr-copy-t]");
  const out = { ang: host.querySelector("[data-pr-ang]"), tb: host.querySelector("[data-pr-tb]"), ti: host.querySelector("[data-pr-ti]"), meter: host.querySelector("[data-pr-meter]"), live: host.querySelector("[data-pr-live]"), hint: host.querySelector("[data-pr-hint]") };
  const mctx = mul.getContext("2d"), gctx = glass.getContext("2d");
  const secret = host.dataset.secret || "K7Q4-9XRM-2D";
  const calm = reduced();
  const listeners = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); listeners.push(() => el.removeEventListener(ev, fn, o)); };
  card.style.setProperty("--pr-photo", `url("${PHOTO}")`);
  if (!mctx || !gctx) return () => {};

  const trans = (th) => {
    const c2 = Math.cos(th) ** 2, cc = Math.cos(2 * th);
    const bg = 0.015 + 0.97 * c2;
    const ink = LAM.map((l) => 0.015 + 0.97 * clamp(c2 - cc * Math.sin((Math.PI * 550) / l / 2) ** 2, 0, 1));
    return { bg, ink };
  };

  // ---- geometry
  let W = 0, H = 0, dpr = 1, fr = 100, code = { x: 0, y: 0, w: 0, h: 0, fs: 28 }, mono = "monospace";
  const F = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, a: 45 * DEG, w: 0 };
  const layout = () => {
    const r = card.getBoundingClientRect(); if (!r.width) return false;
    const first = !W;
    W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    for (const c of [mul, glass]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    fr = clamp(H * 0.4, 66, 160);
    filter.style.width = filter.style.height = `${fr * 2}px`;
    const s = secretBox.getBoundingClientRect();
    code = { x: s.left - r.left, y: s.top - r.top, w: s.width, h: s.height, fs: clamp(s.height * 0.62, 16, 40) };
    mono = getComputedStyle(host).getPropertyValue("--ma-font-mono").trim() || "monospace";
    mctx.font = `600 ${code.fs}px ${mono}`;
    // shrink the type until the code fits its line
    while (mctx.measureText(secret).width > Math.min(code.w * 0.96, fr * 1.62) && code.fs > 12) { code.fs -= 1; mctx.font = `600 ${code.fs}px ${mono}`; }
    code.tw = mctx.measureText(secret).width;
    if (first) { F.x = F.tx = W * 0.5; F.y = F.ty = code.y + code.h / 2; }
    else { F.x = F.tx = clamp(F.tx, 0, W); F.y = F.ty = clamp(F.ty, 0, H); }
    return true;
  };

  // ---- draw
  let revealed = false, shown = "";
  const draw = () => {
    if (!W) return;
    const th = F.a, T = trans(th), rgb = (v) => `rgb(${v.map((x) => Math.round(clamp(x, 0, 1) * 255)).join(",")})`;
    filter.style.transform = `translate(${F.x - fr}px, ${F.y - fr}px)`;
    // MULTIPLY layer: white everywhere (no change), transmissions inside the glass
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mctx.fillStyle = "#fff"; mctx.fillRect(0, 0, W, H);
    mctx.save(); mctx.beginPath(); mctx.arc(F.x, F.y, fr, 0, Math.PI * 2); mctx.clip();
    mctx.fillStyle = rgb(TINT.map((t) => t * T.bg)); mctx.fillRect(0, 0, W, H);
    mctx.fillStyle = rgb(TINT.map((t, i) => t * T.ink[i]));
    mctx.font = `600 ${code.fs}px ${mono}`; mctx.textAlign = "center"; mctx.textBaseline = "middle";
    const cx = code.x + code.w / 2, cy = code.y + code.h / 2;
    mctx.fillText(secret, cx, cy);
    // the retarder ink is a printed panel too (a faint rounded plate around the code)
    mctx.globalAlpha = 0.5; mctx.beginPath(); mctx.roundRect?.(cx - code.tw / 2 - 16, cy - code.fs * 0.85, code.tw + 32, code.fs * 1.7, 10);
    mctx.lineWidth = 1.5; mctx.strokeStyle = mctx.fillStyle; mctx.stroke(); mctx.globalAlpha = 1;
    mctx.restore();

    // GLASS layer: frame, axis marks, tab, glare
    gctx.setTransform(dpr, 0, 0, dpr, 0, 0); gctx.clearRect(0, 0, W, H);
    gctx.save(); gctx.translate(F.x, F.y);
    // drop shadow of the frame on the card
    gctx.beginPath(); gctx.arc(3, 6, fr + 2, 0, Math.PI * 2); gctx.arc(3, 6, fr - 9, 0, Math.PI * 2, true); gctx.fillStyle = "rgba(0,0,0,0.16)"; gctx.fill();
    const fg = gctx.createLinearGradient(-fr, -fr, fr, fr); fg.addColorStop(0, "#3b3b36"); fg.addColorStop(0.5, "#191917"); fg.addColorStop(1, "#2c2c28");
    gctx.beginPath(); gctx.arc(0, 0, fr, 0, Math.PI * 2); gctx.arc(0, 0, fr - 10, 0, Math.PI * 2, true); gctx.fillStyle = fg; gctx.fill();
    gctx.rotate(th);
    // knurl + degree ticks on the turning ring
    for (let i = 0; i < 72; i++) {
      const t = (i / 72) * Math.PI * 2, big = i % 6 === 0;
      gctx.strokeStyle = big ? "rgba(242,241,234,0.55)" : "rgba(242,241,234,0.16)"; gctx.lineWidth = 1;
      gctx.beginPath(); gctx.moveTo(Math.cos(t) * (fr - (big ? 8 : 4)), Math.sin(t) * (fr - (big ? 8 : 4))); gctx.lineTo(Math.cos(t) * (fr - 1.5), Math.sin(t) * (fr - 1.5)); gctx.stroke();
    }
    // transmission axis: a pair of fine marks across the glass, with arrowheads
    gctx.strokeStyle = "rgba(23,23,20,0.28)"; gctx.lineWidth = 1; gctx.setLineDash([2, 5]);
    gctx.beginPath(); gctx.moveTo(-fr + 16, 0); gctx.lineTo(fr - 16, 0); gctx.stroke(); gctx.setLineDash([]);
    gctx.fillStyle = "rgba(23,23,20,0.4)";
    for (const s of [-1, 1]) { gctx.beginPath(); gctx.moveTo(s * (fr - 14), 0); gctx.lineTo(s * (fr - 22), -4); gctx.lineTo(s * (fr - 22), 4); gctx.closePath(); gctx.fill(); }
    // the tab (what you turn it by)
    gctx.translate(fr + 2, 0);
    const tg = gctx.createLinearGradient(-8, -12, 12, 12); tg.addColorStop(0, "#d0ff41"); tg.addColorStop(1, "#a7cc2c");
    gctx.fillStyle = tg; gctx.beginPath(); gctx.roundRect ? gctx.roundRect(-8, -13, 18, 26, 6) : gctx.rect(-8, -13, 18, 26); gctx.fill();
    gctx.strokeStyle = "rgba(23,23,20,0.35)"; for (let k = -1; k <= 1; k++) { gctx.beginPath(); gctx.moveTo(-2 + k * 4, -7); gctx.lineTo(-2 + k * 4, 7); gctx.stroke(); }
    gctx.restore();
    // glare on the glass (fixed to the room, not the ring)
    gctx.save(); gctx.beginPath(); gctx.arc(F.x, F.y, fr - 10, 0, Math.PI * 2); gctx.clip();
    const gl = gctx.createLinearGradient(F.x - fr, F.y - fr, F.x + fr * 0.2, F.y + fr * 0.2);
    gl.addColorStop(0, "rgba(255,255,255,0.32)"); gl.addColorStop(0.35, "rgba(255,255,255,0.06)"); gl.addColorStop(0.5, "rgba(255,255,255,0)");
    gctx.fillStyle = gl; gctx.fillRect(F.x - fr, F.y - fr, fr * 2, fr * 2);
    gctx.restore();
    // tab hit target follows the ring
    tab.style.transform = `translate(${Math.cos(th) * (fr + 3)}px, ${Math.sin(th) * (fr + 3)}px)`;

    // readouts + reveal state
    const deg = Math.round(((th / DEG) % 180 + 180) % 180);
    const contrast = Math.abs(T.ink[1] - T.bg);
    const dy = Math.abs(cy - F.y), hc = dy < fr ? Math.sqrt(fr * fr - dy * dy) : 0;
    const cover = Math.max(0, Math.min(F.x + hc, cx + code.tw / 2) - Math.max(F.x - hc, cx - code.tw / 2)) / code.tw;
    const isOn = contrast > 0.55 && cover > 0.72;
    const key = `${deg}|${Math.round(T.bg * 100)}|${Math.round(T.ink[1] * 100)}|${isOn}`;
    if (key !== shown) {
      shown = key;
      out.ang.textContent = `${deg}°`; out.tb.textContent = `${Math.round(T.bg * 100)}%`; out.ti.textContent = `${Math.round(T.ink[1] * 100)}%`;
      out.meter.style.setProperty("--c", (contrast * Math.min(1, cover / 0.72)).toFixed(3)); out.meter.parentElement.classList.toggle("ok", isOn);
      filter.setAttribute("aria-valuenow", String(deg)); filter.setAttribute("aria-valuetext", `${deg}°, code ${isOn ? "readable" : "hidden"}`);
    }
    if (isOn !== revealed) {
      revealed = isOn; copyBtn.disabled = !isOn;
      host.dispatchEvent(new CustomEvent(isOn ? "pr:reveal" : "pr:hide"));
      say(isOn ? `Code readable: ${secret.split("").join(" ")}` : "Code hidden.");
    }
  };
  let liveT = 0;
  const say = (m) => { clearTimeout(liveT); liveT = setTimeout(() => { out.live.textContent = m; }, 350); };

  // ---- loop
  let raf = 0, last = 0, visible = false, mode = null, nudge = calm ? 0 : 1, nudgeT = 0;
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.04, (t - (last || t)) / 1000) || 1 / 60; last = t;
    let moving = false;
    if (nudge && visible) {           // a first hint: the ring is turned a little and settles back
      nudgeT += dt; const u = nudgeT / 1.6;
      F.a = (45 - 16 * Math.sin(Math.PI * Math.min(1, u)) ** 2) * DEG; if (u >= 1) { nudge = 0; F.a = 45 * DEG; } moving = true;
    }
    if (mode !== "turn" && !nudge && !calm && Math.abs(F.w) > 0.002) { F.w *= Math.exp(-FRICTION * dt); F.a += F.w * dt; moving = true; }
    const k = 520, c = 2 * Math.sqrt(k);
    if (calm) { F.x = F.tx; F.y = F.ty; }
    else {
      F.vx += (-k * (F.x - F.tx) - c * F.vx) * dt; F.vy += (-k * (F.y - F.ty) - c * F.vy) * dt; F.x += F.vx * dt; F.y += F.vy * dt;
      if (Math.hypot(F.x - F.tx, F.y - F.ty) > 0.1 || Math.hypot(F.vx, F.vy) > 1) moving = true; else { F.x = F.tx; F.y = F.ty; F.vx = F.vy = 0; }
    }
    draw();
    if (moving || mode) kick();
  };
  const kick = () => { if (!raf && visible && !document.hidden) { if (performance.now() - last > 100) last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // ---- input
  let drag = null;
  const rel = (e) => { const r = card.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  on(filter, "pointerdown", (e) => {
    if (e.button > 0) return;
    const p = rel(e), d = Math.hypot(p.x - F.x, p.y - F.y);
    nudge = 0;
    mode = e.target === tab || d > fr * 0.8 ? "turn" : "move";
    drag = { id: e.pointerId, ox: F.tx - p.x, oy: F.ty - p.y, a: Math.atan2(p.y - F.y, p.x - F.x), t: performance.now(), w: 0 };
    F.w = 0; filter.setPointerCapture(e.pointerId); e.preventDefault(); kick();
  });
  on(filter, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = rel(e);
    if (mode === "move") { F.tx = clamp(p.x + drag.ox, -fr * 0.4, W + fr * 0.4); F.ty = clamp(p.y + drag.oy, -fr * 0.4, H + fr * 0.4); }
    else {
      const a = Math.atan2(p.y - F.y, p.x - F.x), now = performance.now(); let da = a - drag.a; da = Math.atan2(Math.sin(da), Math.cos(da));
      F.a += da; drag.w = drag.w * 0.5 + (da / Math.max(0.008, (now - drag.t) / 1000)) * 0.5; drag.a = a; drag.t = now;
    }
    kick();
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    if (mode === "turn" && !calm) F.w = performance.now() - drag.t > 90 ? 0 : clamp(drag.w, -8, 8);
    drag = null; mode = null; kick();
  };
  on(filter, "pointerup", end); on(filter, "pointercancel", end);
  on(filter, "wheel", (e) => { nudge = 0; F.a += clamp(e.deltaY, -60, 60) * 0.004; e.preventDefault(); kick(); }, { passive: false });
  on(filter, "keydown", (e) => {
    const s = (e.shiftKey ? 15 : 5) * DEG; nudge = 0; F.w = 0;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") F.a += s;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") F.a -= s;
    else if (e.key === "Home") F.a = 0;
    else return;
    e.preventDefault(); kick();
  });
  on(filter, "focus", () => { if (!filter.matches(":focus-visible")) return; F.tx = code.x + code.w / 2; F.ty = code.y + code.h / 2; kick(); });
  on(copyBtn, "click", async () => {
    if (!revealed) return;
    try { await navigator.clipboard.writeText(secret); copyT.textContent = "Copied"; } catch (err) { copyT.textContent = secret; }
    say("Code copied."); setTimeout(() => { if (alive) copyT.textContent = "Copy code"; }, 1600);
  });
  if (!matchMedia("(pointer: fine)").matches) out.hint.textContent = "Drag the glass · turn the tab";

  let alive = true;
  const ro = new ResizeObserver(() => { if (layout()) draw(); });
  ro.observe(card);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? kick() : stop(); });
  io.observe(card);
  const onVis = () => (document.hidden ? stop() : kick());
  document.addEventListener("visibilitychange", onVis);
  F.a = (parseFloat(host.dataset.angle) || 45) * DEG;
  document.fonts?.ready?.then(() => { if (alive && layout()) draw(); });
  if (layout()) draw();

  return () => {
    alive = false; stop(); clearTimeout(liveT); io.disconnect(); ro.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    listeners.forEach((u) => u());
    mul.width = mul.height = glass.width = glass.height = 0;
  };
}
