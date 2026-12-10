import { clamp, reduced } from "../../js/core.js";

// Spiral Stair Scroll — 24 wedge treads, 16 per turn, round a newel, drawn in oblique projection
// P(θ, r, z) = (cx + r cos θ, y0 − z + k·r sin θ), back half → newel → front half, each half depth-sorted.
// Walker position s (treads) chases scroll progress·N on a damped spring (ζ .85) with a footfall bob per tread;
// each tread's lift is its own under-damped spring that pops when the walker passes it.

const N = 24, PER = 16, DTH = (Math.PI * 2) / PER, K = 0.34;

export default function mount(root) {
  const host = root.querySelector(".ma-spiral-stair-scroll");
  if (!host) return () => {};
  const $ = (s) => host.querySelector(s);
  const cv = $("[data-st-canvas]"), view = $("[data-st-view]"), nav = $("[data-st-nav]"), metaEl = $("[data-st-meta]"), live = $("[data-st-live]");
  const ctx = cv.getContext("2d");
  const secs = [...host.querySelectorAll("[data-st-sec]")];
  const RM = reduced();
  const offs = []; const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 300, H = 380, dpr = 1, cx = 150, R = 120, r0 = 20, rise = 10, y0 = 300, th0 = Math.PI * 0.55;
  let s = 0, sv = 0, S = 0, raf = 0, last = 0, visible = true, col = {}, landSteps = [], curSec = -1, drag = null;
  const L = new Float32Array(N), LV = new Float32Array(N);

  const btns = secs.map((sec, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "st-land"; b.textContent = `0${i + 1} ${sec.dataset.stSec}`;
    on(b, "click", () => { view.scrollTo({ top: sec.offsetTop - 8, behavior: RM ? "auto" : "smooth" }); });
    nav.appendChild(b); return b;
  });

  const readCol = () => {
    const cs = getComputedStyle(host), g = (n, f) => (cs.getPropertyValue(n).trim() || f);
    col = { fg: g("--ma-fg", "#f2f1ea"), sub: g("--ma-fg-subtle", "#8a877b"), line: g("--ma-border-strong", "#3a3a35"), el: g("--ma-elevated", "#24241f"), surf: g("--ma-surface", "#1c1c19"), sig: g("--ma-signal", "#d0ff41") };
  };
  const layout = () => {
    const r = cv.getBoundingClientRect(); W = Math.max(120, r.width); H = Math.max(120, r.height);
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    R = Math.min(W * 0.36, H * 0.4, 135); r0 = R * 0.15; cx = W / 2;
    rise = (H - 2 * R * K - 50) / (N + 2); y0 = H - R * K - 12;
    const max = Math.max(1, view.scrollHeight - view.clientHeight);
    landSteps = secs.map((sec) => clamp(Math.round((sec.offsetTop / max) * N), 0, N - 1));
    readCol(); onScroll(true); draw();
  };

  const P = (th, r, z) => [cx + r * Math.cos(th), y0 - z + K * r * Math.sin(th)];
  const tread = (i) => {
    const a = th0 + i * DTH, b = a + DTH * 0.94, z = (i + 1) * rise + L[i] * rise * 0.55, t = rise * 0.5;
    const outer = [], inner = []; for (let k = 0; k <= 4; k++) { const th = a + ((b - a) * k) / 4; outer.push(P(th, R, z)); inner.push(P(th, r0, z)); }
    const reached = s >= i + 0.5, cur = Math.floor(s) === i && s > 0.02, lift = L[i];
    // side face (the tread's nosing thickness), then the top
    ctx.beginPath(); outer.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    for (let k = 4; k >= 0; k--) ctx.lineTo(outer[k][0], outer[k][1] + t);
    ctx.closePath(); ctx.fillStyle = reached ? col.sub : col.el; ctx.globalAlpha = reached ? 0.8 : 1; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = col.line; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); outer.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); for (let k = 4; k >= 0; k--) ctx.lineTo(inner[k][0], inner[k][1]); ctx.closePath();
    ctx.fillStyle = cur ? col.sig : reached ? col.fg : col.surf; ctx.globalAlpha = cur ? 1 : reached ? 0.72 + lift * 0.14 : 1; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = reached ? "rgba(23,23,20,.35)" : col.line; ctx.stroke();
    if (landSteps.includes(i)) { const [x, y] = P(a + DTH * 0.47, R - 7, z); ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fillStyle = reached ? "#171714" : col.sig; ctx.fill(); }
  };
  const rail = (front) => {
    ctx.beginPath(); let started = false;
    for (let u = 0; u <= N * 4; u++) {
      const th = th0 + (u / 4) * DTH, z = (u / 4 + 1) * rise + rise * 2.6, f = Math.sin(th) >= 0;
      if (f !== front) { started = false; continue; }
      const [x, y] = P(th, R + 3, z); if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = col.sub; ctx.lineWidth = 1.5; ctx.stroke();
  };
  const walker = () => {
    const th = th0 + s * DTH + DTH * 0.47, fr = s - Math.floor(s), bob = RM ? 0 : Math.sin(Math.PI * fr) * rise * 0.9;
    const z = (Math.floor(s) + 1) * rise + rise * 0.55 + bob + 5;
    const [x, y] = P(th, (R + r0) / 2 + 8, z);
    ctx.beginPath(); ctx.ellipse(x, y + 5 + bob * 0.2, 6, 2.2, 0, 0, 7); ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 2, 5.5, 0, 7); ctx.fillStyle = "#171714"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = col.sig; ctx.stroke();
  };
  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    // floor disc
    ctx.beginPath(); ctx.ellipse(cx, y0, R + 12, (R + 12) * K, 0, 0, 7); ctx.strokeStyle = col.line; ctx.setLineDash([2, 5]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
    const order = Array.from({ length: N }, (_, i) => i), key = (i) => Math.sin(th0 + (i + 0.47) * DTH);
    const back = order.filter((i) => key(i) < 0).sort((a, b) => key(a) - key(b) || a - b);
    const front = order.filter((i) => key(i) >= 0).sort((a, b) => key(a) - key(b) || a - b);
    const wBack = Math.sin(th0 + s * DTH + DTH * 0.47) < 0;
    rail(false); back.forEach(tread); if (wBack) walker();
    const top = y0 - (N + 2) * rise - 20; ctx.fillStyle = col.el; ctx.fillRect(cx - r0 * 0.55, top, r0 * 1.1, y0 - top);
    ctx.strokeStyle = col.line; ctx.strokeRect(cx - r0 * 0.55 + 0.5, top + 0.5, r0 * 1.1 - 1, y0 - top - 1);
    ctx.beginPath(); ctx.ellipse(cx, top, r0 * 0.55, r0 * 0.55 * K, 0, 0, 7); ctx.fillStyle = col.sub; ctx.fill();
    front.forEach(tread); if (!wBack) walker(); rail(true);
  };

  const tick = (now) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016); last = now;
    for (let k = 0; k < 3; k++) {
      const h = dt / 3;
      sv += (26 * (S - s) - 2 * Math.sqrt(26) * 0.85 * sv) * h; s += sv * h;
      for (let i = 0; i < N; i++) { const t = s >= i + 0.5 ? 1 : 0; LV[i] += (190 * (t - L[i]) - 2 * Math.sqrt(190) * 0.38 * LV[i]) * h; L[i] += LV[i] * h; }
    }
    draw(); hud();
    let busy = Math.abs(S - s) > 0.002 || Math.abs(sv) > 0.01;
    for (let i = 0; i < N && !busy; i++) if (Math.abs(LV[i]) > 0.01 || Math.abs(L[i] - (s >= i + 0.5 ? 1 : 0)) > 0.003) busy = true;
    if (busy) raf = requestAnimationFrame(tick); else { s = S; sv = 0; for (let i = 0; i < N; i++) { L[i] = s >= i + 0.5 ? 1 : 0; LV[i] = 0; } draw(); hud(); last = 0; }
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); };
  const hud = () => { const st = clamp(Math.round(s), 0, N); metaEl.textContent = `step ${String(st).padStart(2, "0")} / ${N} · ${Math.round((S / N) * 100)}%`; };

  function onScroll(quiet) {
    const max = Math.max(1, view.scrollHeight - view.clientHeight), p = clamp(view.scrollTop / max, 0, 1); S = p * N;
    let c = 0; secs.forEach((sec, i) => { if (sec.offsetTop - 60 <= view.scrollTop) c = i; }); if (p > 0.995) c = secs.length - 1;
    if (c !== curSec) {
      curSec = c; btns.forEach((b, i) => b.setAttribute("aria-current", String(i === c)));
      if (quiet !== true) { live.textContent = `Landing ${c + 1}: ${secs[c].dataset.stSec}.`; host.dispatchEvent(new CustomEvent("ss:landing", { bubbles: true, detail: { index: c, title: secs[c].dataset.stSec } })); }
    }
    if (RM) { s = S; for (let i = 0; i < N; i++) L[i] = s >= i + 0.5 ? 1 : 0; draw(); hud(); } else wake();
  }
  on(view, "scroll", onScroll, { passive: true });

  on(cv, "pointerdown", (e) => { if (e.button > 0) return; drag = { id: e.pointerId, y: e.clientY, st: view.scrollTop }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
  on(cv, "pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const max = view.scrollHeight - view.clientHeight, span = (N + 1) * rise;
    view.scrollTop = clamp(drag.st + ((drag.y - e.clientY) / span) * max, 0, max);
  });
  const up = (e) => { if (drag && drag.id === e.pointerId) drag = null; };
  on(cv, "pointerup", up); on(cv, "pointercancel", up);
  on(host, "pointerenter", () => { readCol(); if (!raf) draw(); });

  const ro = new ResizeObserver(layout); ro.observe(cv); ro.observe(view);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) wake(); });
  const mo = new MutationObserver(() => { readCol(); draw(); }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
  layout(); s = S;
  return () => { offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); mo.disconnect(); cancelAnimationFrame(raf); raf = 0; nav.innerHTML = ""; };
}
