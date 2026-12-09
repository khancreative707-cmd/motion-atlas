// <IconToggle icon="menu" off="Menu" on="Close"><MenuSvg/></IconToggle> — animations come from style.css via aria-pressed.
import { useState, useEffect } from "react";

export function IconToggle({ icon, on: onLabel, off: offLabel, revertAfter, onChange, children }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on || !revertAfter) return;
    const id = setTimeout(() => setOn(false), revertAfter);
    return () => clearTimeout(id);
  }, [on, revertAfter]);
  const label = on ? onLabel : offLabel;
  return (
    <button type="button" className="ai-tile" data-icon={icon} aria-pressed={on} aria-label={label}
      onClick={() => { setOn(!on); onChange?.(!on); }}>
      <span className="ai-icon">{children}</span>
      <span className="ai-label">{label}</span>
    </button>
  );
}

export const MenuSvg = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <line className="m1" x1="4" y1="6" x2="20" y2="6" /><line className="m2" x1="4" y1="12" x2="20" y2="12" /><line className="m3" x1="4" y1="18" x2="20" y2="18" />
  </svg>
);
export const CheckSvg = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle className="c-ring" cx="12" cy="12" r="8.6" pathLength="1" /><path className="c-check" d="M8.2 12.4l2.6 2.6 5-5.4" pathLength="1" />
  </svg>
);
export const HeartSvg = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <g className="h-burst">{[0, 60, 120, 180, 240, 300].map((a) => <circle key={a} cx="12" cy="12" r="1" style={{ "--a": `${a}deg` }} />)}</g>
    <path className="h-shape" d="M12 19.6s-7.6-4.5-7.6-9.9A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.6 2.4c0 5.4-7.6 9.9-7.6 9.9Z" />
  </svg>
);
// Usage:
// <div className="ma-animated-icons"><div className="ai-grid">
//   <IconToggle icon="menu" off="Menu" on="Close"><MenuSvg/></IconToggle>
//   <IconToggle icon="check" off="Todo" on="Done"><CheckSvg/></IconToggle>
//   <IconToggle icon="heart" off="Like" on="Liked"><HeartSvg/></IconToggle>
// </div></div>
// Copy the remaining SVGs (bell, trash, copy, search, download) verbatim from demo.html.
