import { reduced, clamp } from "../../js/core.js";

export default function mount(root) {
  const demo = root.querySelector(".ma-parallax-layers");
  const vp = root.querySelector(".mpa-viewport");
  const scene = root.querySelector(".mpa-scene");
  if (!demo || !vp || !scene) return () => {};
  // seeded stars (deterministic so SSR/screenshots match)
  const stars = root.querySelector(".mpa-stars");
  if (stars && !stars.childElementCount) {
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const ns = "http://www.w3.org/2000/svg";
    for (let i = 0; i < 90; i++) {
      const c = document.createElementNS(ns, "circle");
      c.setAttribute("cx", (rnd() * 1000).toFixed(1)); c.setAttribute("cy", (rnd() * 500).toFixed(1));
      c.setAttribute("r", (rnd() * rnd() * 1.8 + 0.4).toFixed(2)); c.setAttribute("opacity", (0.35 + rnd() * 0.65).toFixed(2));
      stars.appendChild(c);
    }
  }
  const layers = [...scene.querySelectorAll(".mpa-layer")].map((el) => ({ el, d: parseFloat(el.dataset.depth || 0), fade: el.hasAttribute("data-fade") }));
  const end = scene.querySelector(".mpa-end");
  const range = parseFloat(scene.dataset.range || 260) * (reduced() ? 0.25 : 1);
  let raf = 0;
  const update = () => {
    raf = 0;
    const max = vp.scrollHeight - vp.clientHeight;
    const p = max > 0 ? clamp(vp.scrollTop / max, 0, 1) : 0;
    // camera descends into the valley: near layers rise fastest
    for (const l of layers) {
      l.el.style.transform = `translate3d(0, ${(-p * l.d * range).toFixed(2)}px, 0)`;
      if (l.fade) l.el.style.opacity = clamp(1 - p * 1.6, 0, 1).toFixed(3);
    }
    if (end) { const e = clamp((p - 0.6) / 0.3, 0, 1); end.style.opacity = e.toFixed(3); end.style.transform = `translateY(${(1 - e) * 16}px)`; }
    if (p > 0.02) demo.setAttribute("data-scrolled", ""); else demo.removeAttribute("data-scrolled");
  };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
  vp.addEventListener("scroll", onScroll, { passive: true });
  update();
  return () => {
    vp.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf);
    layers.forEach((l) => { l.el.style.transform = ""; l.el.style.opacity = ""; });
    if (end) end.style.cssText = ""; demo.removeAttribute("data-scrolled");
  };
}
