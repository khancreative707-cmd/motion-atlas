// <DoorChainLock onChange={({ private: isPrivate }) => saveVisibility(isPrivate)} />
// Same markup + class names as demo.html so style.css works unchanged. The chain and door physics are the vanilla
// mount() from script.js (copy it next to this file as ./door-chain-lock.js, with ../../js/core.js as ./core.js); it
// draws the door/chain SVG and fires `dc:change` on the host.
import { useEffect, useRef } from "react";
import mountChain from "./door-chain-lock.js";

export function DoorChainLock({ onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountChain(el);
    const host = el.querySelector(".ma-door-chain-lock");
    const fn = (e) => cb.current?.(e.detail);
    host.addEventListener("dc:change", fn);
    return () => { host.removeEventListener("dc:change", fn); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-door-chain-lock ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 608<span className="dc-long"> — Door chain lock</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-dc-meta>chain on · crack 0 cm</span></div>
        <div className="dc-card">
          <div className="dc-side">
            <p className="dc-eyebrow">Settings · profile visibility</p>
            <h3 className="dc-title">Who gets <em>past the door?</em></h3>
            <button type="button" className="dc-switch" role="switch" aria-checked="true" data-dc-switch><span className="dc-track"><i /></span><span data-dc-switch-t>Chain on · private</span></button>
            <ul className="dc-sees" data-dc-sees aria-label="What visitors see">
              <li data-k="name"><span>Name &amp; photo</span><b>visible</b></li>
              <li data-k="work"><span>Work &amp; links</span><b>hidden</b></li>
              <li data-k="dm"><span>Messages</span><b>hidden</b></li>
            </ul>
          </div>
          <div className="dc-stage" data-dc-stage>
            <div className="dc-room" aria-hidden="true">
              <div className="dc-photo" data-dc-photo />
              <div className="dc-room-copy">
                <p className="dc-room-name">Inès Martel</p>
                <p className="dc-room-role">ceramicist · lisbon</p>
                <p className="dc-room-more">Studio visits on Fridays · 2 kilns · 31 works</p>
              </div>
            </div>
            <svg className="dc-svg" viewBox="0 0 600 380" aria-hidden="true" data-dc-svg />
          </div>
          <div className="dc-caption">
            <span className="dc-cap"><b>Door chain</b> · <i>open enough to be polite</i></span>
            <span className="ma-label dc-keys">flip the switch · drag the knob</span>
          </div>
          <p className="dc-sr" aria-live="polite" data-dc-live />
        </div>
      </div>
    </div>
  );
}
