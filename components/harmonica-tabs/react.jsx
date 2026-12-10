// <HarmonicaTabs tab={0} onChange={({ index }) => setTab(index)} />
// Same markup + class names as demo.html so style.css works unchanged (panels are the <section>s, one per hole).
// The slide spring, reeds and tablist wiring are the vanilla mount() from script.js: copy it next to this file as
// ./harmonica-tabs.js.
import { useEffect, useRef } from "react";
import mountHarmonica from "./harmonica-tabs.js";

export function HarmonicaTabs({ tab = 0, onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountHarmonica(el);
    const host = el.querySelector(".ma-harmonica-tabs");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("hmc:change", h);
    return () => { host.removeEventListener("hmc:change", h); cleanup(); };
  }, []);
  useEffect(() => { ref.current?.querySelector(".ma-harmonica-tabs")?.__hmc?.select(tab); }, [tab]);
  return (
    <div ref={ref}>
      <div className="ma-harmonica-tabs ma-scene" data-hmc data-tab={tab}>
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 451<span className="hm-long"> — harmonica tabs</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-hm-meta>hole 1 / 5</span></div>
        <div className="hm-card">
          <div className="hm-head">
            <div>
              <p className="hm-eyebrow">Shop · the field recorder</p>
              <h3 className="hm-title">Atlas <em>R-10</em></h3>
            </div>
            <button type="button" className="hm-sound" data-hm-sound aria-pressed="false"><span className="hm-sound-dot" aria-hidden="true"></span><span data-hm-sound-label>Sound off</span></button>
          </div>
          <div className="hm-harp" data-hm-harp>
            <div className="hm-cover hm-cover-top" aria-hidden="true"><span className="hm-engrave">atlas · chromatic 5</span><div className="hm-nums" data-hm-nums></div></div>
            <div className="hm-comb" data-hm-comb>
              <div className="hm-holes" role="tablist" aria-label="Product details" data-hm-tabs></div>
              <div className="hm-slide" data-hm-slide aria-hidden="true"><span className="hm-knob"></span></div>
            </div>
            <div className="hm-cover hm-cover-bot" aria-hidden="true"><span className="hm-engrave">key of c · made to be played</span></div>
          </div>
          <div className="hm-panels" data-hmc-panels>
            <section data-name="Overview"><p className="hm-lede">A pocket recorder for rooms, rain and interviews: <span className="ma-hl">32-bit float</span>, so you can't clip it if you try.</p><ul className="hm-facts"><li><b>Battery</b><i /><span>18 h</span></li><li><b>Weight</b><i /><span>142 g</span></li><li><b>Price</b><i /><span>€349</span></li></ul></section>
            <section data-name="Specs"><p className="hm-lede">Two capsules in X/Y, a third for wind, one USB-C that does everything.</p><ul className="hm-facts"><li><b>Capsules</b><i /><span>2 × 14 mm + 1</span></li><li><b>Format</b><i /><span>32-bit / 96 kHz</span></li><li><b>Storage</b><i /><span>microSD to 1 TB</span></li></ul></section>
            <section data-name="Reviews"><p className="hm-lede">“It sounds like the room, not like a gadget in the room.”</p><ul className="hm-facts"><li><b>Average</b><i /><span>4.8 / 5</span></li><li><b>Reviews</b><i /><span>1,204</span></li><li><b>Returned</b><i /><span>1.6%</span></li></ul></section>
            <section data-name="Shipping"><p className="hm-lede">Ships in a paper tube from Lisbon, carbon-neutral, no plastic.</p><ul className="hm-facts"><li><b>EU</b><i /><span>2–3 days</span></li><li><b>UK / US</b><i /><span>4–6 days</span></li><li><b>Returns</b><i /><span>60 days</span></li></ul></section>
            <section data-name="FAQ"><p className="hm-lede">Yes, it works as a USB mic. No, it doesn't need an app. Maybe, it survives a drop.</p><ul className="hm-facts"><li><b>USB audio</b><i /><span>class-compliant</span></li><li><b>App</b><i /><span>optional</span></li><li><b>Warranty</b><i /><span>3 years</span></li></ul></section>
          </div>
          <div className="hm-caption"><span className="hm-capt"><b>Tabs</b> · <i>slide to a hole, let it breathe</i></span><span className="ma-label hm-keys">drag the slide · ← →</span></div>
        </div>
      </div>
    </div>
  );
}
export default HarmonicaTabs;
