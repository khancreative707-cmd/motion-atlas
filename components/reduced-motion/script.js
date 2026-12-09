import { reduced } from "../../js/core.js";

// Toggles a scoped "reduced" class so the same entrance can be compared with its opacity-only fallback.
export default function mount(root) {
  const el = root.querySelector(".ma-reduced-motion");
  if (!el) return () => {};
  const sw = el.querySelector(".mrm-switch");
  const replayBtn = el.querySelector(".mrm-replay");
  const sys = el.querySelector(".mrm-system b");
  const total = el.querySelector(".mrm-tl-total");
  const timers = [];

  const systemReduced = reduced();
  sys.textContent = systemReduced ? "reduce" : "no preference";

  const replay = () => {
    el.classList.remove("is-playing");
    void el.offsetWidth; // restart CSS animations
    el.classList.add("is-playing");
  };
  const setReduced = (on) => {
    el.classList.toggle("is-reduced", on);
    sw.setAttribute("aria-checked", String(on));
    total.textContent = on ? "160ms" : "1020ms";
    replay();
  };

  if (systemReduced) {
    el.classList.add("is-reduced");
    sw.setAttribute("aria-checked", "true");
    sw.setAttribute("aria-disabled", "true");
    sw.title = "Your system already asks for reduced motion";
    total.textContent = "160ms";
  }

  const onSwitch = () => { if (!systemReduced) setReduced(sw.getAttribute("aria-checked") !== "true"); };
  sw.addEventListener("click", onSwitch);
  replayBtn.addEventListener("click", replay);

  // play the entrance the first time the demo is seen
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); timers.push(setTimeout(replay, 150)); } });
  io.observe(el);

  return () => {
    io.disconnect();
    timers.forEach(clearTimeout);
    sw.removeEventListener("click", onSwitch);
    replayBtn.removeEventListener("click", replay);
  };
}
