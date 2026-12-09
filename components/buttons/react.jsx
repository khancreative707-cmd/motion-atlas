// React versions of the buttons. Same class names, so style.css applies (wrap in <div className="ma-buttons">). variant: primary | secondary | outline | ghost | glass
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export function Button({ variant = "primary", size, square, className = "", ...props }) {
  const cls = ["mbt-btn", `mbt-${variant}`, size && `mbt-${size}`, square && "mbt-square", className].filter(Boolean).join(" ");
  return <button type="button" className={cls} {...props} />;
}

export function LiquidButton({ children, ...props }) {
  const set = (e) => {
    const b = e.currentTarget, r = b.getBoundingClientRect();
    b.style.setProperty("--x", `${e.clientX - r.left}px`);
    b.style.setProperty("--y", `${e.clientY - r.top}px`);
  };
  return (
    <button type="button" className="mbt-btn mbt-liquid" onPointerEnter={set} onPointerLeave={set} {...props}>
      <span className="mbt-fill" aria-hidden="true" />
      <span className="mbt-label">{children}</span>
    </button>
  );
}

export function SplitButton({ options, onAction }) {
  const [value, setValue] = useState(options[0]);
  const [open, setOpen] = useState(false);
  const wrap = useRef(null), toggle = useRef(null), items = useRef([]);
  const focusAt = (i) => items.current[(i + options.length) % options.length]?.focus();
  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => focusAt(Math.max(0, options.indexOf(value))));
    const out = (e) => !wrap.current.contains(e.target) && setOpen(false);
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, [open]);
  const onKey = (e) => {
    const i = items.current.indexOf(document.activeElement);
    const map = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: options.length - 1 };
    if (e.key in map) { e.preventDefault(); focusAt(map[e.key]); }
    if (e.key === "Escape") { setOpen(false); toggle.current.focus(); }
    if (e.key === "Tab") setOpen(false);
  };
  return (
    <div className="mbt-split" ref={wrap}>
      <button type="button" className="mbt-btn mbt-primary mbt-split-main" onClick={() => onAction?.(value)}>{value.label}</button>
      <button ref={toggle} type="button" className="mbt-btn mbt-primary mbt-split-toggle" aria-haspopup="menu" aria-expanded={open} aria-label="More options"
        onClick={() => setOpen((o) => !o)} onKeyDown={(e) => e.key === "ArrowDown" && (e.preventDefault(), setOpen(true))}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
      </button>
      <div className={`mbt-menu${open ? " is-open" : ""}`} role="menu" onKeyDown={onKey}>
        {options.map((o, i) => (
          <button key={o.label} ref={(n) => (items.current[i] = n)} className="mbt-item" role="menuitemradio" tabIndex={-1} aria-checked={o === value}
            onClick={() => { setValue(o); setOpen(false); toggle.current.focus(); }}>
            <span className="mbt-tick" aria-hidden="true" /><span><b>{o.title}</b><small>{o.hint}</small></span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** <MorphButton action={() => fetch(...)}>Deploy</MorphButton> */
export function MorphButton({ children, action, brand }) {
  const [state, setState] = useState("idle");
  const btn = useRef(null), label = useRef(null);
  useLayoutEffect(() => { if (state === "idle") btn.current.style.width = `${label.current.offsetWidth}px`; }, [state, children]);
  const run = async () => {
    if (state !== "idle") return;
    setState("loading");
    requestAnimationFrame(() => (btn.current.style.width = `${btn.current.offsetHeight}px`));
    try { await (action ? action() : new Promise((r) => setTimeout(r, 1600))); setState("success"); }
    finally { setTimeout(() => setState("idle"), 1700); }
  };
  return (
    <button ref={btn} type="button" className={`mbt-morph${brand ? " mbt-morph-brand" : ""}`} data-state={state} aria-busy={state === "loading"} onClick={run}>
      <span ref={label} className="mbt-morph-label">{children}</span>
      <svg className="mbt-spinner" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="40 100" /></svg>
      <svg className="mbt-check" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" pathLength="1" /></svg>
      <span className="ma-sr-only" aria-live="polite">{state === "success" ? "Success" : state === "loading" ? "Working" : ""}</span>
    </button>
  );
}
