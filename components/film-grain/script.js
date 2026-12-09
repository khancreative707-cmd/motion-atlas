import { reduced } from "../../js/core.js";

export default function mount(root) {
  const host = root.querySelector(".ma-film-grain");
  if (!host) return () => {};
  const range = host.querySelector('input[type="range"]');
  const out = host.querySelector("output");
  const btns = [...host.querySelectorAll(".mfg-seg button")];
  const offs = [];

  const setGrain = () => {
    const v = +range.value / 100;
    host.style.setProperty("--grain", v.toFixed(2));
    out.textContent = `${range.value}%`;
  };
  range.addEventListener("input", setGrain); offs.push(() => range.removeEventListener("input", setGrain));
  setGrain();

  const setMode = (mode) => {
    btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    host.classList.toggle("is-static", mode === "static");
  };
  btns.forEach((b) => { const f = () => setMode(b.dataset.mode); b.addEventListener("click", f); offs.push(() => b.removeEventListener("click", f)); });
  if (reduced()) setMode("static");

  // pause the CSS animation when offscreen (saves compositing on long docs pages)
  const grain = host.querySelector(".mfg-grain");
  const io = new IntersectionObserver(([e]) => { grain.style.animationPlayState = e.isIntersecting ? "running" : "paused"; });
  io.observe(host); offs.push(() => io.disconnect());

  return () => { offs.forEach((f) => f()); host.style.removeProperty("--grain"); };
}
