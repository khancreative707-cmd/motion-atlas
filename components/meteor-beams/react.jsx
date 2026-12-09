// React: <Meteors count={14} /> and <BorderBeam color="var(--ma-accent)" /> (pure CSS; uses style.css)
import { useMemo } from "react";

export function Meteors({ count = 14 }) {
  const items = useMemo(() => Array.from({ length: count }, () => ({
    "--l": `${5 + Math.random() * 120}%`, "--d": `${(Math.random() * 6).toFixed(2)}s`,
    "--t": `${(3.2 + Math.random() * 3.8).toFixed(2)}s`, "--top": `${-10 + Math.random() * 40}%`,
  })), [count]);
  return <div className="mmb-sky" aria-hidden="true">{items.map((s, i) => <span key={i} className="mmb-meteor" style={s} />)}</div>;
}

export function BorderBeam({ color }) {
  const s = color ? { "--c": color } : undefined;
  return (
    <svg className="mmb-beam" aria-hidden="true">
      <rect className="mmb-track" pathLength="100" />
      <rect className="mmb-tail" pathLength="100" style={s} />
      <rect className="mmb-head" pathLength="100" style={s} />
    </svg>
  );
}
// <div className="ma-meteor-beams"><div className="mmb-grid"/><Meteors/><div className="mmb-cards"><article className="mmb-card"><BorderBeam/>…</article></div></div>
