import { finePointer, reduced } from "../../js/core.js";

// Writes each panel's pointer-relative --mx/--my so the specular edge and sheen track the light.
export default function mount(root) {
  const host = root.querySelector(".ma-glass-panel");
  if (!host || !finePointer()) return () => {};
  const panels = [...host.querySelectorAll(".mgp-glass")];
  let raf = 0, ev = null;
  const apply = () => {
    raf = 0; if (!ev) return;
    for (const p of panels) {
      const r = p.getBoundingClientRect();
      p.style.setProperty("--mx", `${(ev.clientX - r.left).toFixed(1)}px`);
      p.style.setProperty("--my", `${(ev.clientY - r.top).toFixed(1)}px`);
      p.style.setProperty("--hl", "0.75");
    }
  };
  const move = (e) => { ev = e; if (!raf) raf = requestAnimationFrame(apply); };
  const leave = () => { ev = null; panels.forEach((p) => { p.style.removeProperty("--mx"); p.style.removeProperty("--my"); p.style.removeProperty("--hl"); }); };
  host.addEventListener("pointermove", move, { passive: true });
  host.addEventListener("pointerleave", leave);
  if (reduced()) { /* highlight still follows; only ambient blob drift is disabled (CSS) */ }
  return () => { cancelAnimationFrame(raf); host.removeEventListener("pointermove", move); host.removeEventListener("pointerleave", leave); leave(); };
}
