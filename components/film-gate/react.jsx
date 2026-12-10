// <FilmGate frames={[{ name: "Chrome", thumb: "/assets/img/chrome-sm.webp", full: "/assets/img/chrome.webp" }, ...]} onChange={({ index, name }) => seek(index)} />
// Same markup + class names as demo.html so style.css works unchanged. The flywheel + pawl physics are the vanilla
// mount() from script.js (copy it next to this file as ./film-gate.js); it fires `fg:change` when a frame settles in the gate.
import { useEffect, useRef } from "react";
import mountFilmGate from "./film-gate.js";

export function FilmGate({ frames, onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountFilmGate(el);
    const host = el.querySelector(".ma-film-gate");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("fg:change", h);
    return () => { host.removeEventListener("fg:change", h); cleanup(); };
  }, [frames]);
  const first = frames[0];
  return (
    <div ref={ref}>
      <div className="ma-film-gate ma-scene" data-frames={frames.map((f) => f.name).join(",")}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 31<span className="fg-long"> — Film gate scrubber</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-fg-readout>frame 01 / {String(frames.length).padStart(2, "0")}</span></div>
        <div className="fg-card">
          <div className="fg-screen" data-fg-screen>
            <img className="fg-proj" data-fg-proj src={first.full} alt="" decoding="async" draggable="false" />
            <div className="fg-grain" aria-hidden="true" />
            <p className="fg-title"><span data-fg-name>{first.name}</span> <em data-fg-state>in the gate</em></p>
          </div>
          <div className="fg-reel" role="slider" tabIndex={0} aria-label="Scrub reel" aria-valuemin={1} aria-valuemax={frames.length} aria-valuenow={1}>
            <div className="fg-strip" data-fg-strip aria-hidden="true">
              {frames.map((f, i) => (
                <figure className="fg-frame" key={f.name} data-i={i} data-full={f.full}>
                  <img src={f.thumb} alt="" loading="lazy" decoding="async" draggable="false" />
                  <figcaption>{String(i + 1).padStart(2, "0")}</figcaption>
                </figure>
              ))}
            </div>
            <span className="fg-gate" aria-hidden="true" />
          </div>
          <div className="fg-caption">
            <span className="fg-cap"><b>Reel</b> · <i>the projector blinks, not you</i></span>
            <span className="ma-label fg-keys">drag · flick · ← →</span>
          </div>
          <p className="fg-sr" aria-live="polite" data-fg-live />
        </div>
      </div>
    </div>
  );
}
