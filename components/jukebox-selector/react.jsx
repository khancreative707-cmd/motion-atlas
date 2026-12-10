// <JukeboxSelector pick={2} onPlay={({ item }) => setStation(item)} />
// Same markup + class names as demo.html so style.css works unchanged. Carriage servo, hinge swing, platter and strips
// are the vanilla mount() from script.js: copy it next to this file as ./jukebox-selector.js (label photos load from
// ../../assets/img; adjust to your public folder).
import { useEffect, useRef } from "react";
import mountJukebox from "./jukebox-selector.js";

export function JukeboxSelector({ pick = 2, onPlay }) {
  const ref = useRef(null);
  const cb = useRef(onPlay);
  cb.current = onPlay;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountJukebox(el);
    const host = el.querySelector(".ma-jukebox-selector");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("jbx:play", h);
    return () => { host.removeEventListener("jbx:play", h); cleanup(); };
  }, []);
  useEffect(() => { ref.current?.querySelector(".ma-jukebox-selector")?.__jbx?.pick(pick); }, [pick]);
  return (
    <div ref={ref}>
      <div className="ma-jukebox-selector ma-scene" data-jbx data-pick={pick}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 450<span className="jb-long"> — jukebox selector</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-jb-meta>mechanism idle</span></div>
        <div className="jb-card">
          <div className="jb-cab"><canvas className="jb-canvas" data-jb-canvas aria-hidden="true" /></div>
          <div className="jb-side">
            <p className="jb-eyebrow">Focus radio · pick a mood</p>
            <p className="jb-code" data-jb-code>—</p>
            <h3 className="jb-title" data-jb-title>Choose a record</h3>
            <p className="jb-sub" data-jb-sub>the machine does the rest</p>
            <div className="jb-strips" role="radiogroup" aria-label="Records" data-jb-strips />
            <div className="jb-row">
              <button type="button" className="jb-sound" data-jb-sound aria-pressed="false"><span className="jb-sound-dot" aria-hidden="true" /><span data-jb-sound-label>Sound off</span></button>
              <span className="jb-capt"><b>Pick</b> · <i>worth the wait, by design</i></span>
            </div>
          </div>
          <p className="jb-sr" aria-live="polite" data-jb-live />
        </div>
      </div>
    </div>
  );
}
export default JukeboxSelector;
