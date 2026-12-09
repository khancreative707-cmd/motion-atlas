import { finePointer, reduced, loopWhileVisible } from "../../js/core.js";

// One shared light: the pointer position is written into every card (relative to that card),
// so the glow crosses gaps between cards like a single torch over the grid.
export default function mount(root) {
  const grid = root.querySelector(".ma-spotlight-border .msb-grid");
  if (!grid) return () => {};
  const cards = [...grid.querySelectorAll(".msb-card")];
  const write = (cx, cy) => {
    for (const c of cards) {
      const r = c.getBoundingClientRect();
      c.style.setProperty("--x", `${(cx - r.left).toFixed(1)}px`);
      c.style.setProperty("--y", `${(cy - r.top).toFixed(1)}px`);
    }
  };
  const offs = [];
  if (finePointer()) {
    let raf = 0, last = null;
    const host = grid.parentElement;
    const move = (e) => { last = e; if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (last) write(last.clientX, last.clientY); }); grid.classList.add("is-lit"); };
    const leave = () => { grid.classList.remove("is-lit"); };
    host.addEventListener("pointermove", move, { passive: true });
    host.addEventListener("pointerleave", leave);
    offs.push(() => { cancelAnimationFrame(raf); host.removeEventListener("pointermove", move); host.removeEventListener("pointerleave", leave); });
  } else if (!reduced()) {
    // touch: a slow automatic sweep so the effect is still visible
    grid.classList.add("is-lit");
    offs.push(loopWhileVisible(grid, (t) => {
      const r = grid.getBoundingClientRect();
      write(r.left + r.width * (0.5 + Math.sin(t * 0.6) * 0.45), r.top + r.height * (0.5 + Math.sin(t * 0.9 + 1) * 0.45));
    }));
  } else {
    grid.classList.add("is-lit");
    const r = grid.getBoundingClientRect(); write(r.left + r.width * 0.3, r.top + r.height * 0.2);
  }
  return () => { offs.forEach((f) => f()); grid.classList.remove("is-lit"); cards.forEach((c) => c.removeAttribute("style")); };
}
