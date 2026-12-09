// React: <VelocityMarquee scrollerRef={ref} speed={40}>Momentum ✦ Velocity ✦</VelocityMarquee>
// Pass the scroll container whose velocity should drive it (or omit to use window). Uses style.css classes.
import { useEffect, useRef } from "react";
import { lerp, clamp } from "./core";

export function VelocityMarquee({ scrollerRef, speed = 40, boost = 0.006, maxSkew = 10, className = "mvm-big", children }) {
  const rowRef = useRef(null), innerRef = useRef(null);
  useEffect(() => {
    const sc = scrollerRef?.current;
    const getTop = () => (sc ? sc.scrollTop : window.scrollY);
    const group = innerRef.current.firstElementChild;
    let x = 0, last = getTop(), vel = 0, skew = 0, dir = 1, raf = 0, t0 = performance.now(), hover = 1, hoverT = 1;
    const w = () => group.offsetWidth || 1;
    const enter = () => (hoverT = 0.12), leave = () => (hoverT = 1);
    rowRef.current.addEventListener("pointerenter", enter); rowRef.current.addEventListener("pointerleave", leave);
    const frame = (t) => {
      const dt = Math.min(0.05, (t - t0) / 1000); t0 = t;
      const top = getTop(), d = top - last; last = top;
      vel = lerp(vel, dt ? d / dt : 0, 0.18); if (Math.abs(d) > 0.5) dir = Math.sign(d);
      hover = lerp(hover, hoverT, 0.08);
      skew = lerp(skew, clamp(-vel * 0.0088, -maxSkew, maxSkew), 0.12);
      x -= speed * (1 + Math.abs(vel) * boost) * dir * hover * dt;
      x = ((x % w()) - w()) % w();
      innerRef.current.style.transform = `translate3d(${x}px,0,0) skewX(${skew}deg)`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const row = rowRef.current;
    return () => { cancelAnimationFrame(raf); row.removeEventListener("pointerenter", enter); row.removeEventListener("pointerleave", leave); };
  }, [speed, boost, maxSkew]);
  return (
    <div className={"mvm-row " + className} ref={rowRef}>
      <div className="mvm-inner" ref={innerRef}>
        <div className="mvm-group">{children}</div>
        <div className="mvm-group" aria-hidden="true">{children}</div>
        <div className="mvm-group" aria-hidden="true">{children}</div>
      </div>
    </div>
  );
}
