// <PunchCard rows={[{ key: "autosave", label: "Auto-save drafts" }]} onChange={({ key, on, mask }) => save(key, on)} />
// Same markup + class names as demo.html so style.css works unchanged. The chad physics are the vanilla mount() from
// script.js (copy it next to this file as ./punch-card.js); it fires `pc:change` on the host with { key, on, mask, hex }.
import { useEffect, useRef } from "react";
import mountPunchCard from "./punch-card.js";

const DEFAULT_ROWS = [
  { key: "autosave", label: "Auto-save drafts" }, { key: "digest", label: "Weekly digest email" }, { key: "telemetry", label: "Share usage telemetry" },
  { key: "beta", label: "Beta channel" }, { key: "publish", label: "Publish on merge" }, { key: "profile", label: "Public profile" },
];

export function PunchCard({ rows = DEFAULT_ROWS, onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountPunchCard(el);
    const host = el.querySelector(".ma-punch-card");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("pc:change", fn);
    return () => { host.removeEventListener("pc:change", fn); cleanup(); };
  }, [rows.length]);
  return (
    <div ref={ref}>
      <div className="ma-punch-card ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 33<span className="pc-long"> — Punch-card settings</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-pc-readout>0x00</span></div>
        <div className="pc-stage" data-pc-stage>
          <article className="pc-card" data-pc-card aria-label="Settings card">
            <header className="pc-head"><span>Workspace · settings</span><span>80 col</span></header>
            <ul className="pc-rows">
              {rows.map((r, i) => (
                <li className="pc-row" key={r.key}>
                  <span className="pc-no">{String(i + 1).padStart(2, "0")}</span><span className="pc-label">{r.label}</span>
                  <button type="button" role="switch" aria-checked="false" className="pc-hole" data-pc-hole data-key={r.key} aria-label={r.label} />
                </li>
              ))}
            </ul>
            <footer className="pc-foot"><span className="pc-bits" data-pc-bits>000000</span><span className="pc-hex">→ <b data-pc-hex>0x00</b></span></footer>
          </article>
          <div className="pc-tray" data-pc-tray><span className="ma-label">Chad tray · <b data-pc-count>0</b></span><button type="button" className="pc-empty" data-pc-empty>Empty</button></div>
          <canvas className="pc-canvas" aria-hidden="true" />
        </div>
        <div className="pc-caption"><span className="pc-cap"><b>Settings</b> · <i>every yes leaves a hole</i></span><span className="ma-label">space toggles a hole</span></div>
        <p className="pc-sr" aria-live="polite" data-pc-live />
      </div>
    </div>
  );
}
