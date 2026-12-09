// React: <ColorSystem /> — scoped theme + hue playground printed as a swatch book. Same class names as style.css.
import { useEffect, useRef, useState } from "react";

const GROUPS = [
  ["Surfaces", "surface", "where things sit", ["canvas", "surface", "elevated", "overlay"]],
  ["Foreground", "fg", "what you read", ["fg", "fg-muted", "fg-subtle", "fg-on-brand"]],
  ["Borders", "border", "hairlines, mostly", ["border", "border-strong", "border-focus", "border-active"]],
  ["Brand & accent", "brand", "use sparingly", ["brand", "brand-hover", "brand-soft", "accent", "accent-soft"]],
  ["Status", "status", "only when it's true", ["success", "warning", "danger", "info"]],
];
const THEMES = ["dark", "light", "dim", "contrast"];
const NAMES = [[0, "Rose"], [25, "Vermilion"], [50, "Clay"], [75, "Amber"], [100, "Citron"], [125, "Lime"], [148, "Moss"], [165, "Jade"], [195, "Lagoon"], [215, "Ice"], [245, "Cobalt"], [285, "Iris"], [320, "Orchid"], [345, "Rose"], [360, "Rose"]];
const nameFor = (h) => NAMES.reduce((a, b) => (Math.abs(b[0] - h) < Math.abs(a[0] - h) ? b : a))[1];

async function copy(text) { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }

export function ColorSystem() {
  const ref = useRef(null);
  const [theme, setTheme] = useState("dark");
  const [hue, setHue] = useState(125);
  const [values, setValues] = useState({});
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const cs = getComputedStyle(ref.current);
    const next = {};
    GROUPS.forEach(([, , , toks]) => toks.forEach((t) => (next[t] = cs.getPropertyValue(`--ma-${t}`).trim().replace(/(\d*\.\d{3})\d+/g, "$1"))));
    setValues(next);
  }, [theme, hue]);

  const onKey = (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const i = THEMES.indexOf(theme);
    setTheme(THEMES[(i + (e.key === "ArrowRight" ? 1 : THEMES.length - 1)) % THEMES.length]);
    e.preventDefault();
  };

  return (
    <div ref={ref} className="ma-color-system ma-scene" data-theme={theme} style={{ "--ma-hue": hue }}>
      <div className="mcs-hero">
        <p className="ma-label mcs-kicker">Index · 21 tokens · 1 opinion</p>
        <h3 className="mcs-title">Tinted by <em>exactly</em> <span className="ma-hl">one</span> number.</h3>
        <div className="mcs-plate" aria-hidden="true">
          <div className="mcs-plate-top"><span className="mcs-plate-k">Brand</span><span className="mcs-plate-num">{hue}°</span></div>
          <div className="mcs-plate-foot"><span className="mcs-plate-name">{nameFor(hue)}</span><span className="ma-index">L 0.94 · C 0.20</span></div>
        </div>
        <label className="mcs-hue"><span className="ma-label">Brand hue</span>
          <input type="range" min="0" max="360" value={hue} onChange={(e) => setHue(+e.target.value)} aria-label="Brand hue (--ma-hue)" />
          <output className="mcs-hue-out ma-index">{hue}°</output>
        </label>
        <div className="mcs-themes" role="radiogroup" aria-label="Theme" onKeyDown={onKey}>
          <span className="mcs-themes-thumb" aria-hidden="true" />
          {THEMES.map((t) => (
            <button key={t} type="button" role="radio" className="mcs-theme" data-theme-pick={t} aria-checked={theme === t} tabIndex={theme === t ? 0 : -1} onClick={() => setTheme(t)}>{t[0].toUpperCase() + t.slice(1)}</button>
          ))}
        </div>
      </div>
      <div className="mcs-groups">
        {GROUPS.map(([title, kind, aside, toks], gi) => (
          <section key={kind} className="mcs-group" data-kind={kind}>
            <h4 className="mcs-gtitle"><span className="ma-index">{["i", "ii", "iii", "iv", "v"][gi]}.</span><span className="mcs-gname">{title}</span><span className="mcs-aside">{aside}</span></h4>
            <div className="mcs-grid">
              {toks.map((t) => (
                <button key={t} type="button" className="mcs-sw" style={{ "--c": `var(--ma-${t})` }} title={`Copy var(--ma-${t})`}
                  onClick={async () => { const ok = await copy(`var(--ma-${t})`); setToast({ t, ok }); setTimeout(() => setToast(null), 1600); }}>
                  <span className="mcs-chip" aria-hidden="true"><span className="mcs-aa">Aa</span></span>
                  <span className="mcs-meta"><span className="mcs-name"><span className="mcs-pre">--ma-</span>{t}</span><span className="mcs-val">{values[t] || "—"}</span></span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      <div className={`mcs-toast${toast ? " is-on" : ""}`} role="status" aria-live="polite">{toast && <>{toast.ok ? "Copied" : "Select & copy"} <code>var(--ma-{toast.t})</code></>}</div>
    </div>
  );
}
