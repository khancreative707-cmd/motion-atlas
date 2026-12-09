// <CircuitBeams nodes={[{label:"Database", icon:<DbIcon/>, x:12, y:22, flow:"in", dur:2.8}, ...]} hub={<Logo/>} />
// Routing/pulse logic is the vanilla mount (copy script.js as circuitBeams.js); React only renders the nodes.
import { useEffect, useRef } from "react";
import mount from "./circuitBeams";

export function CircuitBeams({ nodes, hub, title = "Integrations" }) {
  const ref = useRef(null);
  useEffect(() => mount(ref.current), [nodes]);
  return (
    <div ref={ref}>
      <div className="ma-circuit-beams ma-scene">
        <svg className="cb-svg" aria-hidden="true">
          <defs>
            <linearGradient id="ma-circuit-beams-grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1000" y2="0">
              <stop className="cb-s1" offset="0" /><stop className="cb-s2" offset="0.5" /><stop className="cb-s1" offset="1" />
            </linearGradient>
          </defs>
          <g className="cb-traces" /><g className="cb-pads" /><g className="cb-pulses" />
        </svg>
        <p className="cb-kicker">{title}</p>
        <ul className="cb-nodes" aria-label="Connected services">
          {nodes.map((n) => (
            <li key={n.label} className="cb-node" data-node data-flow={n.flow || "in"} data-dur={n.dur || 3} style={{ "--x": `${n.x}%`, "--y": `${n.y}%` }}>
              <span className="cb-node-ico">{n.icon}</span><span className="cb-node-label">{n.label}</span>
            </li>
          ))}
        </ul>
        <div className="cb-hub" data-hub><span className="cb-hub-ring" />{hub}</div>
      </div>
    </div>
  );
}
