import { clamp, reduced } from "../../js/core.js";

// Wind-up Toy Timer — the mainspring is the timer.
// Spring s (minutes stored) drives the walk through a governor: v = tanh(s / RUNDOWN) (minutes walked per minute), so the
// pace is constant while the spring is strong and decays exponentially in the last ~minute, like a real toy running down.
// ds/dt = −v and dx/dt = +v, so s + x is conserved: the flag where it stops is exact. Winding is a ratchet: each quarter
// turn of the key is a click that stores MIN_PER_CLICK; backwards does nothing. The body rides the gait on a damped tilt
// spring (θ'' = −ω²(θ − θ*) − 2ζωθ'), so steps rock it, clicks jolt it and the final stop rings down.

const W = 460, H = 380, MAX = 25, MIN_PER_CLICK = 1.25, RUNDOWN = 0.6, STEP_HZ = 3.2, WN = 16, ZETA = 0.28;
const TX0 = 76, TX1 = W - 40, TY = 282;
const trackX = (m) => TX0 + (m / MAX) * (TX1 - TX0);
const fmt = (m) => { const s = Math.max(0, Math.round(m * 60)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export default function mount(root) {
  const host = root.querySelector(".ma-wind-up-toy-progress");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const cv = q("[data-wt-canvas]"), leftEl = q("[data-wt-left]"), bar = q("[data-wt-bar]"), fill = q("[data-wt-fill]"), woundEl = q("[data-wt-wound]"), walkedEl = q("[data-wt-walked]"), paceEl = q("[data-wt-pace]");
  const windBtn = q("[data-wt-wind]"), goBtn = q("[data-wt-go]"), resetBtn = q("[data-wt-reset]"), metaEl = q("[data-wt-meta]"), live = q("[data-wt-live]"), demoEl = q("[data-wt-demo]");
  const g = cv.getContext("2d");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  const DEMO = Math.max(1, parseFloat(host.dataset.demo) || 1);
  if (demoEl) demoEl.textContent = DEMO >= 60 ? `demo · 1 min = ${60 / DEMO} s` : DEMO > 1 ? `demo · ×${DEMO}` : "real time";

  /* ---------- state ---------- */
  let s = 0, x = 0, held = false, total = 0, v = 0, phi = 0, th = 0, thv = 0, keyA = 0, keyDrag = 0, carry = null, lastMark = 0, running = false;
  let raf = 0, last = 0, visible = true, quiet = 0, rmTimer = 0, rmLast = 0;

  /* ---------- canvas ---------- */
  let cw = 0, ch = 0, dpr = 1, sc = 1, ox = 0, oy = 0, fg = "#f2f1ea";
  const resize = () => {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cw = r.width; ch = r.height;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    sc = Math.min(cw / W, ch / H); ox = (cw - W * sc) / 2; oy = (ch - H * sc) / 2; fg = getComputedStyle(host).color || fg;
    draw();
  };
  const ro = new ResizeObserver(resize); ro.observe(cv);

  const draw = () => {
    if (!cw) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
    // desk + minute ruler
    g.strokeStyle = fg; g.globalAlpha = 0.45; g.lineWidth = 1.2; g.beginPath(); g.moveTo(20, TY); g.lineTo(W - 20, TY); g.stroke();
    g.font = "500 9px ui-monospace, Menlo, monospace"; g.textAlign = "center"; g.fillStyle = fg;
    for (let m = 0; m <= MAX; m++) {
      const xx = trackX(m), major = m % 5 === 0;
      g.globalAlpha = major ? 0.45 : 0.18; g.beginPath(); g.moveTo(xx, TY + 4); g.lineTo(xx, TY + (major ? 13 : 8)); g.stroke();
      if (major) { g.globalAlpha = 0.5; g.fillText(`${m}′`, xx, TY + 26); }
    }
    g.globalAlpha = 0.4; g.textAlign = "left"; g.fillText("MINUTES ON THE DESK", 20, TY + 46); g.textAlign = "center";
    // walked trail
    g.globalAlpha = 1; g.strokeStyle = "#d0ff41"; g.lineWidth = 3; g.lineCap = "round";
    if (x > 0.01) { g.beginPath(); g.moveTo(trackX(0), TY + 1.5); g.lineTo(trackX(x), TY + 1.5); g.stroke(); }
    // the flag: where the spring will run out
    const fx = trackX(x + s);
    if (s > 0.01) {
      g.strokeStyle = fg; g.globalAlpha = 0.7; g.lineWidth = 1.2; g.beginPath(); g.moveTo(fx, TY); g.lineTo(fx, TY - 124); g.stroke(); g.globalAlpha = 1;
      g.fillStyle = "#d0ff41"; g.beginPath(); g.moveTo(fx, TY - 124); g.lineTo(fx + 26, TY - 117); g.lineTo(fx, TY - 110); g.closePath(); g.fill();
      g.fillStyle = fg; g.globalAlpha = 0.65; g.textAlign = "left"; g.fillText(`STOPS AT ${fmt(x + s)}`, fx + 5, TY - 130); g.globalAlpha = 1;
    }
    // shadow
    const bx = carry ? carry.x : trackX(x), bob = RM ? 0 : Math.abs(Math.sin(phi)) * 2.6 * Math.min(1, v * 1.4);
    g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.ellipse(bx, TY + 1, 48, 5.5, 0, 0, 7); g.fill();
    // the toy
    g.save(); g.translate(bx, TY - 20 - bob); g.rotate(th); g.scale(1.45, 1.45);
    // legs (ink), swinging opposite, pivot under the body
    const swing = RM ? 0 : Math.sin(phi) * 0.45 * Math.min(1, v * 1.6 + (held ? 0 : 0));
    const METAL = "#d9d6cb"; g.strokeStyle = METAL; g.lineWidth = 5.5; g.lineCap = "round";
    for (const [dx, sg] of [[-9, 1], [9, -1]]) {
      const a = sg * swing, lx = dx + Math.sin(a) * 12, ly = Math.cos(a) * 12;
      g.beginPath(); g.moveTo(dx, -2); g.lineTo(lx, ly); g.stroke();
      g.fillStyle = METAL; g.beginPath(); g.ellipse(lx + 3, ly + 1, 6.5, 3, 0, 0, 7); g.fill(); g.strokeStyle = "#171714"; g.lineWidth = 1; g.stroke(); g.strokeStyle = METAL; g.lineWidth = 5.5;
    }
    // body: tin box with a seam, lime, ink outline
    const rr = (x0, y0, w, h, r) => { g.beginPath(); g.moveTo(x0 + r, y0); g.arcTo(x0 + w, y0, x0 + w, y0 + h, r); g.arcTo(x0 + w, y0 + h, x0, y0 + h, r); g.arcTo(x0, y0 + h, x0, y0, r); g.arcTo(x0, y0, x0 + w, y0, r); g.closePath(); };
    const grd = g.createLinearGradient(0, -62, 0, -2); grd.addColorStop(0, "#e2ff7d"); grd.addColorStop(1, "#b4e22e");
    rr(-30, -62, 60, 60, 12); g.fillStyle = grd; g.fill(); g.strokeStyle = "#171714"; g.lineWidth = 2; g.stroke();
    g.strokeStyle = "rgba(23,23,20,.35)"; g.lineWidth = 1; g.beginPath(); g.moveTo(-30, -24); g.lineTo(30, -24); g.stroke();
    for (const px of [-22, -14, 14, 22]) { g.fillStyle = "rgba(23,23,20,.5)"; g.beginPath(); g.arc(px, -18, 1.3, 0, 7); g.fill(); }
    // face (it walks right)
    const blink = v > 0.05 || held ? 1 : 0.25;
    g.fillStyle = "#171714"; g.beginPath(); g.ellipse(10, -44, 4.2, 5 * blink, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(23, -44, 3.4, 4.4 * blink, 0, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(11.4, -46, 1.3, 0, 7); g.fill(); g.beginPath(); g.arc(24, -46, 1.1, 0, 7); g.fill();
    g.strokeStyle = "#171714"; g.lineWidth = 1.6; g.beginPath(); g.arc(17, -34, 4, 0.2, Math.PI - 0.2); g.stroke();
    // antenna
    g.strokeStyle = METAL; g.beginPath(); g.moveTo(-4, -62); g.lineTo(-4 - th * 30, -74); g.stroke(); g.fillStyle = "#d0ff41"; g.beginPath(); g.arc(-4 - th * 30, -76, 3.4, 0, 7); g.fill(); g.strokeStyle = "#171714"; g.lineWidth = 1; g.stroke();
    // butterfly key on its back, turning about the horizontal shaft
    const ka = keyA + keyDrag;
    g.strokeStyle = METAL; g.lineWidth = 3; g.beginPath(); g.moveTo(-30, -36); g.lineTo(-44, -36); g.stroke();
    const w1 = Math.cos(ka), w2 = Math.cos(ka + Math.PI);
    for (const ww of [w1, w2]) {
      const hgt = 15 * ww;
      g.fillStyle = ww > 0 ? "#f6f4ef" : "#a9a698"; g.strokeStyle = "#171714"; g.lineWidth = 1.2;
      g.beginPath(); g.ellipse(-47, -36 - hgt / 2 - Math.sign(hgt) * 1, 5, Math.abs(hgt) / 2 + 0.6, 0, 0, 7); g.fill(); g.stroke();
    }
    g.fillStyle = METAL; g.beginPath(); g.arc(-47, -36, 2.6, 0, 7); g.fill();
    g.restore();
    if (s < 0.01 && x < 0.01 && !carry) { g.fillStyle = fg; g.globalAlpha = 0.5; g.font = "500 9.5px ui-monospace, Menlo, monospace"; g.textAlign = "center"; g.fillText("DRAG TO WIND THE KEY", W / 2, 70); g.globalAlpha = 1; }
  };

  /* ---------- readouts ---------- */
  let lastRead = 0;
  const readouts = (force) => {
    const now = performance.now(); if (!force && now - lastRead < 100) return; lastRead = now;
    leftEl.textContent = fmt(s); woundEl.textContent = `${(Math.round(total * 100) / 100).toString()} min`; walkedEl.textContent = `${fmt(x)}`;
    const p = total > 0 ? clamp(x / (x + s || 1), 0, 1) : 0;
    fill.style.width = `${p * 100}%`; bar.setAttribute("aria-valuenow", String(Math.round(p * 100))); bar.setAttribute("aria-valuetext", `${fmt(s)} left`);
    paceEl.textContent = held ? "held" : s <= 0.01 ? (x > 0 ? "run down" : "idle") : v > 0.97 ? "governed" : "slowing";
    metaEl.textContent = held && s > 0 ? "held" : s > 0.01 ? (v > 0.97 ? "walking" : "running down") : x > 0 ? "run down" : "unwound";
    goBtn.textContent = held ? "Go" : "Hold";
  };

  /* ---------- simulation ---------- */
  const advance = (dtReal) => {
    // spring + distance in sim minutes, chunked so long gaps (offscreen, hidden tab) integrate honestly
    let left = dtReal * DEMO / 60;
    while (left > 1e-9) {
      const h = Math.min(left, 0.02); left -= h;
      v = held || carry ? 0 : Math.tanh(s / RUNDOWN);
      const ds = Math.min(s, v * h); s -= ds; x += ds;
      if (s < 0.004 && running) { s = 0; v = 0; running = false; done(); }
    }
    const m = Math.floor(x / 5); if (m > lastMark && running) { lastMark = m; say(`${m * 5} minutes in, ${fmt(s)} left.`); }
  };
  const done = () => {
    say(`Run down. ${fmt(x)} of focus.`); host.dispatchEvent(new CustomEvent("wt:done", { bubbles: true, detail: { minutes: x } }));
    thv += 0.9;   // the last shuffle
  };
  const animate = (dt) => {
    phi += 2 * Math.PI * STEP_HZ * Math.min(1, v * 1.2) * dt;
    const target = Math.sin(phi) * 0.07 * Math.min(1, v) + (v > 0.05 ? 0.04 : 0);
    thv += (-WN * WN * (th - target) - 2 * ZETA * WN * thv) * dt; th += thv * dt;
    keyA -= v * dt * (DEMO / 60) * ((2 * Math.PI) / 5);   // the key unwinds: one turn per 5 minutes
    if (carry) { carry.t += dt / 0.8; const e = carry.t >= 1 ? 1 : 1 - Math.pow(1 - carry.t, 3); carry.x = carry.from + (trackX(0) - carry.from) * e; if (carry.t >= 1) carry = null; }
  };
  const tick = (t) => {
    raf = 0;
    const dtReal = Math.max(0, (t - last) / 1000) || 1 / 60; last = t;
    advance(dtReal);
    const sub = Math.min(dtReal, 0.05), n = Math.ceil(sub / (1 / 240));
    for (let i = 0; i < n; i++) animate(sub / n);
    draw(); readouts();
    const calm = !running && !carry && Math.abs(th) < 0.002 && Math.abs(thv) < 0.01 && !drag;
    quiet = calm ? quiet + 1 : 0;
    if (quiet > 3) { readouts(true); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    quiet = 0;
    if (RM) { rmLoop(); return; }
    if (raf || !visible || document.hidden) return; last = performance.now(); raf = requestAnimationFrame(tick);
  };
  // reduced motion: no gait or rocking, the timer still runs, redrawn once a second
  const rmLoop = () => {
    if (rmTimer) return;
    rmLast = performance.now();
    const go = () => { rmTimer = 0; const now = performance.now(); advance((now - rmLast) / 1000); rmLast = now; th = 0; draw(); readouts(true); if (running && !held) rmTimer = later(go, 1000); };
    go();
  };

  /* ---------- actions ---------- */
  const clickIn = (n) => {
    const room = Math.max(0, MAX - x - s);
    const add = Math.min(room, n * MIN_PER_CLICK);
    if (add <= 0) { say("Fully wound."); thv -= 0.6; kick(); return 0; }
    s += add; total += add; keyA += (add / MIN_PER_CLICK) * (Math.PI / 2); thv -= 0.35 * Math.min(4, n); running = true;
    readouts(true); draw(); return add;
  };
  const wind = (m) => { const added = clickIn(Math.max(1, Math.round(m / MIN_PER_CLICK))); if (added) { say(`Wound ${fmt(s)}. ${held ? "Held." : "Walking."}`); } kick(); };
  const setHeld = (h) => { held = h; if (!held && s > 0) running = true; readouts(true); kick(); };
  const reset = () => {
    const from = trackX(x); s = 0; x = 0; total = 0; running = false; lastMark = 0; held = false; v = 0;
    if (!RM) carry = { t: 0, from, x: from };
    say("Reset. Spring empty."); readouts(true); draw(); kick();
  };
  on(windBtn, "click", () => wind(5));
  on(goBtn, "click", () => setHeld(!held));
  on(resetBtn, "click", reset);

  /* ---------- winding by hand ---------- */
  let drag = null;
  const toLocal = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - ox) / sc, y: (e.clientY - r.top - oy) / sc }; };
  on(cv, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch {}
    const p = toLocal(e), kx = trackX(x) - 68, ky = TY - 72;
    drag = { id: e.pointerId, around: Math.hypot(p.x - kx, p.y - ky) < 46, a0: Math.atan2(p.y - ky, p.x - kx), x0: p.x, acc: 0, kx, ky, wasHeld: held, moved: 0 };
    held = true; readouts(true); kick();
  });
  on(cv, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = toLocal(e); let d;
    if (drag.around) { const a = Math.atan2(p.y - drag.ky, p.x - drag.kx); d = a - drag.a0; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; drag.a0 = a; }
    else { d = (p.x - drag.x0) / 30; drag.x0 = p.x; }
    drag.moved += Math.abs(d);
    drag.acc = Math.max(0, drag.acc + d);                       // ratchet: no going back
    keyDrag = drag.acc % (Math.PI / 2);
    while (drag.acc >= Math.PI / 2) { drag.acc -= Math.PI / 2; keyDrag = drag.acc; clickIn(1); }
    kick();
  });
  const up = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag; drag = null; keyDrag = 0;
    if (d.moved < 0.1) { held = !d.wasHeld; } else held = false;
    if (s > 0 && !held) { running = true; say(`Wound ${fmt(s)}. Walking.`); }
    readouts(true); kick();
  };
  on(cv, "pointerup", up); on(cv, "pointercancel", up);
  on(cv, "keydown", (e) => {
    if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); clickIn(1); say(`${fmt(s)} on the spring.`); kick(); }
    else if (e.key === " " || e.key === "Enter") { e.preventDefault(); setHeld(!held); say(held ? "Held." : "Walking."); }
  });
  host.__wt = { wind, go: () => setHeld(false), hold: () => setHeld(true), reset, state: () => ({ s, x, v, held, running }) };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { resize(); kick(); } });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  resize(); readouts(true);

  return () => {
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    fill.style.width = "";
    delete host.__wt;
  };
}
