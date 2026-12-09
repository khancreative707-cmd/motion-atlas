import { spring, springs, finePointer, reduced, clamp } from "../../js/core.js";

// The glow is a duplicate of the artwork, blurred. On hover it swells, brightens and leans toward the pointer,
// as if the cover were a light source sitting slightly above the page.
export default function mount(root) {
  const host = root.querySelector(".ma-ambient-glow");
  if (!host || !finePointer() || reduced()) return () => {};
  host.classList.add("is-js");
  const offs = [];
  host.querySelectorAll(".mag-card").forEach((card) => {
    const st = { x: 0, y: 14, s: 0.92, o: 0.55 };
    const base = { o: parseFloat(getComputedStyle(card).getPropertyValue("--go")) || 0.62 };
    st.o = base.o;
    const paint = () => {
      card.style.setProperty("--gx", `${st.x.toFixed(2)}px`); card.style.setProperty("--gy", `${st.y.toFixed(2)}px`);
      card.style.setProperty("--gs", st.s.toFixed(3)); card.style.setProperty("--go", st.o.toFixed(3));
    };
    const g = { ...springs.gentle, stiffness: 140, damping: 18 };
    const sx = spring(0, { ...g, onUpdate: (v) => { st.x = v; paint(); } });
    const sy = spring(14, { ...g, onUpdate: (v) => { st.y = v; paint(); } });
    const ss = spring(0.92, { ...springs.gentle, onUpdate: (v) => { st.s = v; paint(); } });
    const so = spring(base.o, { ...springs.gentle, onUpdate: (v) => { st.o = v; paint(); } });
    const move = (e) => {
      const r = card.getBoundingClientRect();
      const dx = clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5), dy = clamp((e.clientY - r.top) / r.width - 0.5, -0.5, 0.5);
      sx.set(dx * 46); sy.set(14 + dy * 40); ss.set(1.08); so.set(0.95);
    };
    const leave = () => { sx.set(0); sy.set(14); ss.set(0.92); so.set(base.o); };
    const focus = () => { ss.set(1.06); so.set(0.9); };
    card.addEventListener("pointermove", move); card.addEventListener("pointerleave", leave);
    card.addEventListener("focus", focus); card.addEventListener("blur", leave);
    offs.push(() => {
      card.removeEventListener("pointermove", move); card.removeEventListener("pointerleave", leave);
      card.removeEventListener("focus", focus); card.removeEventListener("blur", leave);
      [sx, sy, ss, so].forEach((s) => s.stop()); ["--gx", "--gy", "--gs", "--go"].forEach((p) => card.style.removeProperty(p));
    });
  });
  return () => { offs.forEach((f) => f()); host.classList.remove("is-js"); };
}
