import { clamp, reduced } from "../../js/core.js";

// Paper Airplane — the throw is the nondimensional phugoid of a glider (Lanchester):
//   v' = -sin(g) - D v²     g' = (v² - cos g) / v        (v = speed / trim speed, g = flight path angle)
// integrated offline for a random launch (v0, g0, drag), then mapped onto the vector from Send to Outbox by
// scaling x and shearing y so the landing is exact while the swoops stay physical. The plane's pitch follows g.

const FLIGHT = 1.9;

export default function mount(root) {
  const host = root.querySelector(".ma-paper-airplane");
  if (!host) return () => {};
  const stage = host.querySelector("[data-pa-stage]"), cv = host.querySelector(".pa-canvas"), ctx = cv.getContext("2d");
  const form = host.querySelector("[data-pa-form]"), field = host.querySelector("[data-pa-field]"), send = host.querySelector("[data-pa-send]");
  const status = host.querySelector("[data-pa-status]"), left = host.querySelector("[data-pa-left]"), countEl = host.querySelector("[data-pa-count]"), box = host.querySelector("[data-pa-outbox]");
  const RM = reduced();
  const offs = []; const timers = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 0, H = 0, dpr = 1, raf = 0, visible = true, flying = null, count = 0, stack = [];

  const layout = () => {
    const r = stage.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); draw(0);
  };
  const rect = (el) => { const s = stage.getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height }; };

  const trajectory = (dx, dy) => {
    const v0 = 0.95 + Math.random() * 0.5, g0 = (-0.1 - Math.random() * 0.5), D = 0.02 + Math.random() * 0.05, h = 0.01;
    let v = v0, g = g0, X = 0, Y = 0; const pts = [[0, 0, g]];
    for (let i = 0; i < 2000 && X < 7; i++) { v += (-Math.sin(g) - D * v * v) * h; g += ((v * v - Math.cos(g)) / v) * h; v = Math.max(0.3, v); X += v * Math.cos(g) * h; Y += v * Math.sin(g) * h; if (i % 4 === 0) pts.push([X, -Y, g]); }
    const [Xf, Yf] = pts[pts.length - 1], sx = dx / Xf;
    return pts.map(([x, y, a], i) => { const f = x / Xf; return { x: x * sx, y: y * sx * 0.55 + (dy - Yf * sx * 0.55) * f, a }; });
  };

  const plane = (x, y, pitch, roll, s, alpha = 1) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(pitch); ctx.globalAlpha = alpha; ctx.scale(s, s);
    const wing = Math.cos(roll), dark = document.documentElement.dataset.theme !== "light";
    // side-on fold: fuselage keel, two wing triangles whose vertical extent breathes with roll
    ctx.fillStyle = "#efe7cf"; ctx.strokeStyle = "rgba(23,23,20,.5)"; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-14, -3 * wing - 2); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = dark ? "#b9b2a0" : "#d8cfb4";
    ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-14, 10 * wing + 2); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#d0ff41"; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(8, 2); ctx.lineTo(10, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  };

  const draw = (t) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const o = rect(box), dark = document.documentElement.dataset.theme !== "light";
    stack.forEach((p, i) => plane(o.x + 30 + i * 18, o.y + o.h - 16, -0.12 + (i % 2) * 0.08, 0.2, 0.7));
    if (!flying) return;
    const f = flying, k = clamp(t / f.dur, 0, 1), i = Math.min(f.path.length - 1, k * (f.path.length - 1)), i0 = Math.floor(i), i1 = Math.min(f.path.length - 1, i0 + 1), m = i - i0;
    const P = (j) => f.path[j], x = f.x0 + P(i0).x + (P(i1).x - P(i0).x) * m, y = f.y0 + P(i0).y + (P(i1).y - P(i0).y) * m;
    ctx.setLineDash([3, 5]); ctx.strokeStyle = dark ? "rgba(239,231,207,.35)" : "rgba(23,23,20,.4)"; ctx.lineWidth = 1; ctx.beginPath();
    for (let j = 0; j <= i0; j++) { const px = f.x0 + P(j).x, py = f.y0 + P(j).y; j ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]);
    const a = (P(i0).a + (P(i1).a - P(i0).a) * m), sc = 0.9 + Math.sin(k * Math.PI) * 0.5, fold = clamp(t / 260, 0, 1);
    plane(x, y, -Math.atan2(P(i1).y - P(i0).y, P(i1).x - P(i0).x) * 0.9 - a * 0.1, k * 9 + 0.3, sc * (0.4 + fold * 0.6), clamp((1 - k) * 8, 0, 1));
  };

  const loop = (now) => {
    raf = 0; if (!flying) return;
    if (!visible || document.hidden) { flying.pause = now; raf = requestAnimationFrame(loop); return; }
    if (flying.pause) { flying.start += now - flying.pause; flying.pause = 0; }
    const t = now - flying.start; draw(t);
    if (t >= flying.dur) { land(); return; }
    raf = requestAnimationFrame(loop);
  };

  const setStatus = (s) => { status.textContent = s; };
  const upd = () => { left.textContent = String(140 - field.value.length); send.disabled = !!flying || !field.value.trim(); };
  const land = () => {
    const text = field.value.trim(); flying = null; stack.push(1); if (stack.length > 4) stack.shift(); count++;
    countEl.textContent = String(count).padStart(2, "0") + " sent"; box.classList.remove("is-in"); void box.offsetWidth; box.classList.add("is-in");
    setStatus("Delivered"); form.classList.remove("is-folding"); field.value = ""; field.focus({ preventScroll: true }); upd(); draw(0);
    host.dispatchEvent(new CustomEvent("pa:sent", { bubbles: true, detail: { text, count } }));
    timers.push(setTimeout(() => { if (!flying) setStatus("Ready"); }, 2200));
  };

  on(field, "input", upd);
  on(form, "submit", (e) => {
    e.preventDefault(); if (flying || !field.value.trim()) return;
    if (RM) { land(); return; }
    setStatus("Folding"); form.classList.add("is-folding"); send.disabled = true;
    timers.push(setTimeout(() => {
      const s = rect(send), o = rect(box), x0 = s.x + s.w / 2, y0 = s.y + s.h / 2, tx = o.x + o.w / 2 + 10, ty = o.y + o.h - 26;
      flying = { path: trajectory(tx - x0, ty - y0), x0, y0, dur: FLIGHT * 1000, start: performance.now(), pause: 0 };
      setStatus("In flight"); form.classList.remove("is-folding"); if (!raf) raf = requestAnimationFrame(loop);
    }, 380));
  });

  const ro = new ResizeObserver(layout); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; }); io.observe(host);
  layout(); upd();

  return () => { offs.forEach((f) => f()); timers.forEach(clearTimeout); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); raf = 0; flying = null; };
}
