// React stepper + scroll progress. Same class names as style.css (wrap in <div className="ma-stepper">).
import { useEffect, useRef, useState } from "react";

export function Stepper({ steps, children /* (index) => ReactNode */, onFinish }) {
  const [cur, setCur] = useState(0);
  const [dir, setDir] = useState(1);
  const go = (i) => { setDir(i > cur ? 1 : -1); setCur(i); };
  const last = steps.length - 1;
  return (
    <section className="mst-card mst-wizard">
      <ol className="mst-steps" aria-label="Steps">
        <li className="mst-track" aria-hidden="true"><i className="mst-fill" style={{ "--f": cur / last }} /></li>
        {steps.map((s, i) => {
          const state = i < cur ? "complete" : i === cur ? "current" : "upcoming";
          return (
            <li key={s} className="mst-step" data-state={state}>
              <button className="mst-stepbtn" type="button" disabled={state === "upcoming"} aria-current={state === "current" ? "step" : undefined} onClick={() => i < cur && go(i)}>
                <span className="mst-dot" aria-hidden="true">
                  <span className="mst-num">{i + 1}</span>
                  <svg className="mst-check" viewBox="0 0 20 20" width="14" height="14"><path d="M5 10.5l3.2 3.2L15 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" pathLength="1" /></svg>
                </span>
                <span className="mst-label">{s}</span>
                <span className="ma-sr-only">{state === "complete" ? ", completed" : state === "current" ? ", current step" : ""}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mst-viewport">
        <div key={cur} className="mst-pane is-in" style={{ "--dir": dir }}>{children(cur)}</div>
      </div>
      <div className="mst-actions">
        <button className="mst-btn mst-ghost" type="button" disabled={cur === 0} onClick={() => go(cur - 1)}>Back</button>
        <span className="mst-count" aria-hidden="true">{cur + 1} / {steps.length}</span>
        <button className="mst-btn mst-primary" type="button" onClick={() => (cur === last ? onFinish?.() : go(cur + 1))}>{cur === last ? "Finish" : "Continue"}</button>
      </div>
      <p className="ma-sr-only" aria-live="polite">{`Step ${cur + 1} of ${steps.length}: ${steps[cur]}`}</p>
    </section>
  );
}

export function Breadcrumbs({ items }) {
  return (
    <nav className="mst-crumbs" aria-label="Breadcrumb">
      <ol>{items.map((it, i) => (
        <li key={it.label}>{i === items.length - 1 ? <span className="mst-crumb-now" aria-current="page">{it.label}</span> : <a href={it.href}>{it.label}</a>}</li>
      ))}</ol>
    </nav>
  );
}

/** Scroll progress for any scroll container ref (or the window when ref is omitted). */
export function useScrollProgress(ref) {
  const [p, setP] = useState(0);
  useEffect(() => {
    const t = ref?.current || window;
    let raf = 0;
    const read = () => {
      raf = 0;
      const el = ref?.current || document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      setP(max > 0 ? Math.min(1, Math.max(0, (ref?.current ? el.scrollTop : window.scrollY) / max)) : 1);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(read); };
    t.addEventListener("scroll", on, { passive: true }); read();
    return () => { t.removeEventListener("scroll", on); cancelAnimationFrame(raf); };
  }, [ref]);
  return p;
}

export function ReadingCard({ title, children }) {
  const ref = useRef(null);
  const p = useScrollProgress(ref);
  return (
    <section className="mst-card mst-reader">
      <div className="mst-read-head">
        <div className="mst-read-meta"><h3 className="mst-title">{title}</h3><span className="mst-read-pct" aria-hidden="true">{Math.round(p * 100)}%</span></div>
        <div className="mst-progress" role="progressbar" aria-label="Reading progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)} style={{ "--sp": p }}><i /></div>
      </div>
      <div className="mst-scroller" ref={ref} tabIndex={0} role="region" aria-label={`${title}, scrollable`}>{children}</div>
    </section>
  );
}
