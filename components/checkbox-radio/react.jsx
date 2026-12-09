// React checkbox (with tri-state) and sliding radio cards. Same class names as style.css (wrap in <div className="ma-checkbox-radio">).
import { useEffect, useLayoutEffect, useRef } from "react";

export function Checkbox({ label, hint, checked, indeterminate = false, onChange, ...props }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = indeterminate; }, [indeterminate]);
  return (
    <label className="mcr-check">
      <input ref={ref} className="mcr-input" type="checkbox" checked={checked} onChange={(e) => onChange?.(e.target.checked)} {...props} />
      <span className="mcr-box" aria-hidden="true">
        <svg viewBox="0 0 20 20" width="20" height="20"><path className="mcr-tick" d="M5.2 10.4l3.1 3.1 6.5-6.8" pathLength="1" /><path className="mcr-dash" d="M6 10h8" pathLength="1" /></svg>
      </span>
      <span className="mcr-text"><b>{label}</b>{hint && <small>{hint}</small>}</span>
    </label>
  );
}

export function CheckboxGroup({ items, value, onChange }) {
  const n = items.filter((i) => value[i.id]).length;
  const setAll = (on) => onChange(Object.fromEntries(items.map((i) => [i.id, on])));
  return (
    <>
      <Checkbox label="All" checked={n === items.length} indeterminate={n > 0 && n < items.length} onChange={setAll} />
      <ul className="mcr-list">
        {items.map((i) => <li key={i.id}><Checkbox label={i.label} hint={i.hint} checked={!!value[i.id]} onChange={(c) => onChange({ ...value, [i.id]: c })} /></li>)}
      </ul>
    </>
  );
}

export function RadioCards({ name, options, value, onChange }) {
  const wrap = useRef(null), slider = useRef(null);
  useLayoutEffect(() => {
    const place = () => {
      const card = wrap.current?.querySelector(`[data-v="${value}"]`);
      if (!card) return;
      slider.current.style.setProperty("--y", `${card.offsetTop}px`);
      slider.current.style.setProperty("--h", `${card.offsetHeight}px`);
      slider.current.classList.add("is-ready");
    };
    place();
    const ro = new ResizeObserver(place); ro.observe(wrap.current);
    return () => ro.disconnect();
  }, [value]);
  return (
    <div className="mcr-cards" ref={wrap}>
      <span className="mcr-slider" ref={slider} aria-hidden="true" />
      {options.map((o) => (
        <label key={o.value} className="mcr-card" data-v={o.value}>
          <input className="mcr-input" type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span className="mcr-dot" aria-hidden="true" />
          <span className="mcr-text"><b>{o.label}</b><small>{o.hint}</small></span>
          {o.price && <span className="mcr-price">{o.price}<small>/mo</small></span>}
        </label>
      ))}
    </div>
  );
}
