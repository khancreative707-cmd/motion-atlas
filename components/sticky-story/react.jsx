// React: <StickyStory steps={[{title, text, label}]} renderVisual={(step) => <YourArt step={step} />} />
// Uses style.css class names; the active step drives whatever visual you render in the pinned panel.
import { useEffect, useRef, useState } from "react";

export function StickyStory({ steps, renderVisual }) {
  const vp = useRef(null);
  const [step, setStep] = useState(1);
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setStep(+e.target.dataset.step)), { root: vp.current, rootMargin: "-45% 0px -45% 0px" });
    vp.current.querySelectorAll(".mst-step").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [steps.length]);
  return (
    <div className="ma-sticky-story ma-scene" data-step={step}>
      <div className="mst-viewport" ref={vp}>
        <div className="mst-grid">
          <div className="mst-steps">
            {steps.map((s, i) => (
              <section key={i} className={"mst-step" + (step === i + 1 ? " is-active" : "")} data-step={i + 1}>
                <span className="ma-index mst-n">{String(i + 1).padStart(2, "0")} / {String(steps.length).padStart(2, "0")}</span><h4>{s.title}</h4><p>{s.text}</p>
              </section>
            ))}
          </div>
          <div className="mst-sticky">
            <figure className="mst-panel">
              <div className="mst-canvas" aria-hidden="true">{renderVisual(step) /* e.g. a photo (.mst-ph) plus .mst-bit shapes */}</div>
              <figcaption className="mst-head"><span><b className="mst-label">{steps[step - 1]?.label}</b> · <i className="mst-aside">{steps[step - 1]?.aside}</i></span><span className="mst-count ma-label"><b>{String(step).padStart(2, "0")}</b> / {String(steps.length).padStart(2, "0")}</span></figcaption>
            </figure>
          </div>
        </div>
      </div>
    </div>
  );
}
