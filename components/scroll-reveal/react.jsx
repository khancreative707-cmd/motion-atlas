// React: <RevealRoot><div data-reveal="blur" style={{"--i": 0}}>…</div></RevealRoot> — uses style.css.
import { useEffect, useRef } from "react";

export function RevealRoot({ once = false, children }) {
  const rootRef = useRef(null), vpRef = useRef(null);
  useEffect(() => {
    // observe groups ([data-reveal-group]) so clip-path'd children still trigger
    const el = rootRef.current;
    const targets = [...el.querySelectorAll("[data-reveal-group]"), ...[...el.querySelectorAll("[data-reveal]")].filter((n) => !n.closest("[data-reveal-group]"))];
    const members = (t) => (t.hasAttribute("data-reveal-group") ? [...t.querySelectorAll("[data-reveal]")] : [t]);
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { members(e.target).forEach((m) => m.classList.add("is-in")); once && io.unobserve(e.target); }
      else if (e.rootBounds && e.boundingClientRect.top > e.rootBounds.bottom - 1) members(e.target).forEach((m) => m.classList.remove("is-in"));
    }), { root: vpRef.current, threshold: 0, rootMargin: "0px 0px -18% 0px" });
    el.setAttribute("data-ready", "");
    targets.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, [once]);
  return (
    <div className="ma-scroll-reveal ma-scene" ref={rootRef}>
      <div className="msr-viewport" ref={vpRef}>{children}</div>
    </div>
  );
}
