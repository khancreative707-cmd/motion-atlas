// React command palette. Same class names as style.css (wrap in <div className="ma-command-palette">).
// <CommandPalette groups={[["Navigation", [{ label: "Go to Settings", keys: ["G","S"], run: () => nav("/settings") }]]]} />
import { useEffect, useMemo, useRef, useState } from "react";

export function fuzzy(q, text) {
  if (!q) return { score: 0, idx: [] };
  const t = text.toLowerCase(); let ti = 0, score = 0, run = 0; const idx = [];
  for (const ch of q) {
    if (ch === " ") continue;
    const j = t.indexOf(ch, ti); if (j < 0) return null;
    const start = j === 0 || /[\s\-_/]/.test(t[j - 1]);
    run = j === ti && idx.length ? run + 1 : 0;
    score += 1 + (start ? 6 : 0) + run * 4; idx.push(j); ti = j + 1;
  }
  return { score: score - t.length * 0.02, idx };
}

export function CommandPalette({ groups }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef(null), inputRef = useRef(null), dialogRef = useRef(null), opener = useRef(null), inside = useRef(false);

  const results = useMemo(() => groups.map(([g, items]) => [g, items
    .map((it) => ({ ...it, m: fuzzy(q.trim().toLowerCase(), it.label) })).filter((it) => it.m)
    .sort((a, b) => b.m.score - a.m.score)]).filter(([, items]) => items.length), [q, groups]);
  const flat = results.flatMap(([, items]) => items);

  const show = () => { opener.current = document.activeElement; setQ(""); setActive(0); setOpen(true); };
  const hide = () => { setOpen(false); opener.current?.focus?.(); };
  useEffect(() => { if (open) requestAnimationFrame(() => inputRef.current?.focus()); }, [open]);
  useEffect(() => {
    const k = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && (inside.current || rootRef.current?.contains(document.activeElement))) {
        e.preventDefault(); open ? hide() : show();
      }
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open]);

  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % flat.length); }
    if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + flat.length) % flat.length); }
    if (e.key === "Enter" && flat[active]) { e.preventDefault(); hide(); flat[active].run?.(); }
    if (e.key === "Escape") { e.preventDefault(); hide(); }
    if (e.key === "Tab") { // trap
      const f = [...dialogRef.current.querySelectorAll("input,button")];
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i === 0) { e.preventDefault(); f[f.length - 1].focus(); }
      if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  };
  let n = -1;
  return (
    <div ref={rootRef} onPointerEnter={() => (inside.current = true)} onPointerLeave={() => (inside.current = false)}>
      <button type="button" className="mcp-open" aria-haspopup="dialog" onClick={show}>Open command palette</button>
      <div className={`mcp-layer${open ? " is-open" : ""}`}>
        <div className="mcp-backdrop" onClick={hide} />
        <div ref={dialogRef} className="mcp-dialog" role="dialog" aria-modal="true" aria-label="Command palette" onKeyDown={onKey}>
          <div className="mcp-search">
            <input ref={inputRef} className="mcp-input" role="combobox" aria-expanded="true" aria-controls="mcp-list" aria-autocomplete="list"
              aria-activedescendant={flat[active] ? `mcp-o${active}` : undefined} aria-label="Search commands"
              value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} placeholder="Type a command or search…" />
            <button type="button" className="mcp-esc" aria-label="Close command palette" onClick={hide}>esc</button>
          </div>
          <div className="mcp-list" id="mcp-list" role="listbox" aria-label="Commands">
            {results.map(([g, items]) => (
              <div className="mcp-group" role="group" aria-label={g} key={g}>
                <div className="mcp-glabel" role="presentation">{g}</div>
                {items.map((it) => { n++; const i = n; const set = new Set(it.m.idx); return (
                  <div key={it.label} id={`mcp-o${i}`} role="option" aria-selected={i === active} className="mcp-opt"
                    style={i === active ? { background: "color-mix(in oklch, var(--ma-fg) 8%, transparent)" } : undefined}
                    onPointerMove={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => { hide(); it.run?.(); }}>
                    <span className="mcp-name">{[...it.label].map((c, k) => (set.has(k) ? <mark key={k}>{c}</mark> : c))}</span>
                    {it.keys && <span className="mcp-kbds" aria-hidden="true">{it.keys.map((k) => <kbd key={k}>{k}</kbd>)}</span>}
                  </div>
                ); })}
              </div>
            ))}
            {!flat.length && <div className="mcp-empty">No results for “{q}”</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
