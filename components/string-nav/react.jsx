// <StringNav items={[{ label: "Index", title: "Everything, <em>hanging by a thread.</em>", body: "…", img: "hall", cap: "…", meta: "f/2.8" }, …]} />
// Same markup + class names as demo.html, so style.css works unchanged. The physics engine is the vanilla
// mount() from script.js (copy it next to this file as ./string-nav.js) — it owns the rAF loop, verlet strings,
// pendulum tags and the opt-in Karplus-Strong synth, and returns its own cleanup.
import { useEffect, useRef } from "react";
import mountStringNav from "./string-nav.js";

export function StringNav({ items, initial = 0, label = "Fig. 04" }) {
  const ref = useRef(null);
  const first = items[initial];
  useEffect(() => mountStringNav(ref.current), [items]);
  return (
    <div ref={ref}>
      <div className="ma-string-nav ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">{label}<span className="sn-long"> — Plucked navigation</span></span></div>
        <div className="ma-scene-meta tr sn-meta-tr">
          <button type="button" className="sn-sound" role="switch" aria-checked="false" aria-label="Plucked sound">
            <span className="sn-sound-dot" aria-hidden="true" /><span className="sn-sound-label">Sound off</span>
          </button>
        </div>
        <div className="sn-frame">
        <article className="sn-page" aria-live="polite">
          <div className="sn-copy" data-sn-copy>
            <p className="sn-eyebrow"><span className="sn-ey-num">{String(initial + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}</span> — {first.label}</p>
            <h3 className="sn-title" dangerouslySetInnerHTML={{ __html: first.title }} />
            <p className="sn-body">{first.body}</p>
          </div>
          <figure className="sn-plate">
            <img data-sn-img src={`/assets/img/${first.img}-sm.webp`} alt={first.cap} width="267" height="480" loading="lazy" decoding="async" />
            <figcaption><span className="sn-cap"><b data-sn-cap-t>Plate {String(initial + 1).padStart(2, "0")}</b> · <i data-sn-cap-i>{first.cap}</i></span><span className="ma-label" data-sn-cap-m>{first.meta}</span></figcaption>
          </figure>
        </article>
        <div className="sn-rig">
          <div className="sn-ceiling" aria-hidden="true"><span className="sn-rail" /></div>
          <svg className="sn-strings" aria-hidden="true" />
          <nav className="sn-nav" aria-label="Sections">
            {items.map((it, i) => (
              <button key={it.label} type="button" className="sn-tag" aria-current={i === initial ? "page" : undefined}
                data-title={it.title} data-body={it.body} data-img={it.img} data-cap={it.cap} data-meta={it.meta}>
                <span className="sn-knot" aria-hidden="true" /><span className="sn-num">{String(i + 1).padStart(2, "0")}</span><span className="sn-word">{it.label}</span>
              </button>
            ))}
          </nav>
        </div>
        </div>
        <div className="ma-scene-meta bl"><span className="ma-label">Sweep to pluck · pull to go</span></div>
        <div className="ma-scene-meta br"><span className="ma-index" data-sn-readout>{items.length} strings · at rest</span></div>
      </div>
    </div>
  );
}
