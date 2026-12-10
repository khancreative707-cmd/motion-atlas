// <BookshelfTilt onSelect={({ index, id, title }) => setBook(id)} />
// Same markup + class names as demo.html so style.css works unchanged. The shelf physics is the vanilla mount() from
// script.js (copy it next to this file as ./bookshelf-tilt.js, with ../../js/core.js as ./core.js); it builds the
// spines and fires `bt:select` on the host (index −1 when the book goes back).
import { useEffect, useRef } from "react";
import mountShelf from "./bookshelf-tilt.js";

export function BookshelfTilt({ onSelect }) {
  const ref = useRef(null);
  const cb = useRef(onSelect);
  cb.current = onSelect;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountShelf(el);
    const host = el.querySelector(".ma-bookshelf-tilt");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("bt:select", fn);
    return () => { host.removeEventListener("bt:select", fn); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-bookshelf-tilt ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 606<span className="bt-long"> — Bookshelf tilt</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-bt-meta>9 on the shelf</span></div>
        <div className="bt-card">
          <div className="bt-head">
            <p className="bt-eyebrow">Reading room · pick one</p>
            <h3 className="bt-title">Pull a spine. <em>The shelf will cope.</em></h3>
          </div>
          <div className="bt-case">
            <div className="bt-shelf" data-bt-shelf role="toolbar" aria-label="Books on the shelf" />
            <div className="bt-plank" aria-hidden="true" />
          </div>
          <div className="bt-detail" data-bt-detail role="region" aria-live="off" aria-label="Pulled book">
            <div className="bt-cover" data-bt-cover />
            <div className="bt-info">
              <p className="ma-label" data-bt-by>nothing pulled yet</p>
              <h4 className="bt-name" data-bt-name>Choose something to read.</h4>
              <p className="bt-blurb" data-bt-blurb>Tap or drag a spine upward. Neighbours will lean in to fill the gap, as neighbours do.</p>
              <div className="bt-actions">
                <button type="button" className="bt-borrow" data-bt-borrow disabled>Borrow · 21 days</button>
                <button type="button" className="bt-back" data-bt-back disabled>Put back</button>
              </div>
            </div>
          </div>
          <div className="bt-caption">
            <span className="bt-cap"><b>Bookshelf</b> · <i>gravity, but make it curated</i></span>
            <span className="ma-label bt-keys">tap a spine · esc to return</span>
          </div>
          <p className="bt-sr" aria-live="polite" data-bt-live />
        </div>
      </div>
    </div>
  );
}
