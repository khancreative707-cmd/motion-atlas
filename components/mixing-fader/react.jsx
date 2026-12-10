// <MixingFader scene="work" onChange={({ levels }) => saveMix(levels)} />
// Same markup + class names as demo.html so style.css works unchanged. The servo/friction physics, meters and scene
// store are the vanilla mount() from script.js: copy it next to this file as ./mixing-fader.js.
// Recall from your own UI with ref.current.querySelector(".ma-mixing-fader").__mix.recall("sleep").
import { useEffect, useRef } from "react";
import mountMixingFader from "./mixing-fader.js";

export function MixingFader({ scene = "work", onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountMixingFader(el);
    const host = el.querySelector(".ma-mixing-fader");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("mix:change", h);
    return () => { host.removeEventListener("mix:change", h); cleanup(); };
  }, []);
  useEffect(() => { ref.current?.querySelector(".ma-mixing-fader")?.__mix?.recall(scene); }, [scene]);
  return (
    <div ref={ref}>
      <div className="ma-mixing-fader ma-scene" data-mix data-scene={scene}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 441<span className="mx-long"> — mixing fader</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-mx-meta>6 ch · servo idle</span></div>
        <div className="mx-card">
          <div className="mx-head">
            <div>
              <p className="mx-eyebrow">Notifications · mix desk</p>
              <p className="mx-title">Scene <em data-mx-name>deep work</em><span className="mx-edited" data-mx-edited>edited</span></p>
            </div>
            <div className="mx-tools">
              <div className="mx-scenes" role="radiogroup" aria-label="Scenes" data-mx-scenes />
              <button type="button" className="mx-store" data-mx-store aria-pressed="false">Store</button>
              <button type="button" className="mx-sound" data-mx-sound aria-pressed="false"><span className="mx-sound-dot" aria-hidden="true" /><span data-mx-sound-label>Sound off</span></button>
            </div>
          </div>
          <div className="mx-desk" data-mx-desk />
          <div className="mx-caption">
            <span className="mx-capt"><b>Recall</b> · <i>the faders remember so you don't have to</i></span>
            <span className="ma-label mx-keys">grab a cap mid-flight</span>
          </div>
          <p className="mx-sr" aria-live="polite" data-mx-live />
        </div>
      </div>
    </div>
  );
}
export default MixingFader;
