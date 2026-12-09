// React tactile switch — same class names as style.css (wrap in <div className="ma-toggle-switch">).
import { useId, useState } from "react";

export function Switch({ checked, onChange, size, label, description, disabled, className = "", ...props }) {
  const id = useId();
  const [pressed, setPressed] = useState(false);
  const btn = (
    <button
      id={id} type="button" role="switch" aria-checked={checked} disabled={disabled}
      aria-describedby={description ? `${id}-d` : undefined}
      className={["mts-switch", size && `mts-${size}`, pressed && "is-pressed", className].filter(Boolean).join(" ")}
      onClick={() => onChange?.(!checked)}
      onKeyDown={(e) => (e.key === " " || e.key === "Enter") && setPressed(true)}
      onKeyUp={() => setPressed(false)} onBlur={() => setPressed(false)}
      {...props}
    >
      <span className="mts-thumb" />
    </button>
  );
  if (!label) return btn;
  return (
    <div className={`mts-row${disabled ? " is-disabled" : ""}`}>
      <div className="mts-copy">
        <label className="mts-label" htmlFor={id}>{label}</label>
        {description && <p className="mts-desc" id={`${id}-d`}>{description}</p>}
      </div>
      {btn}
    </div>
  );
}
// const [on, setOn] = useState(true);
// <Switch label="Push notifications" description="Pings for mentions." checked={on} onChange={setOn} />
// <Switch size="lg" aria-label="Wi-Fi" checked={on} onChange={setOn} />
