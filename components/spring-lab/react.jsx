// React: useSpring hook + a tap-to-move ball. Copy js/core.js into ./core.
import { useEffect, useRef, useState } from "react";
import { spring, springs, springToLinear } from "./core";

export function useSpring(initial, params, onUpdate) {
  const ref = useRef(null);
  const cb = useRef(onUpdate);
  cb.current = onUpdate;
  useEffect(() => {
    const from = ref.current ? ref.current.value : initial;
    ref.current?.stop();
    ref.current = spring(from, { ...params, onUpdate: (v) => cb.current(v) });
    return () => ref.current?.stop();
  }, [params.stiffness, params.damping, params.mass]);
  return ref;
}

export function SpringBall({ preset = "bouncy" }) {
  const [params, setParams] = useState(springs[preset]);
  const ball = useRef(null);
  const s = useSpring(0, params, (v) => { if (ball.current) ball.current.style.transform = `translate3d(${v}px,0,0)`; });
  const { easing, duration } = springToLinear(params);
  return (
    <div className="ma-spring-lab" style={{ display: "block", minHeight: 0 }}>
      <div className="msl-presets">
        {Object.keys(springs).map((k) => (
          <button key={k} type="button" aria-checked={params === springs[k]} onClick={() => setParams(springs[k])}>{k}</button>
        ))}
      </div>
      <div className="msl-track" onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        s.current.set(Math.max(14, Math.min(r.width - 60, e.clientX - r.left - 23)));
      }}>
        <span className="msl-rail" />
        <span className="msl-ball" ref={ball}><span className="msl-ball-core" /></span>
      </div>
      <code className="msl-code">transition: transform {duration}ms {easing};</code>
    </div>
  );
}
