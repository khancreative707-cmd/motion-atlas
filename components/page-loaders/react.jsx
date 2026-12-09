// React: const { navigate, overlayRef } = useRouteTransition(); <div ref={overlayRef} className="mpl-overlay" />
// navigate("curtain", () => setRoute("/work")) covers, runs your swap at the midpoint, then uncovers. Uses style.css.
import { useCallback, useRef } from "react";

const IN = "cubic-bezier(0.7,0,0.84,0)", OUT = "cubic-bezier(0.16,1,0.3,1)", INOUT = "cubic-bezier(0.65,0,0.35,1)";

export function useRouteTransition(duration = 1000) {
  const overlayRef = useRef(null);
  const navigate = useCallback(async (kind, swap) => {
    const ov = overlayRef.current;
    if (!ov || matchMedia("(prefers-reduced-motion: reduce)").matches) return swap();
    const anim = (el, kf, o) => el.animate(kf, { fill: "forwards", ...o }).finished;
    if (kind === "curtain") {
      const top = document.createElement("div"); top.className = "mpl-panel mpl-panel-top";
      const bot = document.createElement("div"); bot.className = "mpl-panel mpl-panel-bot";
      ov.append(top, bot);
      const h = duration * 0.42;
      await Promise.all([anim(top, [{ transform: "translateY(-100%)" }, { transform: "none" }], { duration: h, easing: INOUT }), anim(bot, [{ transform: "translateY(100%)" }, { transform: "none" }], { duration: h, easing: INOUT })]);
      swap();
      await Promise.all([anim(top, [{ transform: "none" }, { transform: "translateY(-100%)" }], { duration: h, easing: OUT }), anim(bot, [{ transform: "none" }, { transform: "translateY(100%)" }], { duration: h, easing: OUT })]);
    } else { // wipe
      const w = document.createElement("div"); w.className = "mpl-wipe"; ov.append(w);
      await anim(w, [{ transform: "translateX(-110%) skewX(-12deg)" }, { transform: "translateX(0) skewX(-12deg)" }], { duration: duration * 0.45, easing: IN });
      swap();
      await anim(w, [{ transform: "translateX(0) skewX(-12deg)" }, { transform: "translateX(110%) skewX(-12deg)" }], { duration: duration * 0.55, easing: OUT });
    }
    ov.replaceChildren();
  }, [duration]);
  return { navigate, overlayRef };
}
