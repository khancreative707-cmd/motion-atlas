import { spring, clamp, reduced } from "../../js/core.js";

export default function mount(root) {
  const stage = root.querySelector(".cf-stage");
  const slides = [...root.querySelectorAll(".cf-slide")];
  const dots = [...root.querySelectorAll(".cf-dot")];
  const prev = root.querySelector(".cf-prev");
  const next = root.querySelector(".cf-next");
  const info = root.querySelector(".cf-info");
  const titleEl = root.querySelector(".cf-title");
  const subEl = root.querySelector(".cf-sub");
  const n = slides.length;
  if (!stage || !n) return () => {};

  let index = Math.max(0, dots.findIndex((d) => d.getAttribute("aria-current") === "true"));
  let w = slides[0].offsetWidth || 210;
  const flat = reduced();

  const layout = (pos) => {
    slides.forEach((s, i) => {
      const o = i - pos, a = Math.abs(o), sg = Math.sign(o);
      const x = sg * (Math.min(a, 1) * w * 0.72 + Math.max(a - 1, 0) * w * 0.34);
      const z = -Math.min(a, 3.5) * 120;
      const ry = flat ? 0 : -clamp(o, -1, 1) * 50;
      const sc = flat ? 1 - Math.min(a, 2) * 0.08 : 1;
      s.style.transform = `translate3d(${x.toFixed(2)}px,0,${z.toFixed(2)}px) rotateY(${ry.toFixed(2)}deg) scale(${sc})`;
      s.style.zIndex = String(100 - Math.round(a * 10));
      s.style.opacity = a > 3.6 ? "0" : String(clamp(4 - a, 0, 1));
      s.style.setProperty("--shade", Math.min(a, 1.6) * 0.32);
    });
  };
  const pos = spring(index, { stiffness: 210, damping: 26, precision: 0.001, onUpdate: layout });

  const announce = () => {
    dots.forEach((d, i) => (i === index ? d.setAttribute("aria-current", "true") : d.removeAttribute("aria-current")));
    slides.forEach((s, i) => s.setAttribute("aria-hidden", String(i !== index)));
    const s = slides[index];
    if (titleEl.textContent !== s.dataset.title) {
      titleEl.textContent = s.dataset.title; subEl.textContent = s.dataset.sub;
      info.classList.remove("is-swap"); void info.offsetWidth; info.classList.add("is-swap");
    }
    prev.disabled = index === 0; next.disabled = index === n - 1;
  };
  const goTo = (i, velocity) => {
    index = clamp(Math.round(i), 0, n - 1);
    pos.set(index, velocity !== undefined ? { velocity } : undefined);
    announce();
  };

  /* drag / swipe with velocity projection */
  let drag = null;
  const down = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    pos.stop();
    drag = { id: e.pointerId, x0: e.clientX, p0: pos.value, last: e.clientX, t: performance.now(), v: 0, moved: false, target: e.target };
  };
  const move = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    if (!drag.moved && Math.abs(dx) > 5) { drag.moved = true; stage.setPointerCapture?.(drag.id); stage.classList.add("is-dragging"); }
    if (!drag.moved) return;
    const now = performance.now(), dt = Math.max(1, now - drag.t);
    const step = w * 0.72;
    drag.v = 0.8 * (-(e.clientX - drag.last) / step / (dt / 1000)) + 0.2 * drag.v; // slides per second
    drag.last = e.clientX; drag.t = now;
    let p = drag.p0 - dx / step;
    if (p < 0) p = p * 0.35; else if (p > n - 1) p = n - 1 + (p - (n - 1)) * 0.35; // rubber band
    pos.jump(p);
  };
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    stage.classList.remove("is-dragging");
    try { stage.releasePointerCapture(d.id); } catch {}
    if (!d.moved) {
      const s = d.target.closest?.(".cf-slide");
      if (s) goTo(slides.indexOf(s));
      return;
    }
    const v = performance.now() - d.t > 80 ? 0 : d.v;
    goTo(pos.value + clamp(v * 0.16, -3, 3), v);
  };
  const key = (e) => {
    const m = { ArrowLeft: -1, ArrowRight: 1 };
    if (e.key in m) goTo(index + m[e.key]);
    else if (e.key === "Home") goTo(0);
    else if (e.key === "End") goTo(n - 1);
    else return;
    e.preventDefault();
  };
  let wheelAcc = 0, wheelT = 0;
  const wheel = (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // leave vertical scroll to the page
    e.preventDefault();
    wheelAcc += e.deltaX;
    const now = performance.now();
    if (Math.abs(wheelAcc) > 60 && now - wheelT > 220) { goTo(index + Math.sign(wheelAcc)); wheelAcc = 0; wheelT = now; }
  };
  const onPrev = () => goTo(index - 1), onNext = () => goTo(index + 1);
  const dotFns = dots.map((d, i) => { const f = () => goTo(i); d.addEventListener("click", f); return f; });
  const ro = new ResizeObserver(() => { w = slides[0].offsetWidth || w; layout(pos.value); });

  stage.addEventListener("pointerdown", down);
  stage.addEventListener("pointermove", move);
  stage.addEventListener("pointerup", up);
  stage.addEventListener("pointercancel", up);
  stage.addEventListener("keydown", key);
  stage.addEventListener("wheel", wheel, { passive: false });
  prev.addEventListener("click", onPrev);
  next.addEventListener("click", onNext);
  ro.observe(stage);
  layout(index);
  announce();
  info.classList.remove("is-swap");

  return () => {
    pos.stop(); ro.disconnect();
    stage.removeEventListener("pointerdown", down);
    stage.removeEventListener("pointermove", move);
    stage.removeEventListener("pointerup", up);
    stage.removeEventListener("pointercancel", up);
    stage.removeEventListener("keydown", key);
    stage.removeEventListener("wheel", wheel);
    prev.removeEventListener("click", onPrev);
    next.removeEventListener("click", onNext);
    dots.forEach((d, i) => d.removeEventListener("click", dotFns[i]));
  };
}
