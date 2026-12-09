import { reduced, clamp } from "../../js/core.js";

export default function mount(root) {
  const demo = root.querySelector(".ma-horizontal-scroll");
  const vp = root.querySelector(".mhs-viewport");
  const section = root.querySelector(".mhs-section");
  const sticky = root.querySelector(".mhs-sticky");
  const track = root.querySelector(".mhs-track");
  if (!demo || !vp || !section || !track) return () => {};
  const bar = root.querySelector(".mhs-progress span");
  const count = root.querySelector(".mhs-count b");
  const cards = [...track.querySelectorAll(".mhs-card")];
  const arts = cards.map((c) => c.querySelector(".mhs-art"));
  const par = reduced() ? 0 : parseFloat(demo.dataset.parallax || 0.12);
  let dist = 0, raf = 0;

  const measure = () => {
    dist = Math.max(0, track.scrollWidth - vp.clientWidth);
    section.style.height = sticky.offsetHeight + dist + "px";
    update();
  };
  const update = () => {
    raf = 0;
    const local = clamp(vp.scrollTop - section.offsetTop, 0, dist);
    const p = dist ? local / dist : 0;
    track.style.transform = `translate3d(${-local}px, 0, 0)`;
    if (bar) bar.style.transform = `scaleX(${p})`;
    if (count) count.textContent = String(Math.min(cards.length, Math.round(p * (cards.length - 1)) + 1)).padStart(2, "0");
    if (par) {
      const vw = vp.clientWidth;
      cards.forEach((c, i) => {
        const center = c.offsetLeft + c.offsetWidth / 2 - local - vw / 2;
        arts[i].style.transform = `translate3d(${(-center * par).toFixed(1)}px, 0, 0)`;
      });
    }
  };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
  // keyboard: bring a focused card into the pinned frame
  const onFocus = (e) => {
    const c = e.target.closest(".mhs-card"); if (!c) return;
    vp.scrollLeft = 0; track.scrollLeft = 0; sticky.scrollLeft = 0;
    const target = clamp(c.offsetLeft - (vp.clientWidth - c.offsetWidth) / 2, 0, dist);
    vp.scrollTo({ top: section.offsetTop + target, behavior: reduced() ? "auto" : "smooth" });
  };
  const onClick = (e) => { if (e.target.closest(".mhs-card")) e.preventDefault(); };
  vp.addEventListener("scroll", onScroll, { passive: true });
  track.addEventListener("focusin", onFocus);
  track.addEventListener("click", onClick);
  const ro = new ResizeObserver(measure);
  ro.observe(vp); ro.observe(track);
  measure();
  return () => {
    vp.removeEventListener("scroll", onScroll); track.removeEventListener("focusin", onFocus); track.removeEventListener("click", onClick);
    ro.disconnect(); cancelAnimationFrame(raf);
    track.style.transform = ""; section.style.height = ""; arts.forEach((a) => (a.style.transform = ""));
  };
}
