// React tag input with suggestions. Same class names as style.css (wrap in <div className="ma-tag-input">).
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";

export function TagInput({ value, onChange, suggestions = [], max = 8, label = "Tags" }) {
  const id = useId();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [armed, setArmed] = useState(false);
  const listRef = useRef(null);
  const rects = useRef(new Map());
  const chipRefs = useRef(new Map());

  const options = useMemo(() => {
    const lower = q.trim().toLowerCase();
    const pool = suggestions.filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()));
    const out = (lower ? pool.filter((s) => s.toLowerCase().includes(lower)) : pool).slice(0, 6);
    if (lower && !suggestions.some((s) => s.toLowerCase() === lower)) out.push(q.trim());
    return out;
  }, [q, value, suggestions]);

  // FLIP: remember positions before each change, animate from them after
  const snapshot = () => chipRefs.current.forEach((n, k) => n && rects.current.set(k, n.getBoundingClientRect()));
  useLayoutEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    chipRefs.current.forEach((n, k) => {
      const r = rects.current.get(k); if (!n || !r) return;
      const r2 = n.getBoundingClientRect(), dx = r.left - r2.left, dy = r.top - r2.top;
      if (dx || dy) n.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.16,1,.3,1)" });
    });
    rects.current.clear();
  }, [value]);

  const add = (t) => {
    t = t.trim().replace(/,+$/, "");
    if (!t || value.length >= max || value.some((v) => v.toLowerCase() === t.toLowerCase())) return;
    snapshot(); onChange([...value, t]); setQ(""); setActive(0);
  };
  const remove = (t) => { snapshot(); onChange(value.filter((v) => v !== t)); setArmed(false); };

  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => (a + 1) % Math.max(1, options.length)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + options.length) % Math.max(1, options.length)); }
    else if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(open && options[active] ? options[active] : q); }
    else if (e.key === "Escape") setOpen(false);
    else if (e.key === "Backspace" && !q && value.length) { if (armed) remove(value[value.length - 1]); else setArmed(true); }
    else setArmed(false);
  };

  return (
    <div className="mti-card">
      <div className="mti-top"><label className="mti-label" htmlFor={id}>{label}</label><span className="mti-count">{value.length} / {max}</span></div>
      <div className="mti-field">
        <ul className="mti-chips" aria-label={`Selected ${label}`}>
          {value.map((t, i) => (
            <li key={t} ref={(n) => chipRefs.current.set(t, n)} className={`mti-chip is-new${armed && i === value.length - 1 ? " is-armed" : ""}`}>
              <span>{t}</span>
              <button className="mti-x" type="button" aria-label={`Remove ${t}`} onClick={() => remove(t)}>×</button>
            </li>
          ))}
        </ul>
        <input id={id} className="mti-input" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={open && options[active] ? `${id}-o${active}` : undefined}
          value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }} onKeyDown={onKey}
          onFocus={() => setOpen(true)} onBlur={() => { setOpen(false); setArmed(false); }} placeholder="Add…" autoComplete="off" />
        <ul ref={listRef} id={`${id}-list`} role="listbox" className={`mti-list${open && options.length ? " is-open" : ""}`} onPointerDown={(e) => e.preventDefault()}>
          {options.map((o, i) => (
            <li key={o} id={`${id}-o${i}`} role="option" aria-selected={i === active} className="mti-opt" onClick={() => add(o)}>{o}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
