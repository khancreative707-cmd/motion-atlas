// <CassetteLabelWriter max={18} onStick={({ text }) => renamePlaylist(text)} />
// Same markup + class names as demo.html so style.css works unchanged. Wheel flywheel, trigger, tape feed and the label
// flight are the vanilla mount() from script.js: copy it next to this file as ./cassette-label-writer.js.
import { useEffect, useRef } from "react";
import mountLabelWriter from "./cassette-label-writer.js";

export function CassetteLabelWriter({ max = 18, onStick, onChange }) {
  const ref = useRef(null);
  const cbs = useRef({ onStick, onChange });
  cbs.current = { onStick, onChange };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountLabelWriter(el);
    const host = el.querySelector(".ma-cassette-label-writer");
    const s = (e) => cbs.current.onStick?.(e.detail), c = (e) => cbs.current.onChange?.(e.detail);
    host.addEventListener("clw:stick", s); host.addEventListener("clw:change", c);
    return () => { host.removeEventListener("clw:stick", s); host.removeEventListener("clw:change", c); cleanup(); };
  }, [max]);
  return (
    <div ref={ref}>
      <div className="ma-cassette-label-writer ma-scene" data-clw data-max={max}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 449<span className="cw-long"> — cassette label writer</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-cw-meta>0 / {max}</span></div>
        <div className="cw-card">
          <div className="cw-side">
            <p className="cw-eyebrow">Playlists · new mixtape</p>
            <h3 className="cw-title">Name it like it's <em>1987</em></h3>
            <label className="cw-field"><span className="ma-label">Playlist name</span><input type="text" className="cw-input" data-cw-input maxLength={max} autoComplete="off" spellCheck={false} placeholder="ROAD TRIP" /></label>
            <div className="cw-row">
              <button type="button" className="cw-stick" data-cw-stick>Stick it on</button>
              <button type="button" className="cw-clear" data-cw-clear>New strip</button>
            </div>
            <p className="cw-note">letters · a–z 0–9 &amp; - . and space</p>
            <div className="cw-caption"><span className="cw-capt"><b>Label</b> · <i>slightly crooked, entirely yours</i></span></div>
          </div>
          <div className="cw-stage" data-cw-stage>
            <div className="cw-cassette" aria-hidden="true">
              <div className="cw-shell">
                <div className="cw-label" data-cw-slot><span className="cw-label-a">A</span><span className="cw-label-lines" /></div>
                <div className="cw-window"><span className="cw-reel" data-cw-reel /><span className="cw-tape-mid" /><span className="cw-reel" data-cw-reel /></div>
                <div className="cw-foot"><i /><i /><i /><i /></div>
              </div>
            </div>
            <div className="cw-maker">
              <div className="cw-strip-wrap" data-cw-wrap><div className="cw-strip" data-cw-strip /></div>
              <div className="cw-body">
                <div className="cw-wheel-win" data-cw-wheelbox tabIndex={0} role="slider" aria-label="Character wheel" aria-valuemin={0} aria-valuemax={39} aria-valuenow={0} aria-valuetext="A">
                  <svg viewBox="-100 -100 200 200" className="cw-wheel-svg" aria-hidden="true"><g data-cw-wheel /><circle r="22" className="cw-hub" /></svg>
                  <span className="cw-pointer" aria-hidden="true" />
                </div>
                <span className="cw-trigger" data-cw-trigger aria-hidden="true" />
                <span className="cw-brand" aria-hidden="true">atlas · m-1</span>
              </div>
            </div>
          </div>
          <p className="cw-sr" aria-live="polite" data-cw-live />
        </div>
      </div>
    </div>
  );
}
export default CassetteLabelWriter;
