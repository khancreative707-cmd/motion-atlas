// React: fluid, container-relative type + a non-jittering counter. Reuses style.css class names.
import { useEffect, useState } from "react";

export function FluidHeading({ children, as: Tag = "h2", className = "mts-h1" }) {
  // Place inside any element with `container-type: inline-size` (the .mts-spec class does this).
  return <Tag className={`mts-s ${className}`}>{children}</Tag>;
}

export function TabularCounter({ start = 1284903.27, currency = "USD" }) {
  const [n, setN] = useState(start);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setN((v) => v + Math.random() * 137), 90);
    return () => clearInterval(id);
  }, []);
  const s = new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n);
  return <span className="mts-num mts-tab" style={{ fontVariantNumeric: "tabular-nums" }}>{s}</span>;
}

export function VariableWord({ text = "Aa Motion" }) {
  const [ax, setAx] = useState({ wght: 560, wdth: 100, slnt: 0, opsz: 32 });
  const fvs = Object.entries(ax).map(([k, v]) => `"${k}" ${v}`).join(", ");
  return (
    <div className="ma-type-scale" style={{ display: "block", minHeight: 0 }}>
      <div className="mts-var">
        <div className="mts-var-stage">
          <span className="mts-var-word" style={{ fontVariationSettings: fvs, fontWeight: ax.wght, fontStyle: `oblique ${-ax.slnt}deg` }}>{text}</span>
        </div>
        <div className="mts-axes">
          {[["wght", 100, 900], ["wdth", 75, 125], ["slnt", -12, 0], ["opsz", 8, 72]].map(([k, min, max]) => (
            <label key={k} className="mts-axis"><span className="mts-axis-top"><b>{k}</b><output>{ax[k]}</output></span>
              <input type="range" min={min} max={max} value={ax[k]} onChange={(e) => setAx({ ...ax, [k]: +e.target.value })} />
            </label>
          ))}
        </div>
        <code className="mts-fvs">font-variation-settings: {fvs};</code>
      </div>
    </div>
  );
}
