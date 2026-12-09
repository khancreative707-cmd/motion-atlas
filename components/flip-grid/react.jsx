// React: <FlipGrid items={[{id, title, cat, a, b}]} /> — FLIP via useLayoutEffect + WAAPI. Uses style.css.
import { useLayoutEffect, useRef, useState } from "react";

function useFlip(containerRef, deps) {
  const rects = useRef(new Map());
  // snapshot BEFORE React commits the next render
  const snapshot = () => {
    rects.current = new Map([...containerRef.current.children].map((el) => [el.dataset.key, el.getBoundingClientRect()]));
  };
  useLayoutEffect(() => {
    for (const el of containerRef.current.children) {
      const f = rects.current.get(el.dataset.key);
      if (!f) { el.animate([{ opacity: 0, transform: "scale(.85)" }, { opacity: 1, transform: "none" }], { duration: 500, easing: "cubic-bezier(.16,1,.3,1)" }); continue; }
      const l = el.getBoundingClientRect();
      const dx = f.left - l.left, dy = f.top - l.top;
      if (dx || dy) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: 560, easing: "cubic-bezier(.16,1,.3,1)" });
    }
  }, deps);
  return snapshot;
}

export function FlipGrid({ items, filters = ["all", "motion", "type", "color", "3d"] }) {
  const [key, setKey] = useState("all");
  const gridRef = useRef(null);
  const snapshot = useFlip(gridRef, [key]);
  const shown = items.filter((i) => key === "all" || i.cat === key);
  return (
    <div className="ma-flip-grid ma-scene">
      <div className="mfg-chips">
        {filters.map((f) => (
          <button key={f} className="mfg-chip" aria-pressed={f === key} onClick={() => { snapshot(); setKey(f); }}>{f}</button>
        ))}
      </div>
      <div className="mfg-grid" ref={gridRef}>
        {shown.map((i) => (
          <button key={i.id} data-key={i.id} className="mfg-card" style={{ "--img": `url(${i.src})`, "--img-lg": `url(${i.srcLarge || i.src})` }}>
            <span className="mfg-art" /><span className="mfg-info"><b>{i.title}</b><small>{i.cat}</small></span>
          </button>
        ))}
      </div>
    </div>
  );
}
