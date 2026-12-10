import { clamp, reduced } from "../../js/core.js";

// Kite Reading Progress — scroll pays out line; the kite rides the wind window.
// Line length L follows reading progress (eased, so a fast scroll is a reel spinning). A kite on a line of length L in
// wind w sits on the arc of the wind window at elevation θ(w) = 0.5 + 0.55·tanh(w) (more wind → higher lift/drag → higher
// and further overhead); the kite body is a damped spring toward that point plus cross-wind buffeting, with a hard
// |P − A| ≤ L tether. Wind is an Ornstein–Uhlenbeck process (mean-reverting noise) whose variance fades once the reader
// stops, so the kite settles and the loop sleeps. The line is a 22-node verlet chain pinned at reel and kite, under
// gravity and downwind drag, with a little slack, so it sags into a catenary and bows; the tail is a free verlet ribbon.

const NL = 22, NT = 12;

export default function mount(root) {
  const host = root.querySelector(".ma-kite-scroll");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const sky = q("[data-ks-sky]"), cv = q("[data-ks-canvas]"), flagsEl = q("[data-ks-flags]"), read = q("[data-ks-read]");
  const readout = q("[data-ks-readout]"), windEl = q("[data-ks-wind]"), chapEl = q("[data-ks-chap]"), live = q("[data-ks-live]");
  const ctx = cv.getContext("2d");
  if (!ctx) return () => {};
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const sections = [...read.querySelectorAll("[data-ks-chapter]")];

  let W = 0, H = 0, dpr = 1, Ax = 0, Ay = 0, Lmin = 50, Lmax = 300, fg = "#f2f1ea";
  let p = 0, L = 60, Lv = 0, reel = 0, w = 1, wGust = 0, sigma = 1, lastAct = 0, clock = 0, chap = -1, scrollV = 0, lastScroll = 0, lastScrollT = 0;
  let Px = 0, Py = 0, Vx = 0, Vy = 0;
  const lx = new Float32Array(NL + 1), ly = new Float32Array(NL + 1), lpx = new Float32Array(NL + 1), lpy = new Float32Array(NL + 1);
  const tx = new Float32Array(NT), ty = new Float32Array(NT), tpx = new Float32Array(NT), tpy = new Float32Array(NT);
  let raf = 0, last = 0, visible = true, dead = false;

  let E0 = 0.5;
  const elev = (wind) => E0 + 0.55 * Math.tanh(wind);
  const lenFor = (pp) => Lmin + (Lmax - Lmin) * pp;
  const target = () => { const th = elev(w); return [Ax + L * Math.cos(th), Ay - L * Math.sin(th)]; };
  const resetBodies = () => {
    const [x, y] = target(); Px = x; Py = y; Vx = Vy = 0;
    for (let i = 0; i <= NL; i++) { const t = i / NL; lx[i] = lpx[i] = Ax + (Px - Ax) * t; ly[i] = lpy[i] = Ay + (Py - Ay) * t; }
    for (let i = 0; i < NT; i++) { tx[i] = tpx[i] = Px - i * 6; ty[i] = tpy[i] = Py + 14 + i * 7; }
    for (let k = 0; k < 80; k++) chain(1 / 60, true);
  };

  // ---------- simulation ----------
  const chain = (dt, settle) => {
    const g = 260 * dt * dt, drag = (settle ? w : w + wGust) * 26 * dt * dt;
    const d = Math.hypot(Px - Ax, Py - Ay), rest = (d / NL) * (1 + 0.035 / (0.4 + w));
    for (let i = 1; i < NL; i++) { const vx = (lx[i] - lpx[i]) * 0.96, vy = (ly[i] - lpy[i]) * 0.96; lpx[i] = lx[i]; lpy[i] = ly[i]; lx[i] += vx + drag; ly[i] += vy + g; }
    lx[0] = Ax; ly[0] = Ay; lx[NL] = Px; ly[NL] = Py;
    for (let it = 0; it < 10; it++) for (let i = 0; i < NL; i++) {
      const dx = lx[i + 1] - lx[i], dy = ly[i + 1] - ly[i], dd = Math.hypot(dx, dy) || 1e-6, f = (dd - rest) / dd;
      const a = i === 0 ? 0 : 0.5, b = i + 1 === NL ? 0 : 0.5, s = a + b || 1;
      lx[i] += dx * f * (a / s); ly[i] += dy * f * (a / s); lx[i + 1] -= dx * f * (b / s); ly[i + 1] -= dy * f * (b / s);
    }
    // tail
    const ang = kiteAngle();
    const tailX = Px + Math.sin(ang) * 15, tailY = Py + Math.cos(ang) * 15;
    const tg = 520 * dt * dt, tw = (w + wGust) * 340 * dt * dt;
    for (let i = 1; i < NT; i++) { const vx = (tx[i] - tpx[i]) * 0.93, vy = (ty[i] - tpy[i]) * 0.93; tpx[i] = tx[i]; tpy[i] = ty[i]; tx[i] += vx + tw * (0.6 + 0.4 * Math.sin(clock * 9 + i * 0.9)); ty[i] += vy + tg + Math.sin(clock * 7 - i * 0.8) * tw * 0.5; }
    tx[0] = tailX; ty[0] = tailY;
    for (let it = 0; it < 4; it++) for (let i = 0; i < NT - 1; i++) {
      const dx = tx[i + 1] - tx[i], dy = ty[i + 1] - ty[i], dd = Math.hypot(dx, dy) || 1e-6, f = (dd - 7) / dd;
      if (i === 0) { tx[1] -= dx * f; ty[1] -= dy * f; } else { tx[i] += dx * f * 0.5; ty[i] += dy * f * 0.5; tx[i + 1] -= dx * f * 0.5; ty[i + 1] -= dy * f * 0.5; }
    }
  };
  const kiteAngle = () => { // rotation of the kite's spine from vertical: leans with the line, wobbles with cross-wind velocity
    const lineA = Math.atan2(Px - lx[NL - 2], -(Py - ly[NL - 2])); // angle of the line at the kite, from vertical
    return clamp(lineA * 0.45 + Vx * 0.0016, -1, 1);
  };

  const step = (dt) => {
    clock += dt;
    const idle = (performance.now() - lastAct) / 1000;
    const sTarget = idle > 4 ? 0 : 1; sigma += (sTarget - sigma) * (1 - Math.exp(-dt * (sTarget ? 3 : 0.8)));
    // OU wind: mean 1, gust term mean 0
    w += (1 - w) * dt * 0.5 + sigma * Math.sqrt(dt) * (Math.random() - 0.5) * 0.9;
    wGust += -wGust * dt * 1.8 + sigma * Math.sqrt(dt) * (Math.random() - 0.5) * 2.2 + Math.min(1.5, Math.abs(scrollV) * 0.00045) * dt * 4;
    w = clamp(w, 0.35, 2); wGust = clamp(wGust, -0.6, 1.4);
    scrollV *= Math.exp(-dt * 4);
    // line length chases progress (reel inertia)
    const Lt = lenFor(p); Lv += ((Lt - L) * 40 - Lv * 11) * dt; const dL = Lv * dt; L += dL; reel += dL / 9;
    // kite
    const th = elev(w + wGust * 0.6), Tx = Ax + L * Math.cos(th), Ty = Ay - L * Math.sin(th);
    const buffet = sigma * 60 * (Math.sin(clock * 1.7) * 0.6 + Math.sin(clock * 3.9 + 1) * 0.4) * (0.4 + wGust);
    Vx += ((Tx - Px) * 22 - Vx * 7 + buffet) * dt; Vy += ((Ty - Py) * 22 - Vy * 7 + buffet * 0.3) * dt;
    Px += Vx * dt; Py += Vy * dt;
    const d = Math.hypot(Px - Ax, Py - Ay); if (d > L) { const k = L / d; Px = Ax + (Px - Ax) * k; Py = Ay + (Py - Ay) * k; const nx = (Px - Ax) / L, ny = (Py - Ay) / L, vr = Vx * nx + Vy * ny; if (vr > 0) { Vx -= vr * nx; Vy -= vr * ny; } }
    Py = Math.max(16, Py);
    chain(dt, false);
    return Math.abs(Vx) + Math.abs(Vy) + Math.abs(Lv) + sigma * 50 + Math.abs(wGust) * 20 + Math.abs(w - 1) * 10;
  };

  // ---------- draw ----------
  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = fg; ctx.fillStyle = fg;
    // altitude grid
    ctx.globalAlpha = 0.12; ctx.lineWidth = 1; ctx.setLineDash([2, 5]); ctx.beginPath();
    for (let y = Ay - 60; y > 20; y -= 60) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(W, Math.round(y) + 0.5); }
    ctx.stroke(); ctx.setLineDash([]);
    // ground
    ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.moveTo(0, Ay + 12.5); ctx.lineTo(W, Ay + 12.5); ctx.stroke();
    // line
    ctx.globalAlpha = 0.8; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(lx[0], ly[0]);
    for (let i = 1; i <= NL; i++) ctx.lineTo(lx[i], ly[i]); ctx.stroke();
    // tail with bows
    ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.moveTo(tx[0], ty[0]); for (let i = 1; i < NT; i++) ctx.lineTo(tx[i], ty[i]); ctx.stroke();
    ctx.globalAlpha = 1;
    for (let i = 2; i < NT; i += 3) { const a = Math.atan2(ty[i + 1 < NT ? i + 1 : i] - ty[i - 1], tx[i + 1 < NT ? i + 1 : i] - tx[i - 1]); ctx.save(); ctx.translate(tx[i], ty[i]); ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = i % 2 ? "#d0ff41" : fg; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-5, -3); ctx.lineTo(-5, 3); ctx.closePath(); ctx.moveTo(0, 0); ctx.lineTo(5, -3); ctx.lineTo(5, 3); ctx.closePath(); ctx.fill(); ctx.restore(); }
    // kite
    const a = kiteAngle(), s = clamp(W / 380, 0.75, 1.1);
    ctx.save(); ctx.translate(Px, Py); ctx.rotate(a); ctx.scale(s, s);
    ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
    ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(16, -6); ctx.lineTo(0, 15); ctx.lineTo(-16, -6); ctx.closePath(); ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "rgba(23,23,20,.14)"; ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(16, -6); ctx.lineTo(0, 15); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#171714"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(0, 15); ctx.moveTo(-16, -6); ctx.quadraticCurveTo(0, -12 - wGust * 3, 16, -6); ctx.stroke();
    ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(16, -6); ctx.lineTo(0, 15); ctx.lineTo(-16, -6); ctx.closePath(); ctx.stroke();
    ctx.restore();
    // reel
    ctx.save(); ctx.translate(Ax, Ay); ctx.strokeStyle = fg; ctx.fillStyle = fg; ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 6.2832); ctx.stroke();
    ctx.rotate(reel); ctx.beginPath(); for (let k = 0; k < 3; k++) { const t = k * 2.094; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(t) * 9, Math.sin(t) * 9); } ctx.stroke();
    ctx.restore(); ctx.globalAlpha = 1;
    ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.arc(Ax, Ay, 2.6, 0, 6.2832); ctx.fill();
  };

  // ---------- reading ----------
  const meters = () => Math.round(12 + p * 108);
  const progress = () => {
    const max = read.scrollHeight - read.clientHeight; p = max > 0 ? clamp(read.scrollTop / max, 0, 1) : 0;
    let c = 0; const top = read.scrollTop + read.clientHeight * 0.38;
    sections.forEach((s, i) => { if (s.offsetTop - read.offsetTop <= top) c = i; });
    if (p > 0.985) c = sections.length - 1;
    readout.textContent = `${Math.round(p * 100)}% · ${meters()} m`;
    if (c !== chap) {
      chap = c; const name = sections[c].dataset.ksChapter;
      chapEl.textContent = `${String(c + 1).padStart(2, "0")} / ${String(sections.length).padStart(2, "0")} · ${name}`;
      flags.forEach((f, i) => (i === c ? f.setAttribute("aria-current", "true") : f.removeAttribute("aria-current")));
      if (lastScrollT) live.textContent = `Chapter ${c + 1}: ${name}, ${Math.round(p * 100)}% read.`;
    }
  };
  const sectionP = (s) => { const max = read.scrollHeight - read.clientHeight; return max > 0 ? clamp((s.offsetTop - read.offsetTop - 8) / max, 0, 1) : 0; };
  const flags = sections.map((s, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "ks-flag";
    b.textContent = `${String(i + 1).padStart(2, "0")} ${s.dataset.ksChapter}`; b.setAttribute("aria-label", `Go to chapter ${i + 1}: ${s.dataset.ksChapter}`);
    const go = () => { const max = read.scrollHeight - read.clientHeight; read.scrollTo({ top: sectionP(s) * max, behavior: RM ? "auto" : "smooth" }); };
    b.addEventListener("click", go); offs.push(() => b.removeEventListener("click", go));
    flagsEl.appendChild(b); return b;
  });
  const placeFlags = () => { const th0 = elev(1); sections.forEach((s, i) => { const y = Ay - lenFor(sectionP(s)) * Math.sin(th0); flags[i].style.top = `${clamp(y, 18, H - 18).toFixed(1)}px`; flags[i].style.left = "10px"; flags[i].style.right = "auto"; }); };

  // ---------- loop ----------
  const tick = (now) => {
    raf = 0;
    if (!visible || dead) return;
    const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now;
    const e = step(dt); draw();
    windEl.textContent = `wind ${Math.round((w + Math.max(0, wGust)) * 12)} km/h →`;
    if (e > 0.6 || performance.now() - lastAct < 5200) raf = requestAnimationFrame(tick);
  };
  function kick() { if (!raf && visible && !RM && !dead && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } }
  const staticDraw = () => { L = lenFor(p); w = 1; wGust = 0; resetBodies(); draw(); windEl.textContent = "wind 12 km/h →"; };

  on(read, "scroll", () => {
    const now = performance.now(), dtS = Math.max(16, now - (lastScrollT || now - 16));
    scrollV = (read.scrollTop - lastScroll) / dtS * 1000; lastScroll = read.scrollTop; lastScrollT = now; lastAct = now;
    progress(); if (RM) staticDraw(); else kick();
  }, { passive: true });
  on(sky, "pointermove", () => { lastAct = performance.now(); kick(); });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(); });
  const resize = () => {
    const r = sky.getBoundingClientRect(); if (r.width < 2) return;
    W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    fg = getComputedStyle(sky).color || fg;
    Ax = W * (W < 420 ? 0.36 : 0.32); Ay = H - 26;
    E0 = W / H < 1 ? 0.72 : 0.5;
    Lmin = Math.min(54, H * 0.2); Lmax = Math.max(Lmin + 20, Math.min((Ay - 34) / Math.sin(E0 + 0.55), (W - Ax - 26) / Math.cos(E0 + 0.25)));
    progress(); placeFlags(); L = lenFor(p); resetBodies(); draw(); lastAct = performance.now(); kick();
  };
  let roT = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(roT); roT = requestAnimationFrame(resize); });
  ro.observe(sky); ro.observe(read);

  resize(); progress();
  if (RM) staticDraw(); else { lastAct = performance.now(); kick(); }
  return () => { dead = true; offs.forEach((f) => f()); io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(roT); raf = 0; };
}
