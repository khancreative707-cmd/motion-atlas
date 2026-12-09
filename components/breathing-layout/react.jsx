// <BreathingLayout tiles={TILES} />
// React wrapper for Breathing Layout. Renders the same markup/class names as demo.html (style.css applies as-is);
// script.js (vanilla, no deps) measures, infers attention and springs each tile between densities.
// Each tile: { id, min: 0|1|2, label, value, unit?, delta?, aside?, spark?: number[], photo?, log?: [time, src, msg, tag][] }
import { useEffect, useRef } from "react";
import mount from "./script.js";

export const TILES = [
  { id: "hero", min: 0, label: "Revenue · 30d", tag: "usd", value: "48.2", unit: "k", delta: "+12.4%", aside: "a good month, allegedly", spark: [3, 4, 3.6, 5, 4.6, 6, 5.8, 7.2, 6.6, 8, 8.6, 9.4] },
  { id: "photo", min: 0, label: "Field note", photo: { src: "/assets/img/ocean-sm.webp", alt: "Aerial view of waves at dusk" }, aside: "the tide doesn’t refresh" },
  { id: "riders", min: 0, label: "Active now", live: true, value: "1,284", delta: "+38", aside: "since you blinked", spark: [5, 6, 5, 7, 6, 8, 7, 7, 9, 8, 10, 9] },
  { id: "conv", min: 0, label: "Conversion", value: "3.9", unit: "%", delta: "+0.3", aside: "steady hands", spark: [4, 4.2, 3.9, 4.4, 4.1, 4.6, 4.3, 4.8, 4.4, 4.9, 4.7, 5] },
  { id: "lat", min: 1, label: "Latency p95", value: "182", unit: "ms", delta: "−14", aside: "fast enough to argue about", spark: [6, 5, 7, 5, 6, 9, 6, 5, 6, 5, 7, 6] },
  { id: "churn", min: 1, label: "Churn", value: "1.2", unit: "%", delta: "−0.4", aside: "they stay for the font", spark: [8, 7, 7.5, 6, 6.4, 5, 5.6, 4.4, 4.8, 4, 3.6, 3.2] },
  { id: "queue", min: 2, label: "Support queue", value: "37", delta: "+9", aside: "busy", spark: [3, 5, 4, 6, 8, 7, 9, 8, 6, 7, 5, 6] },
  { id: "err", min: 2, label: "Error rate", value: "0.04", unit: "%", delta: "±0", aside: "quiet", spark: [2, 2, 3, 2, 2, 6, 3, 2, 2, 3, 2, 2] },
  { id: "log", min: 2, label: "Event log", tag: "tail -f", log: [
    ["19:42:07", "api", "p95 spike 412ms on /checkout", "ack"], ["19:41:52", "billing", "3 invoices retried, 3 paid", "ok"],
    ["19:41:30", "edge", "cache warmed in bom1, sin1", "ok"], ["19:40:58", "auth", "magic-link rate limit raised to 12/min", "info"]] },
];

function Tile({ t }) {
  return (
    <article className={`bl-tile t-${t.id}`} data-min={t.min}>
      <div className="bl-bg">{t.photo && <img src={t.photo.src} alt={t.photo.alt} width="480" height="320" loading="lazy" decoding="async" />}</div>
      <div className="bl-in">
        <p className="bl-k"><span>{t.live && <span className="bl-live" />}{t.label}</span>{t.tag && <span className="bl-tag">{t.tag}</span>}</p>
        {t.photo && <p className="bl-cap"><i>{t.aside}</i></p>}
        {t.value && (
          <div className="bl-row">
            <p className="bl-v">{t.value}{t.unit && <small>{t.unit}</small>}</p>
            {t.spark && <svg className="bl-spark" data-s={t.spark.join(",")} viewBox="0 0 100 30" preserveAspectRatio="none" />}
          </div>
        )}
        {t.value && <p className="bl-d"><b>{t.delta}</b> <i>{t.aside}</i></p>}
        {t.log && <ol className="bl-log">{t.log.map(([tm, s, m, tag]) => <li key={tm}><time>{tm}</time><span>{s}</span><em>{m}</em><b>{tag}</b></li>)}</ol>}
      </div>
    </article>
  );
}

export function BreathingLayout({ tiles = TILES }) {
  const ref = useRef(null);
  useEffect(() => mount(ref.current), []);
  return (
    <div className="ma-breathing-layout ma-scene" data-mode="auto" ref={ref}>
      <div className="ma-scene-meta tl"><span className="ma-index">017 / 018</span><span className="ma-label bl-hide-sm">Breathing layout</span></div>
      <div className="ma-scene-meta tr"><span className="ma-label bl-hint">Move fast. Then stop.</span></div>
      <header className="bl-top">
        <div className="bl-intro">
          <p className="bl-eyebrow">Original — Adaptive density</p>
          <h3 className="bl-title">The page <em>exhales</em><br />when you do.</h3>
        </div>
        <div className="bl-meter" aria-label="Inferred attention">
          <svg className="bl-lung" viewBox="0 0 48 48" aria-hidden="true"><circle className="bl-lung-o" cx="24" cy="24" r="21" /><circle className="bl-lung-i" cx="24" cy="24" r="12" /></svg>
          <div className="bl-meter-txt">
            <p className="bl-state" aria-live="polite"><span className="bl-state-w">calm</span></p>
            <p className="bl-read"><span>attn <b className="bl-a">0.00</b></span><span><b className="bl-rpm">6</b> br/min</span></p>
          </div>
          <canvas className="bl-trace" width="150" height="38" aria-hidden="true" />
          <div className="bl-seg" role="radiogroup" aria-label="Density">
            {[["auto", "Auto"], ["0", "Calm"], ["1", "Focus"], ["2", "Busy"]].map(([v, l]) => (
              <button type="button" role="radio" data-set={v} aria-checked={v === "auto"} key={v}>{l}</button>
            ))}
          </div>
        </div>
      </header>
      <div className="bl-grid" data-d="0">{tiles.map((t) => <Tile t={t} key={t.id} />)}</div>
      <p className="bl-foot"><span><b>Breathing layout</b> · <i>it reads the room, not your mind</i></span><span className="ma-label bl-tiles">4 tiles · editorial</span></p>
    </div>
  );
}
export default BreathingLayout;
