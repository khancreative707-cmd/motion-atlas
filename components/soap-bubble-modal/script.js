import { clamp, reduced } from "../../js/core.js";

// Soap-bubble Modal — the dialog is a soap bubble. It is blown out of the button that opened it, its outline is a sum
// of Rayleigh shape modes (n = 2..6, ω_n ∝ √(n(n−1)(n+2)), so low modes wobble slowly and high ones shiver fast),
// dragging it stretches mode 2 toward your finger, and the film colour is real thin-film interference:
// I(λ) = 1 − cos(4π·n·h/λ) for red/green/blue, with thickness h draining downward under gravity, swirling, and thinning
// to black at the top the longer it is open. Dismissing pops it: a hole opens from the touch point, the film retracts
// behind a bright rim and flings droplets.

const MODES = [2, 3, 4, 5, 6];
const TAU = Math.PI * 2;
const LAM = [650, 532, 450], NF = 1.33;
let uid = 0;

export default function mount(root) {
  const host = root.querySelector(".ma-soap-bubble-modal");
  if (!host) return () => {};
  const cv = host.querySelector("[data-sb-canvas]"), bubble = host.querySelector("[data-sb-bubble]"), scrim = host.querySelector("[data-sb-scrim]");
  const openBtn = host.querySelector("[data-sb-open]"), popBtn = host.querySelector("[data-sb-pop]"), laterBtn = host.querySelector("[data-sb-later]");
  const title = host.querySelector("[data-sb-title]"), live = host.querySelector("[data-sb-live]"), readout = host.querySelector("[data-sb-readout]");
  const img = host.querySelector("[data-sb-img]");
  img.src = new URL("../../assets/img/glass-sm.webp", import.meta.url).href;
  const tid = `sb-title-${++uid}`; title.id = tid; bubble.setAttribute("aria-labelledby", tid);
  const RM = reduced();
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const GW = small ? 72 : 104;
  const g = cv.getContext("2d");
  const film = document.createElement("canvas"); film.width = film.height = GW;
  const fg = film.getContext("2d"); const fimg = fg.createImageData(GW, GW), fpx = fimg.data;
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 600, H = 500, dpr = 1, R0 = 200;
  const st = { open: false, popping: false, pop: 0, px: 0, py: 0, age: 0, t: 0, grow: 0, gv: 0 };
  const c = { x: 0, y: 0, vx: 0, vy: 0, hx: 0, hy: 0 };     // centre and its home
  const a = MODES.map(() => ({ c: 0, s: 0, vc: 0, vs: 0 }));
  const drops = [];
  let drag = null, raf = 0, last = 0, visible = true, ticking = false, lastFilm = -1, lastFocus = null;

  const resize = () => {
    const r = host.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    R0 = Math.min(W * 0.46, H * 0.4, 230); c.hx = W / 2; c.hy = H / 2 + 6;
    bubble.style.width = bubble.style.height = Math.round(R0 * 2) + "px";
    if (st.open && !drag) { c.x = c.hx; c.y = c.hy; }
    draw(true);
  };
  const radius = (th) => {
    let r = 1; for (let i = 0; i < MODES.length; i++) { const n = MODES[i]; r += a[i].c * Math.cos(n * th) + a[i].s * Math.sin(n * th); }
    return r;
  };

  const physics = (dt) => {
    st.t += dt; if (st.open) st.age += dt;
    // blowing: radius grows on an underdamped spring out of the wand
    const gT = st.open && !st.popping ? 1 : st.grow;
    st.gv += ((gT - st.grow) * 120 - st.gv * 11) * dt; st.grow += st.gv * dt;
    // centre: spring to home or to the finger
    const tx = drag ? drag.x - drag.ox : c.hx, ty = drag ? drag.y - drag.oy : c.hy;
    const k = drag ? 260 : 70, d = drag ? 20 : 9;
    const ax = (tx - c.x) * k - c.vx * d, ay = (ty - c.y) * k - c.vy * d;
    c.vx += ax * dt; c.vy += ay * dt; c.x += c.vx * dt; c.y += c.vy * dt;
    // Rayleigh modes; inertia of the film drives mode 2 along the acceleration, dragging stretches it toward the finger
    const R = R0 * Math.max(0.05, st.grow);
    const w0 = 7.5;
    for (let i = 0; i < MODES.length; i++) {
      const n = MODES[i], w = w0 * Math.sqrt(n * (n - 1) * (n + 2) / 8), z = 0.06 + 0.02 * i;
      let fc = 0, fs = 0;
      if (n === 2) {
        const amag = Math.hypot(ax, ay), aa = Math.atan2(ay, ax), f = -Math.min(0.18, amag / (R * 60)) * 0.5;
        fc += f * Math.cos(2 * aa) * w * w; fs += f * Math.sin(2 * aa) * w * w;
      }
      a[i].vc += (-w * w * a[i].c - 2 * z * w * a[i].vc + fc) * dt; a[i].vs += (-w * w * a[i].s - 2 * z * w * a[i].vs + fs) * dt;
      a[i].c += a[i].vc * dt; a[i].s += a[i].vs * dt;
      a[i].c = clamp(a[i].c, -0.16, 0.16); a[i].s = clamp(a[i].s, -0.16, 0.16);
    }
    if (st.popping) {
      st.pop += dt / 0.3;
      const hx = st.px, hy = st.py, front = st.pop * R * 2.3;
      // droplets flung off the retracting rim
      const want = small ? 22 : 40;
      if (drops.length < want && st.pop < 1) for (let j = 0; j < 3; j++) {
        const th = Math.random() * TAU, x = hx + Math.cos(th) * front, y = hy + Math.sin(th) * front;
        const dx = x - c.x, dy = y - c.y, rr = Math.hypot(dx, dy);
        if (rr < R * radius(Math.atan2(dy, dx)) && rr > R * 0.75) { const sp = 260 + Math.random() * 260; drops.push({ x, y, vx: Math.cos(th) * sp + c.vx, vy: Math.sin(th) * sp + c.vy, life: 1, r: 1 + Math.random() * 1.8, hue: Math.random() }); }
      }
      if (st.pop >= 1.15) finishPop();
    }
    for (let i = drops.length - 1; i >= 0; i--) { const p = drops[i]; p.vy += 900 * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.5; if (p.life <= 0) drops.splice(i, 1); }
  };

  // thin-film interference on a small field, upscaled
  const paintFilm = () => {
    const t = st.t, age = Math.min(1, st.age / 40);
    let i = 0;
    for (let y = 0; y < GW; y++) {
      const ny = (y / (GW - 1)) * 2 - 1;
      for (let x = 0; x < GW; x++, i += 4) {
        const nx = (x / (GW - 1)) * 2 - 1, r2 = nx * nx + ny * ny;
        if (r2 > 1.02) { fpx[i + 3] = 0; continue; }
        const r = Math.sqrt(r2), sw = 0.9 * Math.sin(t * 0.35 + r * 3.2) * (1 - r);
        const cs = Math.cos(sw), sn = Math.sin(sw), xw = nx * cs - ny * sn, yw = nx * sn + ny * cs;
        const down = (yw + 1) / 2;
        let h = 70 + 860 * down ** 1.5 + (150 * Math.sin(5.2 * xw + 3.1 * yw + t * 0.7 + 1.4 * Math.sin(2.3 * yw - t * 0.4)) + 70 * Math.sin(9 * yw - 4 * xw - t * 1.1)) * (0.35 + down);
        h -= age * 160 * (1 - down) ** 2;                       // drainage: the cap thins to black film as it ages
        h = Math.max(0, h);
        let s = 0;
        for (let c2 = 0; c2 < 3; c2++) { const I = 0.5 - 0.5 * Math.cos((4 * Math.PI * NF * h) / LAM[c2]); fpx[i + c2] = 40 + I * 215; s += I; }
        const fres = 0.32 + 0.68 * r2 * r2;
        fpx[i + 3] = clamp((0.1 + 0.3 * (s / 3)) * fres * 255 + (r > 0.96 ? 70 : 0), 0, 255);
      }
    }
    fg.putImageData(fimg, 0, 0);
  };

  const outline = (R) => {
    g.beginPath();
    for (let i = 0; i <= 96; i++) { const th = (i / 96) * TAU, r = R * radius(th); const x = c.x + Math.cos(th) * r, y = c.y + Math.sin(th) * r; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath();
  };

  const draw = (force) => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const R = R0 * Math.max(0.0, st.grow);
    if ((st.open || st.popping) && R > 2 && st.pop < 1.1) {
      if (force || Math.floor(st.t * 30) !== lastFilm) { paintFilm(); lastFilm = Math.floor(st.t * 30); }
      g.save(); outline(R); g.clip();
      if (st.popping) { g.beginPath(); g.rect(0, 0, W, H); g.arc(st.px, st.py, st.pop * R * 2.3, 0, TAU); g.clip("evenodd"); }
      // faint interior lens tint so text sits on something
      const lens = g.createRadialGradient(c.x, c.y, R * 0.2, c.x, c.y, R);
      lens.addColorStop(0, "rgba(23,23,20,.42)"); lens.addColorStop(0.7, "rgba(23,23,20,.22)"); lens.addColorStop(1, "rgba(246,244,239,.04)"); g.fillStyle = lens; g.fillRect(c.x - R * 1.3, c.y - R * 1.3, R * 2.6, R * 2.6);
      g.globalCompositeOperation = "screen";
      g.drawImage(film, c.x - R * 1.16, c.y - R * 1.16, R * 2.32, R * 2.32);
      g.globalCompositeOperation = "source-over";
      // window reflection + small catch light
      g.fillStyle = "rgba(255,255,252,.07)"; g.beginPath(); g.ellipse(c.x - R * 0.46, c.y - R * 0.52, R * 0.3, R * 0.12, -0.7, 0, TAU); g.fill();
      g.fillStyle = "rgba(255,255,252,.32)"; g.beginPath(); g.ellipse(c.x - R * 0.55, c.y - R * 0.6, R * 0.07, R * 0.022, -0.7, 0, TAU); g.fill();
      g.restore();
      if (!st.popping) { outline(R); g.lineWidth = 1; g.strokeStyle = "rgba(246,244,239,.28)"; g.stroke(); }
      else {
        // retracting rim: bright thickened edge where the hole meets the film
        g.save(); outline(R); g.clip(); g.beginPath(); g.arc(st.px, st.py, st.pop * R * 2.3, 0, TAU);
        g.lineWidth = 2.4; g.strokeStyle = "rgba(255,255,250,.85)"; g.stroke(); g.lineWidth = 7; g.strokeStyle = "rgba(208,255,65,.12)"; g.stroke(); g.restore();
      }
      const sx = 1 + a[0].c * 0.9, sy = 1 - a[0].c * 0.9;
      bubble.style.transform = `translate(${(c.x - R0).toFixed(1)}px, ${(c.y - R0).toFixed(1)}px) scale(${(st.grow * sx).toFixed(3)}, ${(st.grow * sy).toFixed(3)})`;
    }
    for (const p of drops) { g.fillStyle = `hsla(${(p.hue * 360) | 0}, 80%, 80%, ${(p.life * 0.9).toFixed(2)})`; g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fill(); }
    const cap = Math.max(0, Math.round(70 - 160 * Math.min(1, st.age / 40)));
    readout.textContent = st.popping ? "film · popped" : st.open ? (cap > 0 ? `film · cap ${cap} nm` : "film · black, fragile") : "film · resting";
  };

  const moving = () => drops.length > 0 || st.popping || Math.abs(st.gv) > 0.002 || Math.abs((st.open ? 1 : 0) - st.grow) > 0.002 || Math.hypot(c.vx, c.vy) > 0.5 || a.some((m) => Math.abs(m.vc) + Math.abs(m.vs) > 0.002) || !!drag;
  const tick = (now) => {
    raf = 0; if (!visible) return; ticking = true;
    let dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const n = Math.max(1, Math.ceil(dt / (1 / 120))); for (let i = 0; i < n; i++) physics(dt / n);
    draw(false); ticking = false;
    // an open bubble keeps swirling (that's the film being alive), but at 30 fps when nothing else moves
    if (moving()) raf = requestAnimationFrame(tick);
    else if (st.open) { idleT = setTimeout(() => { idleT = 0; if (!raf && visible) raf = requestAnimationFrame(tick); }, 28); }
    else last = 0;
  };
  let idleT = 0;
  const kick = () => { if (RM) { draw(true); return; } if (!raf && !idleT && visible && !ticking) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; clearTimeout(idleT); idleT = 0; };

  /* ---------- open / pop ---------- */
  const focusables = () => [popBtn, laterBtn];
  const open = () => {
    if (st.open) return;
    resize();
    lastFocus = document.activeElement;
    const hr = host.getBoundingClientRect(), br = openBtn.getBoundingClientRect();
    st.open = true; st.popping = false; st.pop = 0; st.age = 0; drops.length = 0;
    c.x = br.left - hr.left + br.width / 2; c.y = br.top - hr.top + br.height / 2; c.vx = 0; c.vy = 0;
    st.grow = RM ? 1 : 0.06; st.gv = 0;
    a.forEach((m, i) => { m.c = m.s = 0; m.vc = (i === 0 ? 0.9 : 0.35) * (Math.random() - 0.5) * 2; m.vs = (i === 1 ? 0.5 : 0.2) * (Math.random() - 0.5) * 2; });
    if (RM) { c.x = c.hx; c.y = c.hy; a.forEach((m) => { m.vc = m.vs = 0; }); }
    bubble.hidden = false; host.classList.add("is-open"); host.classList.remove("is-popping");
    live.textContent = "What's new dialog opened.";
    popBtn.focus({ preventScroll: true });
    kick();
  };
  const pop = (x, y) => {
    if (!st.open || st.popping) return;
    const R = R0 * st.grow;
    if (x == null) { const th = -2.2; x = c.x + Math.cos(th) * R * radius(th); y = c.y + Math.sin(th) * R * radius(th); }
    st.px = x; st.py = y; st.pop = 0; st.popping = true;
    host.classList.add("is-popping"); host.classList.remove("is-open");
    live.textContent = "Popped. Dialog closed.";
    if (RM) { finishPop(); draw(true); return; }
    kick();
  };
  const finishPop = () => {
    st.open = false; st.popping = false; st.grow = 0; st.gv = 0; st.pop = 0;
    bubble.hidden = true; host.classList.remove("is-popping", "is-open");
    if (bubble.contains(document.activeElement) || document.activeElement === document.body) (lastFocus && lastFocus.isConnected && lastFocus !== document.body && host.contains(lastFocus) ? lastFocus : openBtn).focus({ preventScroll: true });
  };

  on(openBtn, "click", open);
  on(popBtn, "click", (e) => { pop(e.detail ? e.clientX - host.getBoundingClientRect().left : null, e.detail ? e.clientY - host.getBoundingClientRect().top : null); });
  on(laterBtn, "click", () => pop(null));
  on(scrim, "click", (e) => { const r = host.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; const dx = x - c.x, dy = y - c.y, th = Math.atan2(dy, dx), R = R0 * st.grow * radius(th); pop(c.x + Math.cos(th) * R, c.y + Math.sin(th) * R); });
  on(host, "keydown", (e) => {
    if (!st.open || st.popping) return;
    if (e.key === "Escape") { e.preventDefault(); pop(null); }
    else if (e.key === "Tab") { const f = focusables(), i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
  });

  // drag the film (not the buttons); poke = local impulse projected on the shape modes
  const rel = (e) => { const r = host.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  on(bubble, "pointerdown", (e) => {
    if (e.target.closest("button") || st.popping) return;
    const p = rel(e); drag = { x: p.x, y: p.y, ox: p.x - c.x, oy: p.y - c.y, id: e.pointerId, moved: 0 };
    bubble.setPointerCapture?.(e.pointerId); bubble.classList.add("is-drag");
    const th = Math.atan2(p.y - c.y, p.x - c.x);
    a.forEach((m, i) => { const n = MODES[i]; m.vc -= 0.35 * Math.cos(n * th) / (1 + i * 0.4); m.vs -= 0.35 * Math.sin(n * th) / (1 + i * 0.4); });
    kick();
  });
  on(bubble, "pointermove", (e) => { if (!drag || e.pointerId !== drag.id) return; const p = rel(e); drag.moved += Math.hypot(p.x - drag.x, p.y - drag.y); drag.x = p.x; drag.y = p.y; if (RM) { c.x = p.x - drag.ox; c.y = p.y - drag.oy; } kick(); });
  const up = (e) => { if (!drag || e.pointerId !== drag.id) return; drag = null; bubble.classList.remove("is-drag"); if (RM) { c.x = c.hx; c.y = c.hy; } kick(); };
  on(bubble, "pointerup", up); on(bubble, "pointercancel", up);

  const ro = new ResizeObserver(resize); ro.observe(host);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  resize();

  return () => {
    offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); stop();
    host.classList.remove("is-open", "is-popping"); bubble.hidden = true; bubble.style.transform = "";
  };
}
