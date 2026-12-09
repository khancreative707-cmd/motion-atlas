// <DataTable rows={[{ name, status, region, requests, latency, cost }]} />
// Wrap in <div className="ma-data-table"> so style.css applies. Copy js/core.js as ./core.js
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { springToLinear, springs } from "./core";

const NUMERIC = new Set(["requests", "latency", "cost"]);
const SEVERITY = { healthy: 0, paused: 1, degraded: 2, down: 3 };
const COLS = [["name", "Service"], ["status", "Status"], ["region", "Region"], ["requests", "Requests"], ["latency", "p95"], ["cost", "Cost"]];
const { easing, duration } = springToLinear(springs.snappy, 48);

function useFlip(deps) {
  const refs = useRef(new Map());
  const prev = useRef(new Map());
  useLayoutEffect(() => {
    refs.current.forEach((el, id) => {
      if (!el) return;
      const b = el.getBoundingClientRect(), a = prev.current.get(id);
      if (a) {
        const dx = a.left - b.left, dy = a.top - b.top;
        if (Math.abs(dx) + Math.abs(dy) > 1) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration, easing });
      } else el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
    });
    const next = new Map();
    refs.current.forEach((el, id) => el && next.set(id, el.getBoundingClientRect()));
    prev.current = next;
  }, deps);
  return (id) => (el) => (el ? refs.current.set(id, el) : refs.current.delete(id));
}

export function DataTable({ rows }) {
  const [sort, setSort] = useState({ key: null, dir: "descending" });
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(() => new Set());
  const view = useMemo(() => {
    const t = q.trim().toLowerCase();
    const out = rows.filter((r) => !t || `${r.name} ${r.status} ${r.region}`.includes(t));
    if (sort.key) {
      const v = (r) => (sort.key === "status" ? SEVERITY[r.status] : r[sort.key]);
      out.sort((a, b) => ((typeof v(a) === "number" ? v(a) - v(b) : String(v(a)).localeCompare(v(b))) * (sort.dir === "ascending" ? 1 : -1)));
    }
    return out;
  }, [rows, q, sort]);
  const ref = useFlip([view]);
  const allSel = view.length > 0 && view.every((r) => sel.has(r.name));
  const someSel = view.some((r) => sel.has(r.name));
  const toggle = (name) => setSel((s) => { const n = new Set(s); n.has(name) ? n.delete(name) : n.add(name); return n; });

  return (
    <div className="dt-card">
      <div className="dt-toolbar">
        <div className="dt-search"><input type="search" className="dt-q" placeholder="Filter services…" aria-label="Filter services" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="dt-meta"><span className="dt-count" aria-live="polite">{view.length} services</span></div>
      </div>
      <div className="dt-scroll" role="region" aria-label="Services table" tabIndex={0}>
        <table className="dt-table">
          <thead><tr>
            <td className="dt-c-sel"><input type="checkbox" className="dt-all" aria-label="Select all visible services" checked={allSel}
              ref={(el) => el && (el.indeterminate = someSel && !allSel)}
              onChange={() => setSel(allSel ? new Set() : new Set(view.map((r) => r.name)))} /></td>
            {COLS.map(([key, label]) => (
              <th key={key} scope="col" className={NUMERIC.has(key) ? "dt-c-num" : ""} aria-sort={sort.key === key ? sort.dir : "none"}>
                <button className="dt-sort" onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === "ascending" ? "descending" : "ascending") : NUMERIC.has(key) ? "descending" : "ascending" }))}>
                  {label}<svg className="dt-arrow" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M6 2.5v7M3 6.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
                </button>
              </th>
            ))}
          </tr></thead>
          <tbody>
            {view.map((r) => (
              <tr key={r.name} ref={ref(r.name)} data-status={r.status} className={sel.has(r.name) ? "is-selected" : ""}>
                <td className="dt-c-sel"><input type="checkbox" className="dt-check" aria-label={`Select ${r.name}`} checked={sel.has(r.name)} onChange={() => toggle(r.name)} /></td>
                <th scope="row" className="dt-c-name"><span className="dt-av" aria-hidden="true">{String(rows.indexOf(r) + 1).padStart(3, "0")}</span><span className="dt-nm">{r.name}</span></th>
                <td className="dt-c-status" data-label="Status"><span className="dt-pill" data-s={r.status}>{r.status}</span></td>
                <td className="dt-c-region" data-label="Region"><span className="dt-mono">{r.region}</span></td>
                <td className="dt-c-num" data-label="Requests">{r.requests.toLocaleString()}</td>
                <td className="dt-c-num" data-label="p95">{r.latency} ms</td>
                <td className="dt-c-num" data-label="Cost">${r.cost.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
