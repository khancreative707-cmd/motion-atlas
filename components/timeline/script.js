import { spring, springs, clamp, reduced } from "../../js/core.js";

export default function mount(root) {
  const vp = root.querySelector(".tl-viewport");
  const track = root.querySelector(".tl-track");
  const fill = root.querySelector(".tl-fill");
  const head = root.querySelector(".tl-head");
  const meterN = root.querySelector(".tl-meter-n");
  const items = [...root.querySelectorAll(".tl-item")];
  if (!vp || !track) return () => {};

  const render = (p) => {
    const s = clamp(p, 0, 1);
    fill.style.transform = `scaleY(${s})`;
    head.style.setProperty("--inv", s > 0.001 ? (1 / s).toFixed(4) : 0);
    meterN.textContent = String(Math.round(s * 100)).padStart(3, "0");
  };
  const sp = spring(0, { ...springs.snappy, precision: 0.0005, onUpdate: render });

  let raf = 0;
  const update = () => {
    raf = 0;
    const vh = vp.clientHeight;
    const line = vp.scrollTop + vh * 0.55; // reading line, in scroll-content coordinates
    const top = track.offsetTop, h = track.offsetHeight;
    const p = (line - top) / h;
    // finish the rail when scrolled to the bottom even if the line never reaches the end
    const atEnd = vp.scrollTop + vh >= vp.scrollHeight - 2;
    sp.set(atEnd ? 1 : clamp(p, 0, 1));
    let current = null;
    items.forEach((li) => {
      const nodeY = top + li.offsetTop + 22;
      const active = atEnd || nodeY <= line;
      li.classList.toggle("is-active", active);
      if (active) current = li;
      li.classList.remove("is-current");
    });
    current?.classList.add("is-current");
  };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };

  // reveal items once as they enter the inner scroller
  let io = null;
  if (reduced() || !("IntersectionObserver" in window)) items.forEach((li) => li.classList.add("is-visible"));
  else {
    io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("is-visible"); io.unobserve(e.target); }
    }), { root: vp, rootMargin: "0px 0px -10% 0px", threshold: 0.05 });
    items.forEach((li) => io.observe(li));
  }

  vp.addEventListener("scroll", onScroll, { passive: true });
  const ro = new ResizeObserver(onScroll);
  ro.observe(vp);
  update();

  return () => {
    vp.removeEventListener("scroll", onScroll);
    ro.disconnect();
    io?.disconnect();
    cancelAnimationFrame(raf);
    sp.stop();
  };
}
