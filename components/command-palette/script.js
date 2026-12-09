import { reduced } from "../../js/core.js";

const I = {
  search: '<circle cx="9" cy="9" r="5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M13 13l3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  plus: '<path d="M10 4.5v11M4.5 10h11" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  user: '<circle cx="10" cy="7" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4.5 16c.8-2.8 3-4 5.5-4s4.7 1.2 5.5 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  grid: '<rect x="4" y="4" width="5" height="5" rx="1.3" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="11" y="4" width="5" height="5" rx="1.3" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="4" y="11" width="5" height="5" rx="1.3" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="11" y="11" width="5" height="5" rx="1.3" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  gear: '<circle cx="10" cy="10" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 3.5v2M10 14.5v2M3.5 10h2M14.5 10h2M5.4 5.4l1.4 1.4M13.2 13.2l1.4 1.4M5.4 14.6l1.4-1.4M13.2 6.8l1.4-1.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  card: '<rect x="3.5" y="5.5" width="13" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 8.5h13" stroke="currentColor" stroke-width="1.6"/>',
  doc: '<path d="M6 3.5h5.5L15 7v9.5H6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8.5 10.5h4M8.5 13h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  moon: '<path d="M15.5 12A6 6 0 0 1 8 4.5a6 6 0 1 0 7.5 7.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  drop: '<path d="M10 3.5s5 5.2 5 8.5a5 5 0 0 1-10 0c0-3.3 5-8.5 5-8.5z" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  link: '<path d="M8.5 11.5l3-3M7.5 9l-1.8 1.8a2.5 2.5 0 0 0 3.5 3.5L11 12.5M12.5 11l1.8-1.8a2.5 2.5 0 0 0-3.5-3.5L9 7.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  rocket: '<path d="M10 3.5c2.5 1.5 3.5 4 3.5 6.5L12 13H8l-1.5-3c0-2.5 1-5 3.5-6.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="10" cy="8" r="1.2" fill="currentColor"/><path d="M8.5 15.5h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  out: '<path d="M11 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h5M9 10h7M13.5 7.5L16 10l-2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
};
const GROUPS = [
  ["Suggestions", [["Search documentation", "search", [], "docs help"], ["Create new project", "plus", ["mod", "N"], "add new"], ["Invite teammates", "user", [], "people share"]]],
  ["Navigation", [["Go to Dashboard", "grid", ["G", "D"], "home overview"], ["Go to Settings", "gear", ["G", "S"], "preferences"], ["Go to Billing", "card", ["G", "B"], "invoice plan payment"], ["Open Changelog", "doc", [], "release notes"]]],
  ["Appearance", [["Toggle dark mode", "moon", ["mod", "⇧", "L"], "theme light"], ["Change accent colour", "drop", [], "theme hue color"]]],
  ["Actions", [["Copy current URL", "link", ["mod", "⇧", "C"], "share clipboard"], ["Deploy to production", "rocket", [], "ship release"], ["Log out", "out", [], "sign out exit"]]],
];
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** fuzzy subsequence match: returns { score, idx } or null. Rewards word starts and consecutive runs. */
function fuzzy(q, text) {
  if (!q) return { score: 0, idx: [] };
  const t = text.toLowerCase();
  let ti = 0, score = 0, run = 0;
  const idx = [];
  for (const ch of q) {
    if (ch === " ") { run = 0; continue; }
    const j = t.indexOf(ch, ti);
    if (j < 0) return null;
    const wordStart = j === 0 || /[\s\-_/]/.test(t[j - 1]);
    run = j === ti && idx.length ? run + 1 : 0;
    score += 1 + (wordStart ? 6 : 0) + run * 4 - Math.min(3, (j - ti) * 0.15);
    idx.push(j);
    ti = j + 1;
  }
  return { score: score - t.length * 0.02, idx };
}

export default function mount(root) {
  const el = root.querySelector(".ma-command-palette");
  if (!el) return () => {};
  const layer = el.querySelector("[data-mcp-layer]");
  const dialog = el.querySelector("[data-mcp-dialog]");
  const input = el.querySelector("[data-mcp-input]");
  const list = el.querySelector("[data-mcp-list]");
  const toast = el.querySelector("[data-mcp-toast]");
  const closeBtn = el.querySelector("[data-mcp-close]");
  const app = el.querySelector("[data-mcp-app]");
  const offs = [], timers = new Set();
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const MOD = isMac ? "⌘" : "Ctrl";
  el.querySelectorAll("[data-mcp-mod]").forEach((n) => (n.textContent = MOD));

  let opts = [], active = 0, opener = null, pointerInside = false;
  const hl = document.createElement("div");
  hl.className = "mcp-hl"; hl.setAttribute("aria-hidden", "true");

  const render = () => {
    const q = input.value.trim().toLowerCase();
    opts = [];
    let html = "", n = 0;
    const ranked = GROUPS.map(([g, items], gi) => {
      const hits = items
        .map(([name, icon, keys, kw]) => {
          const m = fuzzy(q, name) || (q && fuzzy(q, kw) ? { score: fuzzy(q, kw).score - 8, idx: [] } : null);
          return m && { name, icon, keys, m };
        })
        .filter(Boolean)
        .sort((a, b) => (q ? b.m.score - a.m.score : 0));
      return { g, gi, hits, best: hits.length ? hits[0].m.score : -Infinity };
    }).filter((x) => x.hits.length);
    // with a query, the group holding the best match comes first
    if (q) ranked.sort((a, b) => b.best - a.best);
    ranked.forEach(({ g, gi, hits }) => {
      html += `<div class="mcp-group" role="group" aria-labelledby="mcp-g${gi}"><div class="mcp-glabel" id="mcp-g${gi}" role="presentation">${g}</div>`;
      hits.forEach((h) => {
        const set = new Set(h.m.idx);
        const label = [...h.name].map((c, i) => (set.has(i) ? `<mark>${esc(c)}</mark>` : esc(c))).join("").replace(/<\/mark><mark>/g, "");
        const kbd = h.keys.map((k) => `<kbd>${k === "mod" ? MOD : k}</kbd>`).join("");
        html += `<div class="mcp-opt${reduced() ? "" : " is-in"}" role="option" id="mcp-o${n}" data-i="${n}" aria-selected="false" style="--i:${n}"><span class="mcp-ico" aria-hidden="true"><svg viewBox="0 0 20 20" width="15" height="15">${I[h.icon]}</svg></span><span class="mcp-name">${label}</span>${kbd ? `<span class="mcp-kbds" aria-hidden="true">${kbd}</span>` : ""}</div>`;
        opts.push(h.name);
        n++;
      });
      html += "</div>";
    });
    list.innerHTML = html || `<div class="mcp-empty" role="presentation">No results for “${esc(input.value.trim())}”</div>`;
    list.prepend(hl);
    setActive(0, true);
  };

  const setActive = (i, instant) => {
    const nodes = list.querySelectorAll(".mcp-opt");
    if (!nodes.length) { hl.classList.remove("is-on"); input.removeAttribute("aria-activedescendant"); return; }
    active = (i + nodes.length) % nodes.length;
    nodes.forEach((n, k) => n.setAttribute("aria-selected", String(k === active)));
    const node = nodes[active];
    if (instant) hl.style.transition = "none";
    hl.style.setProperty("--y", `${node.offsetTop}px`);
    hl.classList.add("is-on");
    if (instant) { void hl.offsetHeight; hl.style.transition = ""; }
    input.setAttribute("aria-activedescendant", node.id);
    // keep in view (group label above first item counts)
    const top = node.offsetTop - (active === 0 ? 40 : 6), bottom = node.offsetTop + node.offsetHeight + 6;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  };

  const isOpen = () => layer.classList.contains("is-open");
  const open = (from) => {
    if (isOpen()) { input.focus(); input.select(); return; }
    opener = from || (root.contains(document.activeElement) ? document.activeElement : null);
    input.value = "";
    layer.classList.add("is-open");
    app.setAttribute("inert", "");
    app.setAttribute("aria-hidden", "true");
    render();
    requestAnimationFrame(() => input.focus({ preventScroll: true }));
  };
  const close = (restore = true) => {
    if (!isOpen()) return;
    layer.classList.remove("is-open");
    app.removeAttribute("inert");
    app.removeAttribute("aria-hidden");
    if (restore && opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  };
  let toastT = 0;
  const run = (i) => {
    const name = opts[i];
    if (!name) return;
    close();
    toast.innerHTML = `<b>✓</b> ${esc(name)}`;
    toast.classList.add("is-on");
    clearTimeout(toastT); timers.delete(toastT);
    toastT = later(() => toast.classList.remove("is-on"), 1800);
  };

  // openers
  el.querySelectorAll("[data-mcp-open]").forEach((b) => on(b, "click", () => open(b)));
  on(closeBtn, "click", () => close());
  on(el.querySelector("[data-mcp-backdrop]"), "click", () => close());

  // input
  on(input, "input", render);
  on(input, "keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active - 1); }
    else if (e.key === "Home" && e.ctrlKey) { e.preventDefault(); setActive(0); }
    else if (e.key === "End" && e.ctrlKey) { e.preventDefault(); setActive(-1); }
    else if (e.key === "Enter") { e.preventDefault(); run(active); }
  });
  on(list, "pointermove", (e) => {
    const o = e.target.closest(".mcp-opt");
    if (o && +o.dataset.i !== active) setActive(+o.dataset.i);
  });
  on(list, "pointerdown", (e) => e.preventDefault());
  on(list, "click", (e) => { const o = e.target.closest(".mcp-opt"); if (o) run(+o.dataset.i); });

  // ESC + focus trap inside the dialog
  on(dialog, "keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== "Tab") return;
    const f = [...dialog.querySelectorAll("input, button")].filter((n) => !n.disabled);
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  on(layer, "focusout", (e) => { if (isOpen() && e.relatedTarget && !layer.contains(e.relatedTarget)) input.focus(); });

  // Cmd/Ctrl+K — only while the pointer or focus is inside this demo
  on(el, "pointerenter", () => (pointerInside = true));
  on(el, "pointerleave", () => (pointerInside = false));
  on(document, "keydown", (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "k" || e.altKey) return;
    if (!pointerInside && !root.contains(document.activeElement)) return;
    e.preventDefault();
    if (!reduced()) el.querySelectorAll(".mcp-bigkey").forEach((k) => { k.classList.remove("is-hit"); void k.offsetWidth; k.classList.add("is-hit"); });
    isOpen() ? close() : open();
  });

  return () => {
    offs.forEach((f) => f());
    timers.forEach(clearTimeout);
    app.removeAttribute("inert");
    app.removeAttribute("aria-hidden");
    layer.classList.remove("is-open");
  };
}
