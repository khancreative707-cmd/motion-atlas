// React: <SpotlightGrid items={[{title, text, icon}]} />
import { useEffect, useRef } from "react";

export function SpotlightGrid({ items }) {
  const ref = useRef(null);
  useEffect(() => {
    const grid = ref.current; if (!grid || !matchMedia("(pointer: fine)").matches) return;
    let raf = 0;
    const move = (e) => {
      grid.classList.add("is-lit"); cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => grid.querySelectorAll(".msb-card").forEach((c) => {
        const r = c.getBoundingClientRect();
        c.style.setProperty("--x", `${e.clientX - r.left}px`); c.style.setProperty("--y", `${e.clientY - r.top}px`);
      }));
    };
    const leave = () => grid.classList.remove("is-lit");
    grid.addEventListener("pointermove", move); grid.addEventListener("pointerleave", leave);
    return () => { cancelAnimationFrame(raf); grid.removeEventListener("pointermove", move); grid.removeEventListener("pointerleave", leave); };
  }, []);
  return (
    <div className="ma-spotlight-border ma-scene">
      <div ref={ref} className="msb-grid">
        {items.map((it, i) => (
          <article key={it.title} className="msb-card">
            <span className="msb-n">{String(i + 1).padStart(2, "0")}</span>
            <span className="msb-icon" aria-hidden="true">{it.icon}</span>
            <h4 className="msb-title">{it.title}</h4>
            <p className="msb-text">{it.text}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
