// React: <SwipeStack items={[{id, app, title, text}]} /> — uses style.css class names.
import { useRef, useState } from "react";
import { spring, springs } from "./core";

function SwipeCard({ item, depth, onDismiss }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const setX = (x) => (ref.current.style.transform = `translateX(${x}px) rotate(${x * 0.04}deg)`);
  const fly = (dir) => {
    const el = ref.current;
    el.animate([{ transform: el.style.transform }, { transform: `translateX(${dir * 600}px) rotate(${dir * 24}deg)`, opacity: 0 }], { duration: 280, easing: "cubic-bezier(.2,.7,.4,1)", fill: "forwards" }).onfinish = () => onDismiss(item.id);
  };
  return (
    <article
      ref={ref}
      className={"msd-card"}
      data-d={depth}
      tabIndex={depth === 0 ? 0 : -1}
      style={{ "--d": Math.min(depth, 3) }}
      onKeyDown={(e) => e.key === "ArrowLeft" ? fly(-1) : e.key === "ArrowRight" && fly(1)}
      onPointerDown={(e) => { if (depth) return; e.currentTarget.setPointerCapture(e.pointerId); ref.current.classList.add("is-drag"); drag.current = { x0: e.clientX, x: 0, s: [[e.clientX, performance.now()]] }; }}
      onPointerMove={(e) => { const d = drag.current; if (!d) return; d.x = e.clientX - d.x0; setX(d.x); d.s.push([e.clientX, performance.now()]); if (d.s.length > 5) d.s.shift(); }}
      onPointerUp={() => {
        const d = drag.current; if (!d) return; drag.current = null;
        const a = d.s[0], b = d.s[d.s.length - 1]; const v = (b[0] - a[0]) / (Math.max(16, b[1] - a[1]) / 1000);
        if (Math.abs(d.x) > ref.current.offsetWidth * 0.38 || Math.abs(v) > 550) return fly(Math.sign(Math.abs(v) > 550 ? v : d.x));
        spring(d.x, { ...springs.snappy, onUpdate: setX, onRest: () => { ref.current?.classList.remove("is-drag"); } }).set(0, { velocity: v });
      }}
    >
      <span className="msd-app">{item.app}</span>
      <div className="msd-body"><div className="msd-head"><strong>{item.title}</strong></div><p>{item.text}</p></div>
    </article>
  );
}

export function SwipeStack({ items }) {
  const [list, setList] = useState(items);
  return (
    <div className="ma-swipe-dismiss" data-empty={list.length ? undefined : ""}>
      <div className="msd-stack">
        {list.map((it, i) => <SwipeCard key={it.id} item={it} depth={i} onDismiss={(id) => setList((l) => l.filter((x) => x.id !== id))} />)}
      </div>
      <button className="msd-reset" onClick={() => setList(items)}>Reset</button>
    </div>
  );
}
