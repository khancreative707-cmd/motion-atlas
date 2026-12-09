// React: <GlassPanel>…</GlassPanel> — pointer-tracked specular highlight; style.css provides the glass.
import { useEffect, useRef } from "react";

export function GlassPanel({ children, className = "", ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; if (!el || !matchMedia("(pointer: fine)").matches) return;
    let raf = 0;
    const move = (e) => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`); el.style.setProperty("--my", `${e.clientY - r.top}px`); el.style.setProperty("--hl", "0.75");
    }); };
    const leave = () => ["--mx", "--my", "--hl"].forEach((p) => el.style.removeProperty(p));
    const scope = el.closest(".ma-glass-panel") || el;
    scope.addEventListener("pointermove", move); scope.addEventListener("pointerleave", leave);
    return () => { cancelAnimationFrame(raf); scope.removeEventListener("pointermove", move); scope.removeEventListener("pointerleave", leave); };
  }, []);
  return <section ref={ref} className={`mgp-glass ${className}`} {...rest}>{children}</section>;
}

// Usage: <div className="ma-glass-panel"><div className="mgp-blobs"><i className="mgp-b1"/><i className="mgp-b2"/><i className="mgp-b3"/></div>
//          <div className="mgp-scene"><GlassPanel className="mgp-main">…</GlassPanel></div></div>
