// React sliding tabs (pill / underline) with a stretchy two-spring indicator. Same class names as style.css.
import { useLayoutEffect, useRef, useState } from "react";
import { spring } from "./core"; // copy js/core.js into your project

function useEdgeIndicator(ref) {
  const st = useRef(null);
  if (!st.current) st.current = { l: 0, r: 0, sl: null, sr: null, first: true };
  return (left, width) => {
    const s = st.current, ind = ref.current; if (!ind) return;
    const paint = () => { ind.style.transform = `translateX(${s.l}px)`; ind.style.width = `${s.r - s.l}px`; };
    const right = left + width, goingRight = left > s.l;
    const lead = { stiffness: 520, damping: 38 }, trail = { stiffness: 230, damping: 26 };
    s.sl?.stop(); s.sr?.stop();
    s.sl = spring(s.l, { ...(goingRight ? trail : lead), onUpdate: (v) => { s.l = v; paint(); } });
    s.sr = spring(s.r, { ...(goingRight ? lead : trail), onUpdate: (v) => { s.r = v; paint(); } });
    if (s.first) { s.first = false; s.sl.jump(left); s.sr.jump(right); } else { s.sl.set(left); s.sr.set(right); }
  };
}

export function Tabs({ tabs, variant = "pill", label }) {
  const [cur, setCur] = useState(0);
  const [dir, setDir] = useState(1);
  const ind = useRef(null), btns = useRef([]);
  const move = useEdgeIndicator(ind);
  useLayoutEffect(() => { const b = btns.current[cur]; b && move(b.offsetLeft, b.offsetWidth); }, [cur]);
  const select = (i, focus) => {
    i = (i + tabs.length) % tabs.length;
    setDir(i >= cur ? 1 : -1); setCur(i);
    if (focus) btns.current[i]?.focus();
  };
  const onKey = (e) => {
    const m = { ArrowRight: cur + 1, ArrowLeft: cur - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (m !== undefined) { e.preventDefault(); select(m, true); }
  };
  return (
    <div className="mpt-block">
      <div className={variant === "pill" ? "mpt-pills" : "mpt-under"} role="tablist" aria-label={label} onKeyDown={onKey}>
        <span className="mpt-ind" ref={ind} aria-hidden="true" />
        {tabs.map((t, i) => (
          <button key={t.id} ref={(n) => (btns.current[i] = n)} className="mpt-tab" role="tab" id={`tab-${t.id}`} aria-controls={`panel-${t.id}`}
            aria-selected={i === cur} tabIndex={i === cur ? 0 : -1} onClick={() => select(i)}>{t.label}</button>
        ))}
      </div>
      <div className="mpt-panels">
        <div key={cur} className="mpt-panel is-in" style={{ "--dir": dir }} role="tabpanel" id={`panel-${tabs[cur].id}`} aria-labelledby={`tab-${tabs[cur].id}`} tabIndex={0}>
          {tabs[cur].content}
        </div>
      </div>
    </div>
  );
}
// <Tabs label="Project views" tabs={[{id:"o",label:"Overview",content:<p>…</p>}, {id:"u",label:"Usage",content:<p>…</p>}]} />
