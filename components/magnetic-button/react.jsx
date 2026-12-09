// React: <Magnetic strength={0.4}><button className="...">Get started</button></Magnetic>
import { useEffect, useRef } from "react";
import { spring, springs, reduced } from "./core"; // copy js/core.js into your project

export function Magnetic({ children, strength = 0.35, radius = 120 }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced() || !matchMedia("(pointer: fine)").matches) return;
    let x = 0, y = 0;
    const render = () => (el.style.transform = `translate3d(${x}px,${y}px,0)`);
    const sx = spring(0, { ...springs.bouncy, onUpdate: (v) => { x = v; render(); } });
    const sy = spring(0, { ...springs.bouncy, onUpdate: (v) => { y = v; render(); } });
    const move = (e) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const near = Math.hypot(dx, dy) < radius + Math.max(r.width, r.height) / 2;
      sx.set(near ? dx * strength : 0); sy.set(near ? dy * strength : 0);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { window.removeEventListener("pointermove", move); sx.stop(); sy.stop(); };
  }, [strength, radius]);
  return <span ref={ref} style={{ display: "inline-block", willChange: "transform" }}>{children}</span>;
}
