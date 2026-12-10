import { clamp, reduced } from "../../js/core.js";

// Bead Curtain — six verlet strands hung from a rail. Points have previous positions (no velocity state), each step:
// x += (x - px) * damping + g*dt²; then 5 passes of distance constraints; the pointer is a moving circle that shoves
// beads along its own velocity plus a radial push. The last point of each strand carries the nav button.

const SEG = 15, G = 1500, DAMP = 0.985, ITER = 5;

export default function mount(root) {
  const host = root.querySelector(".ma-bead-curtain");
  if (!host) return () => {};
  const stage = host.querySelector("[data-bc-stage]"), cv = host.querySelector(".bc-canvas"), ctx = cv.getContext("2d");
  const items = [...host.querySelectorAll("[data-bc-item]")];
  const room = host.querySelector("[data-bc-room]"), titleEl = host.querySelector("[data-bc-title]"), subEl = host.querySelector("[data-bc-sub]"), kick = host.querySelector("[data-bc-kicker]"), idx = host.querySelector("[data-bc-index]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 0, H = 0, dpr = 1, strands = [], raf = 0, last = 0, visible = true, t0 = 0, sel = 0;
  const ptr = { x: -999, y: -999, vx: 0, vy: 0, down: false, on: false, t: 0 };
  const beadCols = ["#efe7cf", "#b9b2a0", "#efe7cf", "#d0ff41"];

  const build = () => {
    const r = stage.getBoundingClientRect(); W = r.width; H = r.height;
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const n = items.length, gap = W / (n + 1), len = Math.max(8, Math.min(15, Math.floor((H - 50) / SEG)));
    const w = clamp(gap - 4, 34, 92); stage.style.setProperty("--bc-w", w + "px");
    strands = items.map((el, i) => {
      const k = len - ((i * 5) % 3) * 2, x = gap * (i + 1), pts = [];
      for (let j = 0; j <= k; j++) pts.push({ x, y: 4 + j * SEG, px: x, py: 4 + j * SEG });
      return { ax: x, pts, el, phase: i * 1.7 };
    });
    frame(0, true);
  };

  const step = (h, time) => {
    let energy = 0;
    for (const s of strands) {
      const p = s.pts;
      for (let j = 1; j < p.length; j++) {
        const a = p[j], vx = (a.x - a.px) * DAMP, vy = (a.y - a.py) * DAMP;
        a.px = a.x; a.py = a.y; a.x += vx; a.y += vy + G * h * h;
        if (ptr.on && Math.hypot(ptr.vx, ptr.vy) > 60) {
          const dx = a.x - ptr.x, dy = a.y - ptr.y, d2 = dx * dx + dy * dy, R = 44;
          if (d2 < R * R) { const d = Math.sqrt(d2) || 1, f = 1 - d / R; a.x += (dx / d) * f * 3.2 + ptr.vx * h * f * 0.55; a.y += ptr.vy * h * f * 0.2; }
        }
        energy += Math.abs(vx) + Math.abs(vy);
      }
      for (let it = 0; it < ITER; it++) {
        p[0].x = s.ax; p[0].y = 4;
        for (let j = 0; j < p.length - 1; j++) {
          const a = p[j], b = p[j + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, diff = (d - SEG) / d;
          if (j === 0) { b.x -= dx * diff; b.y -= dy * diff; } else { a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; }
        }
      }
      // neighbours shove each other so pendants don't overlap
    }
    for (let i = 0; i < strands.length - 1; i++) {
      const a = strands[i].pts, b = strands[i + 1].pts, m = Math.min(a.length, b.length);
      for (let j = 1; j < m; j++) { const d = b[j].x - a[j].x; if (d < 14) { const c = (14 - d) * 0.5; a[j].x -= c; b[j].x += c; } }
    }
    return energy;
  };

  const frame = (time, still) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const dark = document.documentElement.dataset.theme !== "light";
    ctx.strokeStyle = dark ? "rgba(239,231,207,.35)" : "rgba(23,23,20,.4)"; ctx.lineWidth = 1;
    strands.forEach((s, i) => {
      const p = s.pts;
      ctx.beginPath(); ctx.moveTo(p[0].x, p[0].y); for (let j = 1; j < p.length; j++) ctx.lineTo(p[j].x, p[j].y); ctx.stroke();
      for (let j = 1; j < p.length - 1; j++) {
        ctx.fillStyle = beadCols[(j + i) % 4 === 3 && (j + i) % 3 === 0 ? 3 : (j + i) % 3 === 1 ? 1 : 0];
        if (!dark && ctx.fillStyle === "#efe7cf") ctx.fillStyle = "#cfc6ac";
        ctx.beginPath(); ctx.arc(p[j].x, p[j].y, 5, 0, 6.2832); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.arc(p[j].x - 1.6, p[j].y - 1.8, 1.4, 0, 6.2832); ctx.fill();
      }
      const e = p[p.length - 1], pr = p[p.length - 2], ang = Math.atan2(e.x - pr.x, e.y - pr.y);
      s.el.style.transform = `translate3d(${e.x}px, ${e.y}px, 0) rotate(${(-ang * 57.3).toFixed(2)}deg)`;
      s.el.style.transformOrigin = "50% 0";
    });
  };

  const loop = (t) => {
    raf = 0; if (!visible || document.hidden) { last = 0; return; }
    const dt = last ? Math.min(0.033, (t - last) / 1000) : 0.016; last = t;
    if (ptr.on && t - ptr.t > 90) { ptr.vx = ptr.vy = 0; }
    let n = Math.max(1, Math.ceil(dt / (1 / 120))), e = 0; const h = dt / n; while (n--) e = step(h, t);
    frame(t);
    if (e > 0.5 || (ptr.on && Math.hypot(ptr.vx, ptr.vy) > 60)) raf = requestAnimationFrame(loop); else last = 0;
  };
  const wake = () => { if (!raf && visible && !document.hidden && !RM) raf = requestAnimationFrame(loop); };

  const nudge = (i, f = 1) => { const s = strands[i]; if (!s) return; for (let j = 1; j < s.pts.length; j++) s.pts[j].px -= (j / s.pts.length) * 7 * f; wake(); };

  const choose = (i, user) => {
    const el = items[i]; if (!el) return;
    items.forEach((b) => b.removeAttribute("aria-current")); el.setAttribute("aria-current", "true"); sel = i;
    titleEl.innerHTML = el.dataset.title; subEl.textContent = el.dataset.sub || ""; kick.textContent = "Room " + String(i + 1).padStart(2, "0"); idx.textContent = String(i + 1).padStart(2, "0") + " / " + String(items.length).padStart(2, "0");
    room.classList.remove("is-swap"); void room.offsetWidth; room.classList.add("is-swap");
    if (RM) { const s = strands[i]; for (let j = 1; j < s.pts.length; j++) { s.pts[j].px = s.pts[j].x - (j / s.pts.length) * 2; } step(1 / 60, 0); frame(0); } else nudge(i, user ? 2.4 : 1.2);
    host.dispatchEvent(new CustomEvent("bc:select", { bubbles: true, detail: { room: el.dataset.room, index: i } }));
  };

  items.forEach((el, i) => {
    on(el, "click", () => choose(i, true));
    on(el, "keydown", (e) => {
      const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0; if (!d) return;
      e.preventDefault(); const j = (i + d + items.length) % items.length; items[j].focus(); nudge(j, 0.8);
    });
    on(el, "focus", () => nudge(i, 0.5));
  });

  const rel = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  on(stage, "pointermove", (e) => {
    const [x, y] = rel(e), now = performance.now(), dt = Math.max(8, now - ptr.t) / 1000;
    ptr.vx = clamp((x - ptr.x) / dt, -2500, 2500) * (ptr.on ? 1 : 0); ptr.vy = clamp((y - ptr.y) / dt, -2500, 2500) * (ptr.on ? 1 : 0);
    ptr.x = x; ptr.y = y; ptr.t = now; ptr.on = true; wake();
  });
  const off = () => { ptr.on = false; ptr.vx = ptr.vy = 0; wake(); };
  on(stage, "pointerleave", off); on(stage, "pointercancel", off);
  on(stage, "pointerup", (e) => { if (e.pointerType !== "mouse") off(); });

  const ro = new ResizeObserver(build); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) wake(); });
  build(); room.classList.remove("is-swap");
  if (!RM) { t0 = 1; strands.forEach((_, i) => nudge(i, 0.5 + (i % 3) * 0.3)); }
  return () => { offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); raf = 0; };
}
