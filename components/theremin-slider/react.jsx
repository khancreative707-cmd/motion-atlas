// <ThereminSlider snap={false} onSet={({ freq, note, volume }) => saveAlert({ freq, volume })} />
// Same markup + class names as demo.html so style.css works unchanged. Heterodyne pitch field, hands, glide and scope
// are the vanilla mount() from script.js: copy it next to this file as ./theremin-slider.js.
import { useEffect, useRef } from "react";
import mountTheremin from "./theremin-slider.js";

export function ThereminSlider({ snap = false, onChange, onSet }) {
  const ref = useRef(null);
  const cbs = useRef({ onChange, onSet });
  cbs.current = { onChange, onSet };
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountTheremin(el);
    const host = el.querySelector(".ma-theremin-slider");
    const c = (e) => cbs.current.onChange?.(e.detail), s = (e) => cbs.current.onSet?.(e.detail);
    host.addEventListener("thm:change", c); host.addEventListener("thm:set", s);
    return () => { host.removeEventListener("thm:change", c); host.removeEventListener("thm:set", s); cleanup(); };
  }, [snap]);
  return (
    <div ref={ref}>
      <div className="ma-theremin-slider ma-scene" data-thm data-snap={String(snap)}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 446<span className="th-long"> — theremin slider</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-th-meta>hands off</span></div>
        <div className="th-card">
          <div className="th-side">
            <p className="th-eyebrow">Alert tone · play it, don't pick it</p>
            <h3 className="th-title">Wave <em>at</em> it</h3>
            <p className="th-read"><span data-th-note>A4</span><small data-th-hz>440 hz</small></p>
            <div className="th-vol"><span className="ma-label">Volume</span><span className="th-bar"><i data-th-volbar /></span><output data-th-vol>60%</output></div>
            <div className="th-row">
              <button type="button" className="th-set" data-th-set>Set as alert</button>
              <button type="button" className="th-snap" data-th-snap aria-pressed={snap}>Snap to scale</button>
              <button type="button" className="th-sound" data-th-sound aria-pressed="false"><span className="th-sound-dot" aria-hidden="true" /><span data-th-sound-label>Sound off</span></button>
            </div>
            <p className="th-saved" data-th-saved>current alert · <b>—</b></p>
            <div className="th-caption"><span className="th-capt"><b>Tone</b> · <i>the closer you get, the higher it argues</i></span></div>
          </div>
          <div className="th-stage">
            <canvas className="th-canvas" data-th-canvas aria-hidden="true" />
            <div className="th-hit th-hit-vol" data-th-hvol tabIndex={0} role="slider" aria-label="Volume hand" aria-valuemin={0} aria-valuemax={100} aria-valuenow={60} />
            <div className="th-hit th-hit-pitch" data-th-hpitch tabIndex={0} role="slider" aria-label="Pitch hand" aria-valuemin={262} aria-valuemax={1800} aria-valuenow={440} />
          </div>
          <p className="th-sr" aria-live="polite" data-th-live />
        </div>
      </div>
    </div>
  );
}
export default ThereminSlider;
