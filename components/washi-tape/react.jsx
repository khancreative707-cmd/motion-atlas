// <WashiTape onPinned={() => saveToBoard(photoId)} />
// Same markup + class names as demo.html so style.css works unchanged. The roll, strips, lay-down and pin rule
// are the vanilla mount() from script.js (copy it next to this file as ./washi-tape.js; it loads its photo with
// new URL("../../assets/img/forest-sm.webp", import.meta.url), so point that at your own image). Returns cleanup.
import { useEffect, useRef } from "react";
import mountWashiTape from "./washi-tape.js";

export function WashiTape({ caption = "forest, 06:12", alt = "Misty pine forest at dawn", onPinned }) {
  const ref = useRef(null);
  const cb = useRef(onPinned);
  cb.current = onPinned;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountWashiTape(el);
    const h = () => cb.current?.();
    el.addEventListener("wt:pinned", h);
    return () => { el.removeEventListener("wt:pinned", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-washi-tape ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 248<span className="wt-long"> — Washi tape</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-wt-readout>loose · 0 of 2</span></div>
        <div className="wt-card">
          <div className="wt-head">
            <div>
              <p className="wt-eyebrow">Moodboard · 1 photo</p>
              <h3 className="wt-title">Tape it down, <em>it stays.</em></h3>
            </div>
            <span className="wt-status" data-wt-status>loose</span>
          </div>
          <div className="wt-board" data-wt-board>
            <figure className="wt-photo" data-wt-photo>
              <img className="wt-img" alt={alt} width="400" height="267" decoding="async" draggable="false" data-wt-img />
              <figcaption>{caption}</figcaption>
            </figure>
            <canvas className="wt-stuck" aria-hidden="true" />
            <canvas className="wt-live" aria-hidden="true" />
            <button type="button" className="wt-roll" aria-label="Tape roll. Drag tape off it and let go to stick it. Press Enter to tape the next corner of the photo." data-wt-roll />
            <span className="wt-hint ma-label" data-wt-hint>pull tape off the roll →</span>
          </div>
          <div className="wt-caption">
            <span className="wt-cap"><b>Washi</b> · <i>saving, but tactile</i></span>
            <span className="wt-actions">
              <span className="ma-label wt-keys">drag from the roll · enter</span>
              <button type="button" className="wt-btn" data-wt-clear disabled>Peel tape off</button>
            </span>
          </div>
          <p className="wt-sr" aria-live="polite" data-wt-live />
        </div>
      </div>
    </div>
  );
}
