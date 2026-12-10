// <RibbonBookmark paragraphs={["…", "…"]} onMark={(i) => save(i)} />
// Same markup + class names as demo.html so style.css works unchanged. The ribbon is the vanilla mount() from
// script.js (copy it next to this file as ./ribbon-bookmark.js); it adds the margin buttons and returns its cleanup.
import { useEffect, useRef } from "react";
import mountRibbon from "./ribbon-bookmark.js";

export function RibbonBookmark({ title = "On putting", aside = "a book down.", paragraphs = [], onMark }) {
  const ref = useRef(null);
  const cb = useRef(onMark);
  cb.current = onMark;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountRibbon(el);
    const h = (e) => cb.current?.(e.detail.index);
    el.addEventListener("rb:mark", h);
    return () => { el.removeEventListener("rb:mark", h); cleanup(); };
  }, [paragraphs.length]);
  return (
    <div ref={ref}>
      <div className="ma-ribbon-bookmark ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 568<span className="rb-long"> — Ribbon bookmark</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-rb-readout>marked · §2</span></div>
        <div className="rb-card">
          <div className="rb-head">
            <div>
              <p className="rb-eyebrow">Essay · 9 min · issue 14</p>
              <h3 className="rb-title">{title} <em>{aside}</em></h3>
            </div>
            <button type="button" className="rb-btn rb-go" data-rb-jump>Back to the ribbon</button>
          </div>
          <div className="rb-reader" data-rb-reader>
            <div className="rb-scroll" data-rb-scroll tabIndex={0} aria-label="Essay text. Each paragraph has a 'mark here' button in the margin.">
              <article className="rb-article" data-rb-article>
                {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
              </article>
            </div>
            <canvas className="rb-canvas" data-rb-canvas aria-hidden="true" />
            <div className="rb-band" aria-hidden="true" />
          </div>
          <div className="rb-caption">
            <span className="rb-cap"><b>Ribbon</b> · <i>it keeps your place, not your score</i></span>
            <span className="ma-label rb-keys">tap the margin · drag the ribbon</span>
          </div>
          <p className="rb-sr" aria-live="polite" data-rb-live />
        </div>
      </div>
    </div>
  );
}
