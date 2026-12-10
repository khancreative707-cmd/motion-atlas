// <GearTrainSettings onExport={(settings) => queueExport(settings)} />
// Same markup + class names as demo.html so style.css works unchanged. The gear train (mesh phase, ratios, stops,
// clutches, inertia) is the vanilla mount() from script.js — copy it next to this file as ./gear-train-settings.js.
// It builds the gears into the SVG, owns the loop, fires `gt:export` from the Export button and returns its cleanup.
import { useEffect, useRef } from "react";
import mountGearTrain from "./gear-train-settings.js";

const ROWS = [
  { key: "b", name: "Resolution", tag: "36T · 2:1", val: "1080p" },
  { key: "c", name: "Quality", tag: "27T · 3:2", val: "82%" },
  { key: "d", name: "Frame rate", tag: "30T · 5:3", val: "30 fps" },
];

export function GearTrainSettings({ eyebrow = "Export · a 30 s clip", onExport }) {
  const ref = useRef(null);
  const cb = useRef(onExport);
  cb.current = onExport;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountGearTrain(el);
    const host = el.querySelector(".ma-gear-train-settings");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("gt:export", h);
    return () => { host.removeEventListener("gt:export", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-gear-train-settings ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 320<span className="gt-long"> — Gear train settings</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-gt-meta>3 linked · 0 held</span></div>
        <div className="gt-card">
          <div className="gt-head">
            <p className="gt-eyebrow">{eyebrow}</p>
            <h3 className="gt-title">Turn one, <em>tune them all.</em></h3>
          </div>
          <ul className="gt-rows">
            {ROWS.map((r) => (
              <li className="gt-row" data-gt-row={r.key} key={r.key}>
                <span className="gt-name">{r.name} <small className="ma-index">{r.tag}</small></span>
                <b className="gt-val" data-gt-val>{r.val}</b>
                <button type="button" className="gt-hold" aria-pressed="false" data-gt-hold aria-label={`Hold ${r.name.toLowerCase()} (pull its gear out of mesh)`}>hold</button>
                <i className="gt-bar" aria-hidden="true"><i data-gt-bar /></i>
              </li>
            ))}
          </ul>
          <div className="gt-foot">
            <p className="gt-size"><span className="ma-label">est. file</span><b data-gt-size>18 MB</b></p>
            <button type="button" className="gt-cta" data-gt-cta>Export</button>
          </div>
          <div className="gt-stage">
            <svg className="gt-svg" viewBox="20 40 380 352" aria-hidden="true">
              <rect className="gt-plate" x="26" y="46" width="368" height="340" rx="24" />
              <g className="gt-screws"><circle cx="48" cy="68" r="3.2" /><circle cx="372" cy="68" r="3.2" /><circle cx="48" cy="364" r="3.2" /><circle cx="372" cy="364" r="3.2" /></g>
              <g data-gt-layer />
            </svg>
            <div className="gt-hits" data-gt-hits />
          </div>
          <div className="gt-caption">
            <span className="gt-cap"><b>Gear train</b> · <i>one crank, three opinions</i></span>
            <span className="ma-label gt-keys">drag any gear · ← →</span>
          </div>
          <p className="gt-sr" aria-live="polite" data-gt-live />
        </div>
      </div>
    </div>
  );
}
