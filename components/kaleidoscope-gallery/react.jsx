// <KaleidoscopeGallery photos={[{ name: "silk", alt: "…" }, …]} fold={6} onChange={({ index }) => …} />
// `name` is a file in /assets/img (name.webp for the eyepiece, name-sm.webp for the thumb). Same markup and class
// names as demo.html, so style.css works unchanged; the mirror rendering, flywheel, keys, offscreen pause and
// cleanup live in this folder's script.js — copy it beside this file and point its core.js import at your copy.
import { useEffect, useRef } from "react";
import mount from "./script.js";

export default function KaleidoscopeGallery({ photos, fold = 6, loss = 0.93, onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange); cb.current = onChange;
  useEffect(() => {
    const cleanup = mount(ref.current);
    const host = ref.current.querySelector(".ma-kaleidoscope-gallery");
    const fn = (e) => cb.current && cb.current(e.detail);
    host.addEventListener("kg:change", fn);
    return () => { host.removeEventListener("kg:change", fn); cleanup(); };
  }, [photos, fold, loss]);
  return (
    <div ref={ref}>
      <div className="ma-kaleidoscope-gallery ma-scene" data-fold={fold} data-loss={loss}>
        <span data-kg-hint hidden />
        <div className="kg-wrap">
          <div className="kg-copy">
            <div className="kg-thumbs" role="radiogroup" aria-label="Photo">
              {photos.map((p, i) => (
                <button key={p.name} type="button" className="kg-thumb" role="radio" aria-checked={i === 0} tabIndex={i === 0 ? 0 : -1} data-img={p.name} aria-label={p.alt}>
                  <img alt="" width="64" height="64" />
                </button>
              ))}
            </div>
            <div className="kg-row">
              <div className="kg-seg" role="group" aria-label="Mirror angle">
                {[4, 6, 8].map((f) => <button key={f} type="button" data-kg-fold={f} aria-pressed={f === fold}>{(180 / f).toFixed(1).replace(/\.0$/, "")}°</button>)}
              </div>
              <dl className="kg-read"><div><dt>Tube</dt><dd data-kg-ang>0°</dd></div><div><dt>Segments</dt><dd data-kg-seg>{fold * 2}</dd></div></dl>
            </div>
            <figure className="kg-object"><canvas aria-hidden="true" /><figcaption>Object cell</figcaption></figure>
          </div>
          <div className="kg-stage">
            <div className="kg-eye" tabIndex={0} role="slider" aria-label="Tube angle" aria-valuemin={0} aria-valuemax={359} aria-valuenow={0}>
              <canvas aria-hidden="true" />
            </div>
          </div>
        </div>
        <p className="kg-sr" aria-live="polite" data-kg-live />
      </div>
    </div>
  );
}
