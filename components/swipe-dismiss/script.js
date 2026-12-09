import { spring, springs, reduced, clamp } from "../../js/core.js";

export default function mount(root) {
  const demo = root.querySelector(".ma-swipe-dismiss");
  if (!demo) return () => {};
  const cards = [...demo.querySelectorAll(".msd-card")];
  const live = demo.querySelector(".msd-live");
  const reset = demo.querySelector(".msd-reset");
  const distF = parseFloat(demo.dataset.distance || 0.38);
  const velT = parseFloat(demo.dataset.velocity || 550);
  const timers = new Set();
  const anims = new Set();
  let active = null; // spring controller for top card

  const visible = () => cards.filter((c) => !c.hasAttribute("data-gone"));
  const restack = () => {
    const v = visible();
    v.forEach((c, i) => { c.style.setProperty("--d", Math.min(i, 3)); c.dataset.d = Math.min(i, 4); c.tabIndex = i === 0 ? 0 : -1; });
    if (v.length) demo.removeAttribute("data-empty"); else demo.setAttribute("data-empty", "");
  };
  restack();

  let armed = 0;
  const setX = (c, x) => {
    c.style.transform = `translateX(${x}px) rotate(${x * 0.04}deg)`;
    const p = clamp(x / (c.offsetWidth * distF || 1), -1, 1);
    demo.style.setProperty("--sx", p.toFixed(3));
    const a = Math.abs(p) >= 1 ? Math.sign(p) : 0;
    if (a !== armed) { armed = a; if (a) demo.dataset.armed = a; else delete demo.dataset.armed; }
  };
  const clearArm = () => { demo.style.setProperty("--sx", "0"); armed = 0; delete demo.dataset.armed; };

  const dismiss = (c, dir, v = 0) => {
    const w = demo.clientWidth;
    const from = c._x || 0;
    live.textContent = `Dismissed ${c.querySelector("strong")?.textContent || "notification"}`;
    clearArm();
    const finish = () => { c.setAttribute("data-gone", ""); c.classList.remove("is-drag"); c.style.transform = ""; c.style.opacity = ""; c._x = 0; restack(); visible()[0]?.focus({ preventScroll: true }); };
    if (reduced()) { finish(); return; }
    const to = dir * (w * 0.6 + 260);
    const dur = clamp(Math.abs((to - from) / Math.max(Math.abs(v), 1400)) * 1000, 160, 380);
    c.classList.add("is-drag");
    const a = c.animate([{ transform: `translateX(${from}px) rotate(${from * 0.04}deg)`, opacity: 1 }, { transform: `translateX(${to}px) rotate(${to * 0.04}deg)`, opacity: 0 }], { duration: dur, easing: "cubic-bezier(0.2, 0.7, 0.4, 1)", fill: "forwards" });
    anims.add(a);
    a.onfinish = () => { anims.delete(a); finish(); a.cancel(); };
  };

  let drag = null;
  const down = (e) => {
    const c = e.target.closest(".msd-card");
    if (!c || c.dataset.d !== "0" || e.button > 0) return;
    active?.stop();
    drag = { c, id: e.pointerId, x0: e.clientX, y0: e.clientY, base: c._x || 0, s: [{ x: e.clientX, t: performance.now() }], locked: false };
    c.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.locked) { if (Math.abs(dx) < 4) return; if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; } drag.locked = true; drag.c.classList.add("is-drag"); }
    const x = drag.base + dx;
    drag.c._x = x; setX(drag.c, x);
    const now = performance.now(); drag.s.push({ x: e.clientX, t: now });
    while (drag.s.length > 2 && now - drag.s[0].t > 90) drag.s.shift();
  };
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { c, s, locked } = drag; drag = null;
    if (!locked) return;
    const a = s[0], b = s[s.length - 1];
    let v = (b.x - a.x) / (Math.max(16, b.t - a.t) / 1000);
    if (performance.now() - b.t > 80) v = 0;
    const x = c._x || 0, w = c.offsetWidth;
    const fast = Math.abs(v) > velT && Math.sign(v) === Math.sign(x || v);
    if (Math.abs(x) > w * distF || fast) { dismiss(c, Math.sign(fast ? v : x), v); return; }
    active = spring(x, { ...springs.snappy, damping: 24, onUpdate: (val) => { c._x = val; setX(c, val); }, onRest: () => { c.classList.remove("is-drag"); c.style.transform = ""; clearArm(); } });
    active.set(0, { velocity: v });
  };
  const key = (e) => {
    const c = e.target.closest(".msd-card");
    if (!c || c.dataset.d !== "0") return;
    if (e.key === "ArrowLeft") { e.preventDefault(); dismiss(c, -1); }
    else if (e.key === "ArrowRight" || e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); dismiss(c, 1); }
  };
  const onReset = () => {
    const gone = cards.filter((c) => c.hasAttribute("data-gone")).reverse();
    gone.forEach((c, i) => {
      const t = setTimeout(() => { timers.delete(t); c.removeAttribute("data-gone"); restack();
        if (!reduced()) { const a = c.animate([{ opacity: 0, transform: `translateY(-24px) scale(1.04)` }, { opacity: 1 }], { duration: 420, easing: "cubic-bezier(0.16,1,0.3,1)", composite: "add" }); anims.add(a); a.onfinish = () => anims.delete(a); }
      }, reduced() ? 0 : i * 70);
      timers.add(t);
    });
    live.textContent = "Notifications restored";
  };

  const stack = demo.querySelector(".msd-stack");
  const evs = [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", up], ["keydown", key]];
  evs.forEach(([t, f]) => stack.addEventListener(t, f));
  reset.addEventListener("click", onReset);

  return () => {
    evs.forEach(([t, f]) => stack.removeEventListener(t, f));
    reset.removeEventListener("click", onReset);
    timers.forEach(clearTimeout); anims.forEach((a) => a.cancel()); active?.stop();
    clearArm(); demo.style.removeProperty("--sx");
    cards.forEach((c) => { c.removeAttribute("data-gone"); c.classList.remove("is-drag"); c.style.transform = ""; c._x = 0; });
  };
}
