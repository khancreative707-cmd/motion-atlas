// <Marquee duration="38s" reverse>{items}</Marquee>  — CSS does the loop; the hook only eases playbackRate.
import { useEffect, useRef } from "react";

export function Marquee({ children, duration = "38s", reverse = false, hoverRate = 0.18, paused = false }) {
  const track = useRef(null);
  const state = useRef({ hover: false, rate: 1 });
  useEffect(() => {
    const anim = track.current.getAnimations?.()[0];
    if (!anim || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf, last = performance.now();
    const step = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      const s = state.current, target = paused ? 0 : s.hover ? hoverRate : 1;
      s.rate += (target - s.rate) * (1 - Math.exp(-dt * 4.5));
      anim.playbackRate = s.rate;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [paused, hoverRate]);
  return (
    <div className="mq-row" data-dir={reverse ? "reverse" : undefined} style={{ "--mq-duration": duration }}
      onPointerEnter={() => (state.current.hover = true)} onPointerLeave={() => (state.current.hover = false)}>
      <div ref={track} className="mq-track">
        <div className="mq-group">{children}</div>
        <div className="mq-group" aria-hidden="true">{children}</div>
      </div>
    </div>
  );
}

// Editorial example (wrap in <div className="ma-marquee ma-scene">):
// <Marquee duration="48s">
//   <span className="mq-word">Design</span>
//   <span className="mq-pic" aria-hidden="true"><img src="/assets/img/chrome-sm.webp" alt="" width="480" height="261" loading="lazy" decoding="async" /></span>
//   <span className="mq-word mq-it">motion</span>
// </Marquee>
