import { reduced } from "../../js/core.js";

/** Solve cubic-bezier(x1,y1,x2,y2) at time t (0..1) → eased value. Newton with bisection fallback. */
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (s) => ((ax * s + bx) * s + cx) * s;
  const sy = (s) => ((ay * s + by) * s + cy) * s;
  const dx = (s) => (3 * ax * s + 2 * bx) * s + cx;
  const solve = (t) => {
    let s = t;
    for (let i = 0; i < 8; i++) { const e = sx(s) - t, d = dx(s); if (Math.abs(e) < 1e-6) return s; if (Math.abs(d) < 1e-6) break; s -= e / d; }
    let lo = 0, hi = 1; s = t;
    for (let i = 0; i < 30; i++) { const v = sx(s); if (Math.abs(v - t) < 1e-6) break; if (v < t) lo = s; else hi = s; s = (lo + hi) / 2; }
    return s;
  };
  return (t) => (t <= 0 ? 0 : t >= 1 ? 1 : sy(solve(t)));
}

const X = (t) => 12 + t * 136;
const Y = (v) => 90 - ((v + 0.25) / 1.5) * 80;

export default function mount(root) {
  const el = root.querySelector(".ma-easing-curves");
  if (!el) return () => {};
  const cs = getComputedStyle(el);
  const timers = [];
  let raf = 0, duration = 1200;

  const cards = [...el.querySelectorAll(".mec-card")].map((card) => {
    const token = card.dataset.token;
    const raw = cs.getPropertyValue(token).trim();
    const nums = (raw.match(/-?\d*\.?\d+/g) || [0.25, 0.1, 0.25, 1]).map(Number);
    const [x1, y1, x2, y2] = nums.length >= 4 ? nums : [0.25, 0.1, 0.25, 1];
    const css = `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
    const q = (s) => card.querySelector(s);
    // draw the exact curve: SVG cubic with the token's control points
    q(".mec-box").setAttribute("x", X(0)); q(".mec-box").setAttribute("y", Y(1));
    q(".mec-box").setAttribute("width", X(1) - X(0)); q(".mec-box").setAttribute("height", Y(0) - Y(1));
    q(".mec-curve").setAttribute("d", `M${X(0)} ${Y(0)} C${X(x1)} ${Y(y1)} ${X(x2)} ${Y(y2)} ${X(1)} ${Y(1)}`);
    const h1 = q(".mec-h1"), h2 = q(".mec-h2");
    h1.setAttribute("x1", X(0)); h1.setAttribute("y1", Y(0)); h1.setAttribute("x2", X(x1)); h1.setAttribute("y2", Y(y1));
    h2.setAttribute("x1", X(1)); h2.setAttribute("y1", Y(1)); h2.setAttribute("x2", X(x2)); h2.setAttribute("y2", Y(y2));
    q(".mec-cp1").setAttribute("cx", X(x1)); q(".mec-cp1").setAttribute("cy", Y(y1));
    q(".mec-cp2").setAttribute("cx", X(x2)); q(".mec-cp2").setAttribute("cy", Y(y2));
    q(".mec-val").textContent = css;
    q(".mec-copy").dataset.value = css;
    q(".mec-copy").title = `Copy ${css}`;
    const c = { card, ease: bezier(x1, y1, x2, y2), css, dot: q(".mec-dot"), guide: q(".mec-guide"), runner: q(".mec-runner"), lane: q(".mec-lane") };
    place(c, 0);
    return c;
  });

  function place(c, t) {
    const v = c.ease(t);
    c.dot.setAttribute("cx", X(t)); c.dot.setAttribute("cy", Y(v));
    c.guide.setAttribute("x1", X(t)); c.guide.setAttribute("x2", X(t));
  }
  const laneDist = (c) => Math.max(0, c.lane.clientWidth - c.runner.offsetWidth - 8);

  const play = () => {
    cancelAnimationFrame(raf);
    if (reduced()) {
      cards.forEach((c) => { place(c, 1); c.runner.getAnimations().forEach((a) => a.cancel()); c.runner.style.transform = `translateX(${laneDist(c)}px)`; });
      return;
    }
    cards.forEach((c) => {
      c.card.classList.add("is-playing");
      c.runner.style.transform = "";
      c.runner.getAnimations().forEach((a) => a.cancel());
      // the lane dot is driven by the real CSS easing, not by JS
      c.runner.animate([{ transform: "translateX(0)" }, { transform: `translateX(${laneDist(c)}px)` }], { duration, easing: c.css, fill: "forwards" });
    });
    const t0 = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / duration);
      cards.forEach((c) => place(c, t));
      if (t < 1) raf = requestAnimationFrame(tick);
      else { raf = 0; timers.push(setTimeout(() => cards.forEach((c) => c.card.classList.remove("is-playing")), 300)); }
    };
    raf = requestAnimationFrame(tick);
  };

  const playBtn = el.querySelector(".mec-play");
  const durGroup = el.querySelector(".mec-dur");
  const onDur = (e) => {
    const b = e.target.closest("[data-dur]");
    if (!b) return;
    duration = +b.dataset.dur;
    const ro = el.querySelector(".mec-readout");
    if (ro) ro.textContent = `${duration / 1000}s`;
    durGroup.querySelectorAll("[data-dur]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    play();
  };

  const copy = async (text) => {
    try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch (_) { /* fallback */ }
    try {
      const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", "");
      ta.style.cssText = "position:absolute;left:-9999px;opacity:0"; el.append(ta); ta.select();
      const ok = document.execCommand && document.execCommand("copy"); ta.remove(); return !!ok;
    } catch (_) { return false; }
  };
  const grid = el.querySelector(".mec-grid");
  const onCopy = async (e) => {
    const b = e.target.closest(".mec-copy");
    if (!b) return;
    const ok = await copy(b.dataset.value);
    b.textContent = ok ? "Copied" : "Select";
    b.classList.toggle("is-done", ok);
    timers.push(setTimeout(() => { b.textContent = "Copy"; b.classList.remove("is-done"); }, 1400));
  };

  playBtn.addEventListener("click", play);
  durGroup.addEventListener("click", onDur);
  grid.addEventListener("click", onCopy);

  // first impression: run once when it scrolls into view
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); timers.push(setTimeout(play, 300)); } });
  io.observe(el);

  return () => {
    io.disconnect();
    cancelAnimationFrame(raf);
    timers.forEach(clearTimeout);
    playBtn.removeEventListener("click", play);
    durGroup.removeEventListener("click", onDur);
    grid.removeEventListener("click", onCopy);
    cards.forEach((c) => c.runner.getAnimations().forEach((a) => a.cancel()));
  };
}
