// React: <BrutalButton color="yellow">Go</BrutalButton>, <BrutalSwitch label="Dark mode" />
import { useState } from "react";

export function BrutalButton({ color = "yellow", small, className = "", ...props }) {
  return <button type="button" className={`mnb-btn mnb-btn-${color}${small ? " mnb-sm" : ""} ${className}`} {...props} />;
}

export function BrutalSwitch({ label, defaultChecked = false, onChange }) {
  const [on, setOn] = useState(defaultChecked);
  return (
    <div className="mnb-panel">
      <span className="mnb-panel-label">{label}</span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} className="mnb-toggle"
        onClick={() => { setOn(!on); onChange?.(!on); }}><span className="mnb-knob" /></button>
    </div>
  );
}
// Wrap in <div className="ma-neo-brutalism">…</div> so the palette variables apply.
