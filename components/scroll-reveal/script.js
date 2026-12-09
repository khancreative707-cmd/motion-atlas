// Observes groups (not the items themselves): a clip-path'd item has zero visible area,
// which some engines report as never intersecting. Groups toggle .is-in on their children.
export default function mount(root) {
  const demo = root.querySelector(".ma-scroll-reveal");
  const vp = root.querySelector(".msr-viewport");
  if (!demo || !vp) return () => {};
  const items = [...demo.querySelectorAll("[data-reveal]")];
  const groups = [...demo.querySelectorAll("[data-reveal-group]")];
  const solo = items.filter((el) => !el.closest("[data-reveal-group]"));
  const once = demo.hasAttribute("data-once");
  const members = (t) => (t.hasAttribute("data-reveal-group") ? [...t.querySelectorAll("[data-reveal]")] : [t]);
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) { members(e.target).forEach((m) => m.classList.add("is-in")); if (once) io.unobserve(e.target); }
      else if (e.rootBounds && e.boundingClientRect.top > e.rootBounds.bottom - 1) members(e.target).forEach((m) => m.classList.remove("is-in")); // left below: re-arm
    }
  }, { root: vp, threshold: 0, rootMargin: "0px 0px -18% 0px" });
  demo.setAttribute("data-ready", "");
  const onScroll = () => { if (vp.scrollTop > 24) demo.setAttribute("data-scrolled", ""); else demo.removeAttribute("data-scrolled"); };
  vp.addEventListener("scroll", onScroll, { passive: true });
  [...groups, ...solo].forEach((el) => io.observe(el));
  return () => { io.disconnect(); vp.removeEventListener("scroll", onScroll); demo.removeAttribute("data-scrolled"); demo.removeAttribute("data-ready"); items.forEach((el) => el.classList.remove("is-in")); };
}
