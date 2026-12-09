import { reduced, springToLinear, springs } from "../../js/core.js";

const NUMERIC = new Set(["requests", "latency", "cost"]);
const SEVERITY = { healthy: 0, paused: 1, degraded: 2, down: 3 };
const LABEL = { name: "Service", status: "Status", region: "Region", requests: "Requests", latency: "p95 latency", cost: "Cost" };

export default function mount(root) {
  const tbody = root.querySelector("tbody");
  const rows = [...tbody.querySelectorAll("tr[data-name]")];
  const empty = tbody.querySelector(".dt-empty");
  const q = root.querySelector(".dt-q");
  const chips = [...root.querySelectorAll(".dt-chip")];
  const ths = [...root.querySelectorAll("thead th[data-key]")];
  const all = root.querySelector(".dt-all");
  const live = root.querySelector(".dt-live");
  const meta = root.querySelector(".dt-meta");
  const bulk = root.querySelector(".dt-bulk");
  const bulkN = root.querySelector(".dt-bulk-n");
  const countN = root.querySelector(".dt-n");
  const { easing, duration } = springToLinear(springs.snappy, 48);
  const offs = [];
  const on = (el, ev, fn) => { el.addEventListener(ev, fn); offs.push(() => el.removeEventListener(ev, fn)); };

  let sort = { key: null, dir: "descending" };
  let filter = "all";
  let liveTimer = 0;
  const say = (msg) => { clearTimeout(liveTimer); live.textContent = ""; liveTimer = setTimeout(() => (live.textContent = msg), 60); };

  /* FLIP: measure, mutate, then play every row from where it was */
  const flip = (mutate) => {
    const first = new Map(rows.map((r) => [r, r.hidden ? null : r.getBoundingClientRect()]));
    mutate();
    if (reduced()) return;
    rows.forEach((r) => {
      if (r.hidden) return;
      const a = first.get(r), b = r.getBoundingClientRect();
      r.getAnimations().forEach((an) => an.cancel());
      if (!a) {
        r.animate([{ opacity: 0, transform: "translateY(6px) scale(0.985)" }, { opacity: 1, transform: "none" }], { duration: 360, easing: "cubic-bezier(0.16,1,0.3,1)" });
        return;
      }
      const dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      r.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration, easing });
    });
  };

  const value = (r, key) => (NUMERIC.has(key) ? parseFloat(r.dataset[key]) : key === "status" ? SEVERITY[r.dataset.status] : r.dataset[key]);
  const applySort = () => {
    if (!sort.key) return;
    const k = sort.key, m = sort.dir === "ascending" ? 1 : -1;
    const sorted = [...rows].sort((a, b) => {
      const va = value(a, k), vb = value(b, k);
      const c = typeof va === "number" ? va - vb : String(va).localeCompare(String(vb));
      return c * m || a.dataset.name.localeCompare(b.dataset.name);
    });
    sorted.forEach((r) => tbody.insertBefore(r, empty));
  };

  const matches = (r) => {
    const s = r.dataset.status;
    if (filter === "healthy" && s !== "healthy") return false;
    if (filter === "issues" && !(s === "degraded" || s === "down")) return false;
    const term = q.value.trim().toLowerCase();
    return !term || `${r.dataset.name} ${s} ${r.dataset.region}`.includes(term);
  };
  const applyFilter = () => {
    let n = 0;
    rows.forEach((r) => { const v = matches(r); r.hidden = !v; if (v) n++; });
    empty.hidden = n > 0;
    countN.textContent = n;
    return n;
  };

  const syncSelection = () => {
    const visible = rows.filter((r) => !r.hidden);
    const sel = rows.filter((r) => r.querySelector(".dt-check").checked);
    rows.forEach((r) => r.classList.toggle("is-selected", r.querySelector(".dt-check").checked));
    const vSel = visible.filter((r) => r.querySelector(".dt-check").checked).length;
    all.checked = visible.length > 0 && vSel === visible.length;
    all.indeterminate = vSel > 0 && vSel < visible.length;
    bulk.hidden = sel.length === 0;
    meta.classList.toggle("has-sel", sel.length > 0);
    bulkN.textContent = `${sel.length} selected`;
    return sel;
  };

  /* sorting */
  ths.forEach((th) => {
    on(th.querySelector(".dt-sort"), "click", () => {
      const key = th.dataset.key;
      const def = NUMERIC.has(key) || key === "status" ? "descending" : "ascending";
      sort = { key, dir: sort.key === key ? (sort.dir === "ascending" ? "descending" : "ascending") : def };
      ths.forEach((t) => t.setAttribute("aria-sort", t === th ? sort.dir : "none"));
      flip(applySort);
      say(`Sorted by ${LABEL[key]}, ${sort.dir}`);
    });
  });

  /* filtering */
  let qTimer = 0;
  on(q, "input", () => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { let n; flip(() => { n = applyFilter(); }); syncSelection(); say(`${n} service${n === 1 ? "" : "s"} shown`); }, 90);
  });
  on(q, "keydown", (e) => { if (e.key === "Escape" && q.value) { q.value = ""; q.dispatchEvent(new Event("input")); } });
  chips.forEach((c) => on(c, "click", () => {
    filter = c.dataset.f;
    chips.forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
    let n; flip(() => { n = applyFilter(); }); syncSelection();
    say(`${c.textContent} filter, ${n} shown`);
  }));

  /* selection */
  rows.forEach((r) => on(r.querySelector(".dt-check"), "change", syncSelection));
  on(all, "change", () => {
    rows.filter((r) => !r.hidden).forEach((r) => (r.querySelector(".dt-check").checked = all.checked));
    const n = syncSelection().length;
    say(all.checked ? `${n} selected` : "Selection cleared");
  });
  on(root.querySelector(".dt-clear"), "click", () => {
    rows.forEach((r) => (r.querySelector(".dt-check").checked = false));
    syncSelection(); say("Selection cleared"); all.focus();
  });
  on(root.querySelector(".dt-pause"), "click", () => {
    const sel = rows.filter((r) => r.querySelector(".dt-check").checked);
    sel.forEach((r) => {
      r.dataset.status = "paused";
      const p = r.querySelector(".dt-pill");
      p.dataset.s = "paused"; p.textContent = "Paused";
      r.querySelector(".dt-check").checked = false;
    });
    let n; flip(() => { n = applyFilter(); applySort(); }); syncSelection();
    say(`${sel.length} service${sel.length === 1 ? "" : "s"} paused`);
    all.focus();
  });

  applyFilter();
  syncSelection();

  return () => {
    clearTimeout(liveTimer); clearTimeout(qTimer);
    offs.forEach((f) => f());
    rows.forEach((r) => r.getAnimations().forEach((a) => a.cancel()));
  };
}
