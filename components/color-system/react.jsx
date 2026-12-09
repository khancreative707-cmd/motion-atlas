// React: <ColorSystem /> — scoped theme + hue playground. Uses the same class names as style.css.
import { useEffect, useRef, useState } from "react";

const GROUPS = [
  ["Surfaces", "surface", ["canvas", "surface", "elevated", "overlay"]],
  ["Foreground", "fg", ["fg", "fg-muted", "fg-subtle", "fg-on-brand"]],
  ["Borders", "border", ["border", "border-strong", "border-focus", "border-active"]],
  ["Brand & accent", "brand", ["brand", "brand-hover", "brand-soft", "accent", "accent-soft"]],
  ["Status", "status", ["success", "warning", "danger", "info"]],
];
const THEMES = ["dark", "light", "dim", "contrast"];

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

export function ColorSystem() {
  const ref = useRef(null);
  const [theme, setTheme] = useState("dark");
  const [hue, setHue] = useState(268);
  const [values, setValues] = useState({});
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const cs = getComputedStyle(ref.current);
    const next = {};
    GROUPS.forEach(([, , toks]) => toks.forEach((t) => (next[t] = cs.getPropertyValue(`--ma-${t}`).trim().replace(/(\d*\.\d{3})\d+/g, "$1"))));
    setValues(next);
  }, [theme, hue]);

  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(null), 1600); return () => clearTimeout(id); }, [toast]);

  return (
    <div ref={ref} className="ma-color-system" data-theme={theme} style={{ "--ma-hue": hue }}>
      <div className="mcs-bar">
        <div className="mcs-themes" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={theme === t} className="mcs-theme" onClick={() => setTheme(t)}>
              <span className={`mcs-dot mcs-dot-${t}`} aria-hidden="true" />{t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
        <label className="mcs-hue"><span className="mcs-hue-label">Brand hue</span>
          <input type="range" min="0" max="360" value={hue} onChange={(e) => setHue(+e.target.value)} />
          <output className="mcs-hue-out">{hue}°</output>
        </label>
      </div>
      <div className="mcs-groups">
        {GROUPS.map(([name, kind, toks]) => (
          <section key={kind} className="mcs-group" data-kind={kind}>
            <h4 className="mcs-gtitle">{name}</h4>
            <div className="mcs-grid">
              {toks.map((t) => (
                <button key={t} type="button" className="mcs-sw" data-var={`--ma-${t}`} style={{ "--c": `var(--ma-${t})` }}
                  onClick={async () => setToast({ name: `--ma-${t}`, ok: await copy(`var(--ma-${t})`) })}>
                  <span className="mcs-chip" aria-hidden="true"><span className="mcs-aa">Aa</span></span>
                  <span className="mcs-meta"><span className="mcs-name"><span className="mcs-pre">--ma-</span>{t}</span><span className="mcs-val">{values[t]}</span></span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      <div className={`mcs-toast${toast ? " is-on" : ""}`} role="status" aria-live="polite">
        {toast && <>{toast.ok ? "Copied" : "Copy"} <code>var({toast.name})</code></>}
      </div>
    </div>
  );
}
