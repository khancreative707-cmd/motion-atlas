import { clamp, reduced } from "../../js/core.js";

// Kendama Confirm — confirming is landing the ball on the spike.
// Hand: stiff damped spring to the pointer; the ken tilts with hand velocity on its own spring. Ball: point mass with
// gravity on a one-sided string of length L from the ken's string post — when it's farther than L it is projected back
// and loses its outward relative velocity (an inelastic snap), when closer the string is slack. Orientation: the big hole
// sits opposite the string, so while taut the hole faces away from the ken; while slack the ball keeps spinning. Landing:
// ball just above the spike tip, near its axis, moving down relative to it, hole within CATCH of pointing at it.
// Anything else coming down onto the ken collides (capsules, against the ken's velocity) and bounces; on the way up the
// ball passes in front of the ken (2.5D).

const W = 360, H = 440, L = 112, R = 15, G = 1500, SUB = 1 / 480, CATCH = Math.cos((50 * Math.PI) / 180), CATCH_R = 10;
const HOME = { x: W / 2, y: 360 };

export default function mount(root) {
  const host = root.querySelector(".ma-kendama-confirm");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const cv = q("[data-kd-canvas]"), autoBtn = q("[data-kd-auto]"), undoBtn = q("[data-kd-undo]"), statusText = q("[data-kd-status-text]"), metaEl = q("[data-kd-meta]"), live = q("[data-kd-live]"), triesEl = q("[data-kd-tries]");
  const g = cv.getContext("2d");
  const RM = reduced();
  const ACTION = host.dataset.action || "Deploy";
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };
  if (RM) autoBtn.textContent = "Confirm deploy";

  /* ---------- state ---------- */
  const hand = { x: HOME.x, y: HOME.y, vx: 0, vy: 0, tx: HOME.x, ty: HOME.y };
  let tilt = 0, tiltV = 0;
  const ball = { x: HOME.x, y: HOME.y - 52 + L, vx: 0, vy: 0, a: Math.PI / 2, w: 0 };
  let spiked = false, wob = 0, wobV = 0, misses = 0, script = null, confirmed = false, nearT = 0, raf = 0, last = 0, acc = 0, visible = true, quiet = 0;

  const kenPt = (dy, dx = 0) => { const c = Math.cos(tilt), s = Math.sin(tilt); return { x: hand.x + dx * c - dy * s, y: hand.y + dx * s + dy * c }; };
  const kenVel = (p) => ({ x: hand.vx - tiltV * (p.y - hand.y), y: hand.vy + tiltV * (p.x - hand.x) });
  const tipP = () => kenPt(-112), postP = () => kenPt(-52), axis = () => ({ x: Math.sin(tilt), y: -Math.cos(tilt) });

  /* ---------- canvas ---------- */
  let cw = 0, ch = 0, dpr = 1, sc = 1, ox = 0, oy = 0, fg = "#f2f1ea";
  const resize = () => {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cw = r.width; ch = r.height;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    sc = Math.min(cw / W, ch / H); ox = (cw - W * sc) / 2; oy = (ch - H * sc) / 2; fg = getComputedStyle(host).color || fg; draw();
  };
  const ro = new ResizeObserver(resize); ro.observe(cv);
  const draw = () => {
    if (!cw) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
    // faint target ring above the spike while waiting
    const t = tipP();
    if (!spiked) { g.strokeStyle = "#d0ff41"; g.globalAlpha = 0.22 + 0.18 * Math.min(1, nearT * 4); g.setLineDash([3, 5]); g.beginPath(); g.arc(t.x, t.y - R + 4, R + 6, 0, 7); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
    // string: catenary-ish sag when slack (quadratic through a lowered midpoint)
    const p = postP(), d = Math.hypot(ball.x - p.x, ball.y - p.y), slack = Math.max(0, L - d);
    const sx = ball.x - Math.cos(ball.a) * R, sy = ball.y - Math.sin(ball.a) * R;
    g.strokeStyle = fg; g.globalAlpha = 0.6; g.lineWidth = 1.1; g.beginPath(); g.moveTo(p.x + 6, p.y);
    g.quadraticCurveTo((p.x + sx) / 2, (p.y + sy) / 2 + slack * 0.7, sx, sy); g.stroke(); g.globalAlpha = 1;
    // ken
    g.save(); g.translate(hand.x, hand.y); g.rotate(tilt);
    g.fillStyle = "#e9e5d8"; g.strokeStyle = "#171714"; g.lineWidth = 1.4;
    g.beginPath(); g.roundRect(-7, -48, 14, 70, 5); g.fill(); g.stroke();                    // handle (ken)
    g.beginPath(); g.roundRect(-34, -64, 68, 16, 7); g.fill(); g.stroke();                  // sarado (cross piece)
    g.beginPath(); g.ellipse(-34, -56, 5, 11, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.ellipse(34, -56, 4, 9, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-5, -64); g.lineTo(-3.4, -100); g.lineTo(0, -112); g.lineTo(3.4, -100); g.lineTo(5, -64); g.closePath(); g.fill(); g.stroke();   // spike
    g.fillStyle = "#d0ff41"; g.fillRect(-7, 6, 14, 5);
    g.fillStyle = "#171714"; g.beginPath(); g.arc(6, -52, 1.8, 0, 7); g.fill();
    g.restore();
    // ball, lime with an ink band and the big hole
    g.save(); g.translate(ball.x, ball.y); g.rotate(ball.a);
    const gr = g.createRadialGradient(-5, -6, 1, 0, 0, R + 1); gr.addColorStop(0, "#efffb0"); gr.addColorStop(0.5, "#d0ff41"); gr.addColorStop(1, "#8fb522");
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.strokeStyle = "#171714"; g.lineWidth = 1.2; g.stroke();
    g.strokeStyle = "rgba(23,23,20,.55)"; g.lineWidth = 2.2; g.beginPath(); g.ellipse(0, 0, 4, R - 0.5, 0, 0, 7); g.stroke();
    g.fillStyle = "#171714"; g.beginPath(); g.ellipse(R - 2.5, 0, 2.6, 5.5, 0, 0, 7); g.fill();     // big hole (local +x)
    g.restore();
    if (spiked) { g.fillStyle = fg; g.globalAlpha = 0.6; g.font = "500 9.5px ui-monospace, Menlo, monospace"; g.textAlign = "center"; g.fillText(confirmed ? "LANDED · CONFIRMED" : "LANDED", W / 2, 34); g.globalAlpha = 1; }
    else if (!script && Math.hypot(ball.vx, ball.vy) < 5) { g.fillStyle = fg; g.globalAlpha = 0.45; g.font = "500 9.5px ui-monospace, Menlo, monospace"; g.textAlign = "center"; g.fillText("JERK THE KEN UP · OR PRESS ENTER", W / 2, 34); g.globalAlpha = 1; }
  };

  /* ---------- physics ---------- */
  const capsule = (a, b, rad) => {
    const ex = b.x - a.x, ey = b.y - a.y, l2 = ex * ex + ey * ey, t = clamp(((ball.x - a.x) * ex + (ball.y - a.y) * ey) / l2, 0, 1);
    const px = a.x + ex * t, py = a.y + ey * t, dx = ball.x - px, dy = ball.y - py, d = Math.hypot(dx, dy), min = R + rad;
    if (d >= min || d < 1e-6) return;
    const nx = dx / d, ny = dy / d; ball.x = px + nx * min; ball.y = py + ny * min;
    const kv = kenVel({ x: px, y: py }), rvx = ball.vx - kv.x, rvy = ball.vy - kv.y, vn = rvx * nx + rvy * ny;
    if (vn < 0) { ball.vx -= 1.5 * vn * nx; ball.vy -= 1.5 * vn * ny; ball.w += (rvx * -ny + rvy * nx) / R * 0.3; }
  };
  const step = (h) => {
    if (script) runScript(h);
    const k = 1100, c = 2 * 0.9 * Math.sqrt(k);
    hand.vx += (k * (hand.tx - hand.x) - c * hand.vx) * h; hand.vy += (k * (hand.ty - hand.y) - c * hand.vy) * h;
    hand.x += hand.vx * h; hand.y += hand.vy * h;
    tiltV += (-260 * (tilt - clamp(hand.vx * 0.0006, -0.35, 0.35)) - 16 * tiltV) * h; tilt += tiltV * h;
    if (spiked) {
      wobV += (-120 * wob - 3.5 * wobV - (hand.vx * 0 + tiltV) * 0) * h - (hand.vx - (hand.lvx || 0)) * 0.0009; wob += wobV * h; hand.lvx = hand.vx;
      const t = tipP(), ax = axis(), a = Math.atan2(ax.y, ax.x) + wob;
      ball.x = t.x + Math.cos(a) * (R - 6); ball.y = t.y + Math.sin(a) * (R - 6); ball.a = a + Math.PI; ball.vx = hand.vx; ball.vy = hand.vy; ball.w = 0;
      if (Math.abs(wob) > 0.9) knockOff();
      return;
    }
    ball.vy += G * h; ball.vx *= 1 - 0.05 * h; ball.vy *= 1 - 0.05 * h;
    ball.x += ball.vx * h; ball.y += ball.vy * h;
    // string
    const p = postP(), dx = ball.x - p.x, dy = ball.y - p.y, d = Math.hypot(dx, dy);
    if (d > L) {
      const nx = dx / d, ny = dy / d; ball.x = p.x + nx * L; ball.y = p.y + ny * L;
      const pv = kenVel(p), vr = (ball.vx - pv.x) * nx + (ball.vy - pv.y) * ny;
      if (vr > 0) { ball.vx -= vr * nx; ball.vy -= vr * ny; }
      // string + pivot friction: a hanging swing dies in a couple of seconds, a free flight is untouched
      ball.vx += (pv.x - ball.vx) * 1.6 * h; ball.vy += (pv.y - ball.vy) * 1.6 * h * 0.2;
      const target = Math.atan2(ny, nx), da = Math.atan2(Math.sin(target - ball.a), Math.cos(target - ball.a));
      ball.w += (da * 260 - ball.w * 24) * h;
    } else ball.w *= 1 - 0.3 * h;
    ball.a += ball.w * h;
    // landing?
    const t = tipP(), ax = axis(), rx = ball.x - t.x, ry = ball.y - t.y, along = rx * ax.x + ry * ax.y, across = Math.abs(rx * ax.y - ry * ax.x);
    const kv = kenVel(t), vrel = (ball.vx - kv.x) * ax.x + (ball.vy - kv.y) * ax.y, hole = { x: Math.cos(ball.a), y: Math.sin(ball.a) }, aligned = -(hole.x * ax.x + hole.y * ax.y);
    nearT = along > 0 && along < 80 && across < 30 ? Math.min(1, nearT + h * 3) : Math.max(0, nearT - h * 2);
    if (along > 0 && along < R + 4 && across < CATCH_R && vrel < 0 && aligned > CATCH) { land(); return; }
    // collisions with the ken
    // 2.5D: the ball travels in front of the ken on the way up; only coming down onto the spike or cups does it meet wood
    if (vrel < 0 && along > -10) { capsule(kenPt(-64), kenPt(-112), 2.5); capsule(kenPt(-56, -34), kenPt(-56, 34), 8); }
    if (along > 0 && along < R + 3 && across < R && vrel < -60 && !nearMiss) { nearMiss = true; misses++; triesEl.textContent = `${misses} miss${misses === 1 ? "" : "es"}`; say(aligned > CATCH ? "Off the side of the spike." : "Hole wasn't facing the spike."); later(() => { nearMiss = false; }, 600); }
  };
  let nearMiss = false;
  const land = () => {
    spiked = true; wob = 0; wobV = 0; script = null; nearT = 0;
    if (!confirmed) {
      confirmed = true; host.classList.add("is-done"); statusText.textContent = `${ACTION} · confirmed`; metaEl.textContent = "landed";
      undoBtn.disabled = false; autoBtn.disabled = true;
      say(`Landed. ${ACTION} confirmed. Knock it off within 5 seconds to undo.`);
      host.dispatchEvent(new CustomEvent("kd:confirm", { bubbles: true, detail: { action: ACTION } }));
      later(() => { if (confirmed) { undoBtn.disabled = true; statusText.textContent = `${ACTION} · shipped`; metaEl.textContent = "shipped"; } }, 5000);
    }
  };
  const knockOff = () => {
    if (!spiked) return;
    spiked = false; ball.vx = hand.vx + (Math.random() < 0.5 ? -1 : 1) * 160; ball.vy = hand.vy - 380; ball.w = 14;
    if (confirmed && !undoBtn.disabled) {
      confirmed = false; host.classList.remove("is-done"); statusText.textContent = "not deployed · undone"; metaEl.textContent = "undone";
      undoBtn.disabled = true; autoBtn.disabled = false; say("Knocked off. Deploy cancelled.");
      host.dispatchEvent(new CustomEvent("kd:undo", { bubbles: true }));
    }
    kick();
  };

  /* ---------- the trick, performed ---------- */
  const runScript = (h) => {
    script.t += h; const t = script.t;
    if (t < 0.5) {                                                                        // settle: let the swing die first
      hand.tx = HOME.x; hand.ty = HOME.y; script.wait = (script.wait || 0) + h;
      const swinging = Math.hypot(ball.vx, ball.vy) > 25 || Math.abs(ball.x - hand.x) > 5;
      if (swinging && script.wait < 3.5) script.t = Math.min(script.t, 0.3);
    }
    else if (t < 0.6) { hand.ty = HOME.y - ((t - 0.5) / 0.1) * 120; }                     // the jerk
    else if (t < 1.7) { hand.ty = HOME.y - 120 + Math.min(1, (t - 0.6) / 0.5) * 40; hand.tx = clamp(ball.x + ball.vx * 0.04, 60, W - 60); }   // get under it, cushion
    else { script = null; hand.tx = HOME.x; hand.ty = HOME.y; }
  };
  const auto = () => {
    if (RM) { if (!confirmed) { spiked = true; ball.a = -Math.PI / 2; land(); place(); } return; }
    if (spiked) return;
    script = { t: Math.hypot(ball.vx, ball.vy) < 30 && Math.abs(ball.x - hand.x) < 6 ? 0.42 : 0 }; metaEl.textContent = "performing"; kick();
  };
  const place = () => { const t = tipP(); ball.x = t.x; ball.y = t.y - (R - 6); draw(); };
  on(autoBtn, "click", auto);
  on(undoBtn, "click", () => { if (RM) { confirmed = false; spiked = false; host.classList.remove("is-done"); statusText.textContent = "not deployed · undone"; undoBtn.disabled = true; autoBtn.disabled = false; ball.x = HOME.x; ball.y = HOME.y - 52 + L; ball.a = Math.PI / 2; draw(); say("Deploy cancelled."); return; } knockOff(); });

  /* ---------- the hand ---------- */
  let drag = null;
  const toLocal = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - ox) / sc, y: (e.clientY - r.top - oy) / sc }; };
  on(cv, "pointerdown", (e) => {
    if (e.button > 0 || RM) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch {}
    const p = toLocal(e); drag = { id: e.pointerId, dx: hand.x - p.x, dy: hand.y - p.y }; script = null; kick();
  });
  on(cv, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return; const p = toLocal(e);
    hand.tx = clamp(p.x + drag.dx, 40, W - 40); hand.ty = clamp(p.y + drag.dy, 150, H - 30); kick();
  });
  const up = (e) => { if (!drag || (e && e.pointerId !== drag.id)) return; drag = null; later(() => { if (!drag && !script) { hand.tx = HOME.x; hand.ty = HOME.y; kick(); } }, 900); };
  on(cv, "pointerup", up); on(cv, "pointercancel", up);
  on(cv, "keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!e.repeat) auto(); }
    else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !RM) { e.preventDefault(); hand.tx = clamp(hand.tx + (e.key === "ArrowLeft" ? -24 : 24), 40, W - 40); kick(); later(() => { if (!drag && !script) { hand.tx = HOME.x; kick(); } }, 700); }
  });
  host.__kd = { auto, knock: knockOff, state: () => ({ spiked, confirmed, misses, ball: { x: ball.x, y: ball.y, a: ball.a } }) };

  /* ---------- loop ---------- */
  const busy = () => script || drag || Math.hypot(ball.vx - (spiked ? hand.vx : 0), ball.vy - (spiked ? hand.vy : 0)) > 4 || Math.abs(hand.tx - hand.x) + Math.abs(hand.ty - hand.y) > 0.3 || Math.abs(hand.vx) + Math.abs(hand.vy) > 2 || Math.abs(tiltV) > 0.02 || Math.abs(wobV) > 0.02 || Math.abs(ball.w) > 0.05 || nearT > 0;
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.034, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt; while (acc >= SUB) { step(SUB); acc -= SUB; }
    draw();
    quiet = busy() ? 0 : quiet + 1;
    if (quiet > 8) return;
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden || RM) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(tick); };

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { resize(); kick(); } });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  resize();

  return () => {
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    host.classList.remove("is-done"); undoBtn.disabled = true; autoBtn.disabled = false;
    delete host.__kd;
  };
}
