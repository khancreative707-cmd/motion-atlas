// <DotGrid gap={22} radius={120} />  — wraps the vanilla mount so the canvas logic lives in one place.
// Copy script.js next to this file as dotGrid.js (it only needs ./core).
import { useEffect, useRef } from "react";
import mount from "./dotGrid";

export function DotGrid({ gap = 22, radius = 120, repel = 12, children }) {
  const ref = useRef(null);
  useEffect(() => mount(ref.current), [gap, radius, repel]);
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <div className="ma-dot-grid" data-gap={gap} data-radius={radius} data-repel={repel}>
        <canvas className="dg-canvas" aria-hidden="true" />
        <div className="dg-overlay">{children}</div>
      </div>
    </div>
  );
}
