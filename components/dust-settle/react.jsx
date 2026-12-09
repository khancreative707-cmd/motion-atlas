// React: <DustSettle /> — wraps the vanilla module (copy script.js as dust-settle.js and js/core.js as core.js, fix the import).
// Put data-ds-surface on any card whose top edge should collect dust, data-ds-text on headlines.
import { useEffect, useRef } from "react";
import mountDust from "./dust-settle.js";

export function DustSettle({ title = "Leave it alone and it", word = "gathers" }) {
  const ref = useRef(null);
  useEffect(() => mountDust(ref.current), []);
  return (
    <div ref={ref}>
      <div className="ma-dust-settle ma-scene">
        <div className="ds-shaft" aria-hidden="true" />
        <header className="ds-head">
          <p className="ds-eyebrow">Fig. 09 — Idle dust</p>
          <div className="ds-clock" data-ds-surface="" role="timer" aria-label="Idle time">
            <span className="ds-clock-dot" aria-hidden="true" />
            <span className="ds-clock-label" data-ds-state="">present</span>
            <span className="ds-clock-time" data-ds-clock="">00:00.0</span>
          </div>
        </header>
        <div className="ds-board">
          <article className="ds-card ds-main" data-ds-surface="">
            <p className="ds-kicker">Reading room · No. 04</p>
            <h3 className="ds-title" data-ds-text="">{title} <em>{word}</em> dust.</h3>
            <p className="ds-body">Stop moving for a couple of seconds. Move, scroll or tap and it puffs away.</p>
            <div className="ds-row">
              <button type="button" className="ds-btn" data-ds-surface="">Mark all as read</button>
              <span className="ds-meta">3 unread · <i>since you left</i></span>
            </div>
          </article>
          <aside className="ds-side">
            <figure className="ds-card ds-photo" data-ds-surface="">
              <img src="/assets/img/dunes-sm.webp" alt="Black dunes catching low amber light" width="320" height="200" />
              <figcaption><span><b>Plate 09</b> · <i>sand, but slower</i></span><span className="ma-label">f/8</span></figcaption>
            </figure>
            <div className="ds-card ds-stat" data-ds-surface=""><span className="ma-label">grains settled</span><span className="ds-stat-num" data-ds-count="">0</span></div>
          </aside>
        </div>
        <div className="ds-toast" role="status" aria-live="polite" data-ds-toast="" />
        <canvas className="ds-canvas" aria-hidden="true" />
        <div className="ma-scene-meta bl ds-cap" aria-hidden="true"><span><b>Dust settle</b> · <i>the screensaver that does chores</i></span></div>
      </div>
    </div>
  );
}
