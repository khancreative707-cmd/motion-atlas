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
    <div className="ma-sticky-story" data-step={step}>
      <div className="mst-viewport" ref={vp}>
        <div className="mst-grid">
          <div className="mst-steps">
            {steps.map((s, i) => (
              <section key={i} className={"mst-step" + (step === i + 1 ? " is-active" : "")} data-step={i + 1}>
                <span className="mst-n">{String(i + 1).padStart(2, "0")}</span><h4>{s.title}</h4><p>{s.text}</p>
              </section>
            ))}
          </div>
          <div className="mst-sticky">
            <div className="mst-panel">
              <div className="mst-head"><span className="mst-label">{steps[step - 1]?.label}</span><span className="mst-count"><b>{String(step).padStart(2, "0")}</b> / {String(steps.length).padStart(2, "0")}</span></div>
              <div className="mst-canvas" aria-hidden="true">{renderVisual(step)}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
