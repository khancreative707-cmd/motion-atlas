import { spring, springs, reduced, finePointer } from "../../js/core.js";

export default function mount(root) {
  if (reduced() || !finePointer()) return () => {};
  const offs = [];
  root.querySelectorAll("[data-magnetic]").forEach((el) => {
    const strength = parseFloat(el.dataset.strength || 0.35);
    const radius = parseFloat(el.dataset.radius || 80);
    const label = el.querySelector(".mmb-label") || el.firstElementChild;
    let x = 0, y = 0;
    const render = () => {
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (label) label.style.transform = `translate3d(${x * 0.45}px, ${y * 0.45}px, 0)`;
    };
    const sx = spring(0, { ...springs.bouncy, onUpdate: (v) => { x = v; render(); } });
    const sy = spring(0, { ...springs.bouncy, onUpdate: (v) => { y = v; render(); } });
    const move = (e) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      const reach = radius + Math.max(r.width, r.height) / 2;
      if (dist < reach) { sx.set(dx * strength); sy.set(dy * strength); }
      else { sx.set(0); sy.set(0); }
    };
    window.addEventListener("pointermove", move, { passive: true });
    offs.push(() => { window.removeEventListener("pointermove", move); sx.stop(); sy.stop(); el.style.transform = ""; });
  });
  return () => offs.forEach((f) => f());
}
