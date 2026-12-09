// React: <EasingCurve token="--ma-ease-out" /> draws a token's exact curve and races a runner with it.
import { useEffect, useRef, useState } from "react";

const X = (t) => 12 + t * 136, Y = (v) => 90 - ((v + 0.25) / 1.5) * 80;

export function EasingCurve({ token = "--ma-ease-out", duration = 1200 }) {
  const ref = useRef(null), runner = useRef(null), lane = useRef(null);
  const [pts, setPts] = useState([0.25, 0.1, 0.25, 1]);
  useEffect(() => {
    const raw = getComputedStyle(ref.current).getPropertyValue(token);
    const n = (raw.match(/-?\d*\.?\d+/g) || []).map(Number);
    if (n.length >= 4) setPts(n.slice(0, 4));
  }, [token]);
  const [x1, y1, x2, y2] = pts;
  const css = `cubic-bezier(${pts.join(", ")})`;
  const play = () => {
    const d = lane.current.clientWidth - runner.current.offsetWidth - 8;
    runner.current.animate([{ transform: "translateX(0)" }, { transform: `translateX(${d}px)` }], { duration, easing: css, fill: "forwards" });
  };
  return (
    <div className="ma-easing-curves" style={{ minHeight: 0 }} ref={ref}>
      <article className="mec-card">
        <header className="mec-head"><div className="mec-name"><b>{token.replace("--ma-ease-", "")}</b><code>{token}</code></div>
          <button type="button" className="mec-copy" onClick={() => navigator.clipboard?.writeText(css)}>Copy</button></header>
        <svg className="mec-plot" viewBox="0 0 160 100" aria-hidden="true">
          <rect className="mec-box" x={X(0)} y={Y(1)} width={X(1) - X(0)} height={Y(0) - Y(1)} />
          <line className="mec-handle" x1={X(0)} y1={Y(0)} x2={X(x1)} y2={Y(y1)} />
          <line className="mec-handle" x1={X(1)} y1={Y(1)} x2={X(x2)} y2={Y(y2)} />
          <path className="mec-curve" d={`M${X(0)} ${Y(0)} C${X(x1)} ${Y(y1)} ${X(x2)} ${Y(y2)} ${X(1)} ${Y(1)}`} />
        </svg>
        <div className="mec-lane" ref={lane} onClick={play}><span className="mec-runner" ref={runner} /></div>
        <p className="mec-desc"><span className="mec-val">{css}</span></p>
      </article>
    </div>
  );
}
