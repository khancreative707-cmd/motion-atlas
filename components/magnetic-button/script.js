import { spring, springs, reduced, finePointer, clamp } from "../../js/core.js";

export default function mount(root) {
  const scene = root.querySelector(".ma-magnetic-button");
  const field = root.querySelector(".mmb-field");
  const readout = root.querySelector(".mmb-readout");
  const orb = root.querySelector(".mmb-orb");
  if (reduced() || !finePointer()) {
    const hint = root.querySelector(".mmb-hint");
    if (hint) hint.textContent = reduced() ? "Reduced motion" : "Tap the orb";
    return () => {};
  }
  const offs = [];
  root.querySelectorAll("[data-magnetic]").forEach((el) => {
    const strength = parseFloat(el.dataset.strength || 0.35);
    const radius = parseFloat(el.dataset.radius || 80);
    const label = el.querySelector(".mmb-label") || el.firstElementChild;
    const isOrb = el === orb;
    let x = 0, y = 0;
    const render = () => {
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (label) label.style.transform = `translate3d(${x * 0.45}px, ${y * 0.45}px, 0)`;
    };
    // big orb settles slower and heavier; small controls stay crisp
    const cfg = isOrb ? { stiffness: 120, damping: 11, mass: 1.2 } : springs.bouncy;
    const sx = spring(0, { ...cfg, onUpdate: (v) => { x = v; render(); } });
    const sy = spring(0, { ...cfg, onUpdate: (v) => { y = v; render(); } });
    const move = (e) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      const reach = radius + Math.max(r.width, r.height) / 2;
      if (dist < reach) { sx.set(dx * strength); sy.set(dy * strength); }
      else { sx.set(0); sy.set(0); }
      if (isOrb) {
        const p = clamp(1 - dist / reach, 0, 1);
        field?.style.setProperty("--p", p.toFixed(3));
        if (readout) readout.textContent = p.toFixed(2);
        el.style.setProperty("--mx", `${clamp(50 + (dx / r.width) * 100, 0, 100)}%`);
        el.style.setProperty("--my", `${clamp(50 + (dy / r.height) * 100, 0, 100)}%`);
      }
    };
    window.addEventListener("pointermove", move, { passive: true });
    offs.push(() => { window.removeEventListener("pointermove", move); sx.stop(); sy.stop(); el.style.transform = ""; if (label) label.style.transform = ""; });
  });
  return () => { offs.forEach((f) => f()); field?.style.removeProperty("--p"); orb?.style.removeProperty("--mx"); orb?.style.removeProperty("--my"); if (readout) readout.textContent = "0.00"; scene && 0; };
}
