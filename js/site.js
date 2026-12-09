// Motion Atlas docs site — hash router, lazy demos, code viewer, search, theming.
import { reduced } from "./core.js";

const SECTIONS = [
  { id: "originals", title: "Atlas Originals", d: "Interactions invented here. You won't find these in other libraries.", h: 125 },
  { id: "foundations", title: "Foundations", d: "OKLCH colour, fluid type, spacing, radii, elevation, grids.", h: 270 },
  { id: "physics", title: "Physics & Easing", d: "Springs, cubic-béziers, choreography, reduced motion.", h: 300 },
  { id: "gestures", title: "Gestures", d: "Magnetic, tilt, press, drag-and-throw, swipe, pull.", h: 200 },
  { id: "scroll", title: "Scroll-Driven", d: "Scrubbing, parallax, sticky stories, velocity.", h: 160 },
  { id: "text", title: "Kinetic Type", d: "Split reveals, scramble, gooey morphs, waves, marquees.", h: 30 },
  { id: "transitions", title: "Layout & Page", d: "FLIP, View Transitions, curtains and wipes.", h: 240 },
  { id: "effects", title: "Shaders & Generative", d: "WebGL fluid, aurora, holographic foil, grain.", h: 330 },
  { id: "lighting", title: "Light & Glass", d: "Spatial glass, spotlight borders, meteors, glow.", h: 210 },
  { id: "styles", title: "Design Languages", d: "Gooey, neo-brutalism, hardware skeuo, CRT.", h: 60 },
  { id: "svg", title: "SVG & Icons", d: "Micro-animated icons, line drawing, path morphs.", h: 180 },
  { id: "backgrounds", title: "Backgrounds", d: "Interactive dot grids, waves, circuit beams.", h: 140 },
  { id: "cursors", title: "Cursors", d: "Contextual, blend-mode and elastic cursors.", h: 350 },
  { id: "inputs", title: "Inputs & Actions", d: "Buttons, fields, OTP, toggles, sliders, uploads.", h: 260 },
  { id: "navigation", title: "Navigation", d: "Dock, ⌘K palette, pill tabs, morphing navbars.", h: 220 },
  { id: "data", title: "Data & Surfaces", d: "Tables, counters, carousels, lightboxes, code.", h: 120 },
  { id: "overlays", title: "Overlays", d: "Modals, sheets, drawers, tooltips, popovers.", h: 280 },
  { id: "feedback", title: "Feedback", d: "Toasts, skeletons, spinners, progress.", h: 90 },
  { id: "spatial", title: "3D & Spatial", d: "CSS 3D, dot globes, particle fields.", h: 190 },
  { id: "sound", title: "UI Sound", d: "Synthesised Web Audio micro-sounds.", h: 20 },
];
const SEC = Object.fromEntries(SECTIONS.map((s) => [s.id, s]));
function vt(fn) {
  if (!document.startViewTransition || reduced()) return fn();
  try { const t = document.startViewTransition(fn); [t.ready, t.finished, t.updateCallbackDone].forEach((p) => p?.catch?.(() => {})); }
  catch (e) { fn(); }
}
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const main = $("#main");
const isMobile = () => matchMedia("(max-width: 760px)").matches || matchMedia("(pointer: coarse)").matches;
let REG = [];
let teardown = [];

/* ---------------- prefs ---------------- */
function store(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
function setTheme(t) {
  document.documentElement.dataset.theme = t; store("ma-theme", t);
  $$("[data-theme-set]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.themeSet === t)));
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = t === "light" ? "#f7f7fb" : "#0b0b12";
}
$$("[data-theme-set]").forEach((b) => b.addEventListener("click", () => {
  const go = () => setTheme(b.dataset.themeSet);
  vt(go);
}));
setTheme(document.documentElement.dataset.theme || "dark");
const mt = $("#motion-toggle");
const syncMotion = () => mt.setAttribute("aria-pressed", String(document.documentElement.dataset.motion === "reduced"));
mt.addEventListener("click", () => {
  const on = document.documentElement.dataset.motion !== "reduced";
  if (on) document.documentElement.dataset.motion = "reduced"; else delete document.documentElement.dataset.motion;
  store("ma-motion", on ? "reduced" : null); syncMotion(); toast(on ? "Reduced motion on" : "Full motion on");
  route(true);
});
syncMotion();

/* ---------------- toast + clipboard ---------------- */
let toastT;
function toast(msg) { const t = $("#site-toast"); t.textContent = msg; t.setAttribute("data-show", ""); clearTimeout(toastT); toastT = setTimeout(() => t.removeAttribute("data-show"), 1800); }
async function copy(text, label = "Copied to clipboard") {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
    const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0;top:0";
    document.body.append(ta); ta.select(); try { ok = document.execCommand("copy"); } catch (e2) {} ta.remove();
  }
  toast(ok ? label : "Press Ctrl+C to copy"); return ok;
}
const ICON_COPY = `<svg class="cp" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg><svg class="ok" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m5 12 5 5 9-10"/></svg>`;

/* ---------------- nav ---------------- */
const sidebar = $("#sidebar"), scrim = $("[data-close-nav]"), navBtn = $(".nav-toggle");
function openNav(o) { sidebar.toggleAttribute("data-open", o); scrim.hidden = !o; navBtn.setAttribute("aria-expanded", String(o)); if (o) sidebar.querySelector("a")?.focus({ preventScroll: true }); }
navBtn.addEventListener("click", () => openNav(!sidebar.hasAttribute("data-open")));
scrim.addEventListener("click", () => openNav(false));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sidebar.hasAttribute("data-open")) openNav(false); });

function buildSidebar() {
  $("[data-count-all]").textContent = REG.length;
  $("#side-sections").innerHTML = `<p class="side-label">Library</p>` + SECTIONS.filter((s) => count(s.id)).map((s) => `
    <div class="side-sec" data-sec="${s.id}">
      <a href="#/s/${s.id}" data-nav="s/${s.id}">${s.title} <span class="count">${count(s.id)}</span></a>
      <div class="side-sub">${REG.filter((c) => c.section === s.id).map((c) => `<a href="#/c/${c.id}" data-nav="c/${c.id}">${esc(c.title)}</a>`).join("")}</div>
    </div>`).join("");
}
const count = (sec) => REG.filter((c) => c.section === sec).length;
function markNav(key, sec) {
  $$(".sidebar a").forEach((a) => a.toggleAttribute("aria-current", false));
  $$(".sidebar a").forEach((a) => { if (a.dataset.nav === key) a.setAttribute("aria-current", "page"); });
  $$(".side-sec").forEach((d) => d.toggleAttribute("data-open", d.dataset.sec === sec));
}

/* ---------------- router ---------------- */
function parse() { const h = location.hash.replace(/^#\/?/, ""); const [a, b] = h.split("/"); return { a: a || "", b: b ? decodeURIComponent(b) : "" }; }
let lastKey = null;
function route(force) {
  const { a, b } = parse();
  const key = a + "/" + b;
  if (key === lastKey && !force) return;
  const first = lastKey === null; lastKey = key;
  const render = () => {
    teardown.forEach((f) => { try { f(); } catch (e) {} }); teardown = [];
    openNav(false);
    if (a === "c" && b) pageComponent(b);
    else if (a === "s" && b) pageSection(b);
    else if (a === "all") pageAll();
    else if (a === "tokens") pageTokens();
    else if (a === "docs") pageDocs();
    else pageHome();
    if (!first) { window.scrollTo({ top: 0, behavior: "instant" }); main.focus({ preventScroll: true }); }
  };
  if (!first) vt(render); else render();
}
window.addEventListener("hashchange", () => route());

/* ---------------- cards ---------------- */
function card(c) {
  const badge = c.heavy ? `<span class="badge gl">GL</span>` : "";
  const n = String(REG.indexOf(c) + 1).padStart(3, "0");
  return `<a class="c-card" href="#/c/${c.id}" data-id="${c.id}">
    <div class="c-thumb">${c.thumb ? `<img src="${c.thumb}" alt="" loading="lazy" decoding="async" width="640" height="400" onload="this.classList.add('loaded')">` : ""}</div>
    <div class="c-body"><div class="c-sec"><span>${n}</span>${esc((SEC[c.section] || {}).title || c.section)}</div><div class="c-title">${esc(c.title)} ${badge}</div><div class="c-desc">${esc(c.description)}</div></div></a>`;
}
function spotlight(root) {
  if (!matchMedia("(pointer: fine)").matches) return;
  const f = (e) => { const el = e.target.closest(".c-card"); if (!el) return; const r = el.getBoundingClientRect(); el.style.setProperty("--mx", e.clientX - r.left + "px"); el.style.setProperty("--my", e.clientY - r.top + "px"); };
  root.addEventListener("pointermove", f, { passive: true });
}

/* ---------------- pages ---------------- */
function footer() { return `<footer class="footer"><span>© 2026 Khan · built with AI agents and stubbornness.</span><span>${REG.length} components · zero dependencies</span></footer>`; }

function pageHome() {
  markNav("home", null);
  document.title = "Motion Atlas — a design & motion library";
  const words = ["motion,", "engineered", "for", "<em>feeling.</em>"];
  const stats = [[REG.length, "components & effects"], [SECTIONS.filter((s) => count(s.id)).length, "categories"], [REG.filter((c) => c.react).length, "React snippets"], [0, "dependencies"]];
  const origs = REG.filter((c) => c.section === "originals");
  const featured = ["fluid-cursor", "holo-card", "image-distortion", "spring-lab", "glass-panel", "split-text", "dot-globe", "floating-dock"].map((id) => REG.find((c) => c.id === id)).filter(Boolean);
  main.innerHTML = `
  <section class="hero">
    <figure class="hero-fig" aria-hidden="true"><div class="hf-img"><img src="assets/img/sculpture-sm.webp" alt="" fetchpriority="high" width="268" height="480"></div><figcaption><span><b>Fig. 01</b> · <em>it does nothing, beautifully</em></span><span class="m">${REG.length} / ${REG.length}</span></figcaption></figure><div class="hero-grid"></div>
    <div class="hero-meta tl"><span>Motion Atlas</span><span>Vol. 02</span></div><div class="hero-meta tr"><span>${REG.length} pieces</span><span>MMXXVI</span></div>
    <div class="hero-inner">
      <span class="eyebrow fade-up"><i></i> Index · ${REG.length} live demos · updated 10.12.26</span>
      <h1 aria-label="Motion, engineered for feeling.">${words.map((w, i) => `<span class="reveal-word" aria-hidden="true"><span style="--i:${i}">${w}</span></span>`).join(" ")}</h1>
      <p class="lede fade-up" style="--d:420ms">Motion Atlas is a code-first design and motion system: OKLCH tokens, real spring physics, scroll-driven choreography, kinetic type, shaders and accessible components. Every piece is a live demo you can copy straight into your project.</p>
      <div class="hero-cta fade-up" style="--d:540ms">
        <a class="btn btn-primary" href="#/all">Browse the library <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
        <a class="btn btn-ghost" href="#/docs">Get started</a>
        <button class="btn btn-ghost" data-open-palette><kbd>⌘K</kbd> Search</button>
      </div>
      <div class="hero-stats fade-up" style="--d:680ms">${stats.map(([n, l]) => `<div><strong data-count="${n}">${n}</strong><span>${l}</span></div>`).join("")}</div>
    </div>
  </section>
  <div class="page">
    <div class="feature-row">
      ${[["Physics, not keyframes", "A 3kb spring solver drives every gesture, with CSS linear() spring curves for when you don’t want JS.", "M3 12c3-6 6-6 9 0s6 6 9 0"],
         ["Own the code", "No package to fight. Each component is four small files: markup, scoped CSS, an optional ES module, and a React port.", "M8 6 2 12l6 6M16 6l6 6-6 6"],
         ["Fast on a budget phone", "Demos mount only when visible, loops pause offscreen, WebGL is capped and opt-in on mobile, and reduced motion is honoured everywhere.", "M13 2 3 14h9l-1 8 10-12h-9z"]]
        .map(([t, d, p]) => `<div class="feature"><div class="ic"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${p}"/></svg></div><h3>${t}</h3><p>${d}</p></div>`).join("")}
    </div>
    ${origs.length ? `<div class="sec-head"><div><span class="kicker">Fig. 00 — Invented here</span><h2>Atlas <em>Originals</em></h2><p>${origs.length} interactions you won’t find in any other library. Real physics, real materials, a reason to exist.</p></div><a class="btn btn-ghost btn-sm" href="#/s/originals">All ${origs.length} originals</a></div>
    <div class="grid" id="orig">${origs.slice(0, 6).map(card).join("")}</div>` : ""}
    <div class="sec-head"><div><span class="kicker">Fig. 01 — Selected</span><h2>Featured <em>work</em></h2><p>A few pieces that show what the system can do.</p></div><a class="btn btn-ghost btn-sm" href="#/all">See all ${REG.length}</a></div>
    <div class="grid" id="feat">${featured.map(card).join("")}</div>
    <div class="sec-head"><div><span class="kicker">Fig. 02 — Index</span><h2>Explore by <em>category</em></h2><p>From the token layer up to shaders and sound.</p></div></div>
    <div class="sec-tiles">${SECTIONS.filter((s) => count(s.id)).map((s, i) => { const t = REG.find((c) => c.section === s.id && c.thumb); return `<a class="sec-tile" href="#/s/${s.id}">${t ? `<img class="st-img" src="${t.thumb}" alt="" loading="lazy" decoding="async">` : ""}<span class="n">${String(i + 1).padStart(2, "0")} — ${count(s.id)} pieces</span><strong>${s.title}</strong><span class="d">${s.d}</span></a>`; }).join("")}</div>
    ${footer()}
  </div>`;
  spotlight(main);
  // count-up stats
  if (!reduced()) $$("[data-count]").forEach((el) => {
    const n = +el.dataset.count; if (!n) return; const t0 = performance.now();
    const tick = (t) => { const p = Math.min(1, (t - t0) / 1400); const e = 1 - Math.pow(1 - p, 4); el.textContent = Math.round(n * e); if (p < 1) requestAnimationFrame(tick); };
    el.textContent = "0"; setTimeout(() => requestAnimationFrame(tick), 700);
  });
}

function listPage({ title, lede, items, crumbs, key, sec }) {
  markNav(key, sec);
  const tags = [...new Set(items.flatMap((c) => c.tags || []))].sort((x, y) => items.filter((c) => c.tags?.includes(y)).length - items.filter((c) => c.tags?.includes(x)).length).slice(0, 14);
  main.innerHTML = `<div class="page page-wide">
    <div class="crumbs">${crumbs}</div>
    <h1 class="page-title">${title}</h1><p class="page-lede">${lede}</p>
    <div class="toolbar">
      <label class="filter-input"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="flt" type="search" placeholder="Filter ${items.length} items…" aria-label="Filter components"></label>
      <div class="chips" role="group" aria-label="Filter by tag">${tags.map((t) => `<button class="chip" aria-pressed="false" data-tag="${esc(t)}">${esc(t)}</button>`).join("")}</div>
    </div>
    <div class="grid" id="cards">${items.map(card).join("")}</div>
    <div class="empty" id="empty" hidden>Nothing matches. Try another word.</div>
    ${footer()}</div>`;
  spotlight(main);
  const q = $("#flt"), chips = $$(".chip"); let active = new Set();
  const apply = () => {
    const term = q.value.trim().toLowerCase(); let shown = 0;
    $$("#cards .c-card").forEach((el) => {
      const c = REG.find((x) => x.id === el.dataset.id);
      const hay = (c.title + " " + c.description + " " + (c.tags || []).join(" ") + " " + c.section).toLowerCase();
      const ok = (!term || term.split(/\s+/).every((w) => hay.includes(w))) && [...active].every((t) => c.tags?.includes(t));
      el.hidden = !ok; if (ok) shown++;
    });
    $("#empty").hidden = shown > 0;
  };
  q.addEventListener("input", apply);
  chips.forEach((b) => b.addEventListener("click", () => { const t = b.dataset.tag; active.has(t) ? active.delete(t) : active.add(t); b.setAttribute("aria-pressed", String(active.has(t))); apply(); }));
}
function pageAll() {
  document.title = "All components — Motion Atlas";
  listPage({ title: "All components", lede: `${REG.length} live, copy-paste components and effects across ${SECTIONS.filter((s) => count(s.id)).length} categories.`, items: REG, crumbs: `<a href="#/">Overview</a><span>/</span><span>All</span>`, key: "all" });
}
function pageSection(id) {
  const s = SEC[id]; if (!s) return pageAll();
  document.title = `${s.title} — Motion Atlas`;
  listPage({ title: s.title, lede: s.d, items: REG.filter((c) => c.section === id), crumbs: `<a href="#/">Overview</a><span>/</span><a href="#/all">Library</a><span>/</span><span>${s.title}</span>`, key: "s/" + id, sec: id });
}

/* ---------------- component page ---------------- */
async function fetchText(u) { try { const r = await fetch(u); return r.ok ? await r.text() : null; } catch (e) { return null; } }

async function pageComponent(id) {
  const c = REG.find((x) => x.id === id);
  if (!c) { main.innerHTML = `<div class="page"><h1 class="page-title">Not found</h1><p class="page-lede">No component called “${esc(id)}”. <a href="#/all">Browse all</a>.</p></div>`; return; }
  const s = SEC[c.section] || { title: c.section };
  markNav("c/" + id, c.section);
  document.title = `${c.title} — Motion Atlas`;
  const sib = REG.filter((x) => x.section === c.section); const i = sib.indexOf(c);
  const all = REG.indexOf(c); const prev = REG[all - 1], next = REG[all + 1];
  main.innerHTML = `<div class="page page-wide">
    <div class="crumbs"><a href="#/">Overview</a><span>/</span><a href="#/s/${c.section}">${s.title}</a><span>/</span><span>${i + 1} of ${sib.length}</span></div>
    <div class="comp-head"><div><h1 class="page-title">${esc(c.title)}</h1><p class="page-lede">${esc(c.description)}</p>
      <div class="tags">${(c.tags || []).map((t) => `<span class="tag">#${esc(t)}</span>`).join("")}${c.heavy ? `<span class="tag">WebGL / canvas</span>` : ""}</div></div></div>
    <div class="demo-wrap">
      <div class="demo-bar"><div class="dots"><i></i><i></i><i></i></div><span class="label">${c.id}</span>
        <div class="demo-actions">
          <button class="icon-btn" data-act="theme" title="Flip demo theme" aria-label="Flip demo theme"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg></button>
          <button class="icon-btn" data-act="replay" title="Replay demo" aria-label="Replay demo"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>
          <button class="icon-btn" data-act="full" title="Fullscreen" aria-label="Fullscreen"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
        </div></div>
      <div class="stage ma-root" id="stage" style="min-height:${c.stageHeight || 420}px"><div class="stage-loading">Loading demo…</div></div>
    </div>
    <div class="code-wrap" id="code"><div class="tabs" role="tablist" aria-label="Source files"><span class="tab-ind" aria-hidden="true"></span></div><div class="code-pane" id="code-pane"></div></div>
    <div class="doc-grid">
      <div class="panel"><h3>Usage</h3><p>${md(c.usage || "")}</p>
        <div class="cli"><span>npx motion-atlas add ${c.id}</span><button data-copy-cli>Copy</button></div>
        ${c.props?.length ? `<h3 style="margin-top:22px">Options</h3><table class="props"><thead><tr><th>Option</th><th>Default</th><th>Description</th></tr></thead><tbody>${c.props.map((p) => `<tr><td><code>${esc(p.name)}</code></td><td><code>${esc(p.default ?? "")}</code></td><td>${esc(p.desc || "")}</td></tr>`).join("")}</tbody></table>` : ""}
      </div>
      <div class="panel"><h3>Accessibility</h3><p>${md(c.a11y || "Respects prefers-reduced-motion.")}</p>
        <h3 style="margin-top:22px">Files</h3><p>${["demo.html", "style.css", c.script && "script.js", c.react && "react.jsx"].filter(Boolean).map((f) => `<code>${f}</code>`).join(" ")}</p>
        <p>Needs <code>css/atlas.css</code>${c.usesCore ? ` and <code>js/core.js</code>` : ""}.</p></div>
    </div>
    <nav class="pager" aria-label="More components">${prev ? `<a href="#/c/${prev.id}"><small>← Previous</small>${esc(prev.title)}</a>` : "<span></span>"}${next ? `<a class="next" href="#/c/${next.id}"><small>Next →</small>${esc(next.title)}</a>` : ""}</nav>
    ${footer()}</div>`;

  const stage = $("#stage");
  $("[data-copy-cli]").addEventListener("click", () => copy(`npx motion-atlas add ${c.id}`, "Command copied"));
  $('[data-act="replay"]').addEventListener("click", () => mountDemo(c, stage, true));
  $('[data-act="theme"]').addEventListener("click", () => {
    const cur = stage.dataset.theme || document.documentElement.dataset.theme || "dark";
    stage.dataset.theme = cur === "light" ? "dark" : "light"; toast(`Demo in ${stage.dataset.theme} theme`);
  });
  $('[data-act="full"]').addEventListener("click", () => { const w = stage.closest(".demo-wrap"); (w.requestFullscreen ? w.requestFullscreen() : Promise.reject()).catch(() => toast("Fullscreen not available")); });

  // lazy mount when the stage is visible
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); c.heavy && isMobile() ? poster(c, stage) : mountDemo(c, stage); } }, { rootMargin: "120px" });
  io.observe(stage); teardown.push(() => io.disconnect());
  loadCode(c);
}

let demoCleanup = null;
function poster(c, stage) {
  stage.innerHTML = `<div class="stage-poster" style="${c.thumb ? `background-image:url('${c.thumb}')` : ""}"><button class="btn btn-primary">▶ Run live demo</button></div>`;
  stage.querySelector("button").addEventListener("click", () => mountDemo(c, stage));
}
async function mountDemo(c, stage, replay) {
  if (demoCleanup) { try { demoCleanup(); } catch (e) {} demoCleanup = null; }
  const base = `components/${c.id}/`;
  if (!c._css) {
    const css = await fetchText(base + "style.css");
    if (css != null) { c._css = true; const st = document.createElement("style"); st.dataset.comp = c.id; st.textContent = css; document.head.append(st); }
  }
  const html = await fetchText(base + "demo.html");
  stage.innerHTML = html || `<div class="stage-error">Demo markup missing.</div>`;
  if (c.script) {
    try {
      const mod = await import(`../${base}script.js`);
      const r = await mod.default?.(stage, { reduced: reduced() });
      demoCleanup = typeof r === "function" ? r : null;
    } catch (e) { console.warn("[motion-atlas] demo failed:", c.id, e); stage.insertAdjacentHTML("beforeend", `<div class="stage-error">This demo hit an error in your browser: ${esc(e.message)}</div>`); }
  }
  if (replay) toast("Demo restarted");
}
// always unmount demo on route change
window.addEventListener("hashchange", () => { if (demoCleanup) { try { demoCleanup(); } catch (e) {} demoCleanup = null; } }, true);

async function loadCode(c) {
  const base = `components/${c.id}/`;
  const files = [["HTML", "demo.html", "html"], ["CSS", "style.css", "css"], c.script && ["JavaScript", "script.js", "js"], c.react && ["React", "react.jsx", "js"]].filter(Boolean);
  const texts = await Promise.all(files.map((f) => fetchText(base + f[1])));
  const tabs = $("#code .tabs"), pane = $("#code-pane"), ind = $(".tab-ind");
  if (!tabs) return;
  files.forEach((f, i) => { const b = document.createElement("button"); b.setAttribute("role", "tab"); b.id = "tab-" + i; b.setAttribute("aria-controls", "code-pane"); b.textContent = f[0]; b.tabIndex = i ? -1 : 0; tabs.append(b); });
  const btns = $$('[role="tab"]', tabs);
  const show = (i) => {
    btns.forEach((b, j) => { b.setAttribute("aria-selected", String(i === j)); b.tabIndex = i === j ? 0 : -1; });
    const b = btns[i]; ind.style.width = b.offsetWidth + "px"; ind.style.transform = `translateX(${b.offsetLeft - 6}px)`;
    const src = (texts[i] || "").replace(/\s+$/, "");
    pane.setAttribute("role", "tabpanel"); pane.setAttribute("aria-labelledby", b.id);
    pane.innerHTML = `<button class="copy-btn" aria-label="Copy ${files[i][1]}">${ICON_COPY}<span>Copy</span></button><pre tabindex="0"><code>${highlight(src, files[i][2])}</code></pre>`;
    const cb = pane.querySelector(".copy-btn");
    cb.addEventListener("click", async () => { await copy(src, `${files[i][1]} copied`); cb.setAttribute("data-copied", ""); cb.querySelector("span").textContent = "Copied"; setTimeout(() => { cb.removeAttribute("data-copied"); cb.querySelector("span").textContent = "Copy"; }, 1600); });
  };
  btns.forEach((b, i) => {
    b.addEventListener("click", () => show(i));
    b.addEventListener("keydown", (e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { const n = (i + d + btns.length) % btns.length; btns[n].focus(); show(n); } });
  });
  requestAnimationFrame(() => show(0));
}

/* ---------------- tiny highlighter ---------------- */
function highlight(src, lang) {
  const rules = lang === "html"
    ? [[/<!--[\s\S]*?-->/y, "c"], [/<\/?[a-zA-Z][\w-]*/y, "t"], [/\s[\w:-]+(?==)/y, "a"], [/"[^"]*"|'[^']*'/y, "s"], [/\/?>/y, "t"]]
    : lang === "css"
    ? [[/\/\*[\s\S]*?\*\//y, "c"], [/"[^"]*"|'[^']*'/y, "s"], [/@[\w-]+/y, "k"], [/--[\w-]+/y, "a"], [/#[0-9a-fA-F]{3,8}\b/y, "n"], [/-?\d*\.?\d+(px|rem|em|%|ms|s|deg|vw|vh|fr|cqi)?\b/y, "n"], [/[\w-]+(?=\s*:[^;{]*[;}])/y, "t"], [/[.#][\w-]+/y, "k"]]
    : [[/\/\/[^\n]*|\/\*[\s\S]*?\*\//y, "c"], [/`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/y, "s"], [/\b(import|export|default|from|const|let|var|function|return|if|else|for|while|of|in|new|class|extends|async|await|try|catch|finally|throw|typeof|null|undefined|true|false|this|switch|case|break|continue)\b/y, "k"], [/\b\d*\.?\d+\b/y, "n"], [/<\/?[A-Za-z][\w.]*/y, "t"], [/\b[A-Za-z_$][\w$]*(?=\s*\()/y, "a"]];
  let out = "", i = 0, plain = "";
  const flush = () => { if (plain) { out += esc(plain); plain = ""; } };
  outer: while (i < src.length) {
    for (const [re, cls] of rules) { re.lastIndex = i; const m = re.exec(src); if (m && m[0].length) { flush(); out += `<span class="tk-${cls}">${esc(m[0])}</span>`; i += m[0].length; continue outer; } }
    const ch = src[i]; if (/[A-Za-z_$0-9]/.test(ch)) { const m = /[\w$-]+/y; m.lastIndex = i; const w = m.exec(src)[0]; plain += w; i += w.length; } else { plain += ch; i++; }
  }
  flush(); return out;
}
function md(s) { return esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>"); }

/* ---------------- tokens page ---------------- */
async function pageTokens() {
  markNav("tokens", null);
  document.title = "Design tokens — Motion Atlas";
  const T = await (await fetch("tokens/tokens.json")).json();
  const colorGroups = T.color.groups;
  main.innerHTML = `<div class="page page-wide">
    <div class="crumbs"><a href="#/">Overview</a><span>/</span><span>Tokens</span></div>
    <h1 class="page-title">Design tokens</h1>
    <p class="page-lede">One stylesheet, every decision as a <code>--ma-*</code> custom property. Colour is OKLCH so contrast stays even across themes; change <code>--ma-hue</code> and the whole system re-tints. Click any token to copy it. Also available as <a href="tokens/tokens.json">tokens.json</a>.</p>
    <section class="tok-section"><h2>Colour</h2><p>Semantic roles, live from the current theme.</p>
      <div class="hue-ctl"><label for="hue">Brand hue</label><input id="hue" type="range" min="0" max="360" value="${getComputedStyle(document.documentElement).getPropertyValue("--ma-hue").trim() || 285}"><output id="hue-o"></output><button class="btn btn-ghost btn-sm" id="hue-reset">Reset</button></div>
      ${colorGroups.map((g) => `<h3 style="font-size:13px;color:var(--ma-fg-subtle);margin:18px 0 8px;font-weight:550">${g.name}</h3><div class="swatches">${g.tokens.map((t) => `<button class="swatch" data-copy="var(${t})"><i style="background:var(${t})"></i><span>${t.replace("--ma-", "")}</span><small data-val="${t}"></small></button>`).join("")}</div>`).join("")}
    </section>
    ${rowsSection("Typography", "Fluid sizes with clamp(): no breakpoints, smooth from phone to ultrawide.", T.type, (t) => `<span style="font-size:var(${t.name});font-weight:600;letter-spacing:-0.02em;white-space:nowrap;line-height:1.1">Aa Motion</span>`)}
    ${rowsSection("Spacing", "A strict 4px scale.", T.space, (t) => `<i style="display:block;height:10px;border-radius:3px;width:var(${t.name});max-width:100%;background:var(--ma-brand)"></i>`)}
    ${rowsSection("Radius", "From sharp to pill.", T.radius, (t) => `<i style="display:block;width:56px;height:36px;border:1.5px solid var(--ma-brand);background:var(--ma-brand-soft);border-radius:var(${t.name})"></i>`)}
    ${rowsSection("Elevation", "Layered, ambient shadows, tinted by the theme.", T.shadow, (t) => `<i style="display:block;width:72px;height:36px;border-radius:10px;background:var(--ma-elevated);box-shadow:var(${t.name})"></i>`)}
    ${rowsSection("Easing & springs", "Tap a row to race the curve. Springs are CSS linear() approximations of real spring physics.", T.easing, (t) => `<div class="ease-track"><span class="ease-dot" style="transition:left 1.1s var(${t.name})"></span></div>`, true)}
    ${rowsSection("Durations", "Motion timing scale. Collapses under reduced motion.", T.duration, (t) => `<div class="ease-track"><span class="ease-dot" style="transition:left var(${t.name}) var(--ma-ease-out)"></span></div>`, true)}
    ${footer()}</div>`;
  const fill = () => $$("[data-val]").forEach((el) => { el.textContent = getComputedStyle(el.closest(".swatch")).getPropertyValue(el.dataset.val).trim(); });
  fill();
  const hue = $("#hue"), ho = $("#hue-o"); ho.textContent = hue.value;
  hue.addEventListener("input", () => { document.documentElement.style.setProperty("--ma-hue", hue.value); ho.textContent = hue.value; store("ma-hue", hue.value); fill(); });
  $("#hue-reset").addEventListener("click", () => { document.documentElement.style.removeProperty("--ma-hue"); store("ma-hue", null); hue.value = 285; ho.textContent = 285; fill(); });
  $$("[data-copy]").forEach((b) => b.addEventListener("click", () => copy(b.dataset.copy, `${b.dataset.copy} copied`)));
  $$(".tok-row").forEach((r) => r.addEventListener("click", () => {
    copy(`var(${r.dataset.name})`, `var(${r.dataset.name}) copied`);
    if (r.dataset.play !== undefined) { r.classList.remove("play"); void r.offsetWidth; requestAnimationFrame(() => r.classList.add("play")); setTimeout(() => r.classList.remove("play"), 2200); }
  }));
}
function rowsSection(title, lede, list, viz, play) {
  return `<section class="tok-section"><h2>${title}</h2><p>${lede}</p><div class="tok-rows">${list.map((t) => `<div class="tok-row" role="button" tabindex="0" data-name="${t.name}" ${play ? "data-play" : ""}><code>${t.name}</code><div class="viz">${viz(t)}</div><span class="v">${esc(t.value)}</span></div>`).join("")}</div></section>`;
}

/* ---------------- docs page ---------------- */
function pageDocs() {
  markNav("docs", null);
  document.title = "Getting started — Motion Atlas";
  const pre = (code) => `<pre><button class="copy-btn" data-copy-pre>${ICON_COPY}<span>Copy</span></button><code>${esc(code)}</code></pre>`;
  main.innerHTML = `<div class="page"><div class="prose">
    <div class="crumbs"><a href="#/">Overview</a><span>/</span><span>Getting started</span></div>
    <h1 class="page-title">Getting started</h1>
    <p class="page-lede">Motion Atlas is copy-paste first. There is no package to install and nothing to configure: take the core stylesheet, then pull in the components you want. You own every line.</p>
    <h2>1. Add the core</h2>
    <p><code>atlas.css</code> holds every token, theme, utility class and pure-CSS animation. <code>core.js</code> is the 3kb motion engine (springs, loops, pointer helpers) that interactive components import.</p>
    ${pre(`<link rel="stylesheet" href="/css/atlas.css">\n<body class="ma-root" data-theme="dark">  <!-- dark | light | dim | contrast -->`)}
    <h2>2. Add a component</h2>
    <p>With the CLI (copies files into <code>./motion-atlas/&lt;id&gt;/</code> and fetches <code>core.js</code> + <code>atlas.css</code> once):</p>
    ${pre(`npx github:khancreative707-cmd/motion-atlas add magnetic-button spotlight-border\nnpx github:khancreative707-cmd/motion-atlas list`)}
    <p>Or by hand: open any component, copy the HTML, CSS and JS tabs. Every component is a folder of four files:</p>
    ${pre(`components/spotlight-border/\n  demo.html    markup, one root: <div class="ma-spotlight-border">\n  style.css    every selector scoped under .ma-spotlight-border\n  script.js    export default function mount(root) { …; return cleanup }\n  react.jsx    the same component as a React function`)}
    <h2>3. Mount it</h2>
    ${pre(`import mount from "./motion-atlas/spotlight-border/script.js";\nconst stop = mount(document.querySelector(".ma-spotlight-border"));\n// later, e.g. on route change:\nstop();`)}
    <h2>Motion principles</h2>
    <ul>
      <li><strong>Springs for anything the hand touches.</strong> Gestures hand their release velocity to a spring, so motion continues the user’s intent instead of restarting it.</li>
      <li><strong>Ease-out for things entering, ease-in for things leaving.</strong> Entrances use <code>--ma-ease-out</code> (fast start, long settle); exits are quicker than entrances.</li>
      <li><strong>Small distances, short durations.</strong> UI feedback stays under 300ms; cinematic moments get 700–1200ms and happen once.</li>
      <li><strong>Reduced motion is a design, not an off switch.</strong> Under <code>prefers-reduced-motion</code>, movement becomes opacity and loops stop.</li>
      <li><strong>Pay only for what’s visible.</strong> Every loop runs through <code>loopWhileVisible</code>, and heavy WebGL demos wait for a tap on phones.</li>
    </ul>
    <h2>Theming</h2>
    ${pre(`:root { --ma-hue: 160; --ma-hue-accent: 40; }   /* re-tint everything */\n[data-theme="brand"] { --ma-canvas: oklch(0.16 0.03 160); }  /* your own theme */`)}
    <h2>Repository layout</h2>
    ${pre(`css/atlas.css        tokens, themes, utilities, CSS motion (the library)\ncss/fonts.css        optional self-hosted Inter + JetBrains Mono\njs/core.js           spring(), springs, springToLinear(), loopWhileVisible(), …\ncomponents/<id>/     one folder per component\ntokens/tokens.json   every token as data (for Figma, Style Dictionary, AI agents)\ncli/bin/atlas.js     the "add" CLI\nregistry.json        generated index of all components\ntools/               build, thumbnails and Playwright test harness`)}
    <h2>Browser support</h2>
    <p>Evergreen browsers. Progressive features (<code>animation-timeline</code>, View Transitions, <code>linear()</code> easing, <code>@property</code>) are feature-detected with graceful fallbacks.</p>
  </div>${footer()}</div>`;
  $$("[data-copy-pre]").forEach((b) => b.addEventListener("click", async () => { await copy(b.parentElement.querySelector("code").textContent); b.setAttribute("data-copied", ""); setTimeout(() => b.removeAttribute("data-copied"), 1500); }));
}

/* ---------------- command palette ---------------- */
const pal = $("#palette"), pq = $("#palette-q"), plist = $("#palette-list");
let pItems = [], pSel = 0, lastFocus = null;
const PAGES = [{ t: "Overview", h: "#/", g: "Pages" }, { t: "Getting started", h: "#/docs", g: "Pages" }, { t: "Design tokens", h: "#/tokens", g: "Pages" }, { t: "All components", h: "#/all", g: "Pages" }];
function score(q, s) {
  if (!q) return 1; s = s.toLowerCase(); q = q.toLowerCase();
  if (s.includes(q)) return 100 - s.indexOf(q);
  let i = 0, sc = 0; for (const ch of s) { if (ch === q[i]) { i++; sc++; } if (i === q.length) return sc; } return 0;
}
function hl(text, q) { if (!q) return esc(text); const i = text.toLowerCase().indexOf(q.toLowerCase()); return i < 0 ? esc(text) : esc(text.slice(0, i)) + "<mark>" + esc(text.slice(i, i + q.length)) + "</mark>" + esc(text.slice(i + q.length)); }
function renderPalette() {
  const q = pq.value.trim();
  const comps = REG.map((c) => ({ t: c.title, h: "#/c/" + c.id, g: (SEC[c.section] || {}).title || c.section, s: Math.max(score(q, c.title) * 2, score(q, (c.tags || []).join(" ")), score(q, c.section) * 0.5) })).filter((x) => x.s > 0);
  const secs = SECTIONS.filter((s) => count(s.id)).map((s) => ({ t: s.title, h: "#/s/" + s.id, g: "Categories", s: score(q, s.title) })).filter((x) => x.s > 0);
  const pages = PAGES.map((p) => ({ ...p, s: score(q, p.t) })).filter((x) => x.s > 0);
  pItems = q ? [...comps.sort((a, b) => b.s - a.s).slice(0, 30), ...secs.slice(0, 5).map((x) => ({ ...x, g: "Category" })), ...pages] : [...pages, ...secs];
  pSel = 0;
  let g = null;
  plist.innerHTML = pItems.length ? pItems.map((x, i) => { const head = !q && x.g !== g ? `<li class="grp" role="presentation">${esc(x.g)}</li>` : ""; g = x.g; return head + `<li role="option" id="po-${i}" data-i="${i}" aria-selected="${i === 0}"><b>${hl(x.t, q)}</b><small>${q ? esc(x.g) : ""}</small></li>`; }).join("") : `<li class="grp" role="presentation">No results for “${esc(q)}”</li>`;
  pq.setAttribute("aria-activedescendant", pItems.length ? "po-0" : "");
}
function selectP(i) { pSel = (i + pItems.length) % pItems.length; $$('[role="option"]', plist).forEach((el) => el.setAttribute("aria-selected", String(+el.dataset.i === pSel))); const el = $(`#po-${pSel}`); el?.scrollIntoView({ block: "nearest" }); pq.setAttribute("aria-activedescendant", "po-" + pSel); }
function openPalette() { lastFocus = document.activeElement; pal.hidden = false; pq.value = ""; renderPalette(); pq.focus(); }
function closePalette() { pal.hidden = true; lastFocus?.focus?.({ preventScroll: true }); }
function go(i) { const x = pItems[i]; if (!x) return; closePalette(); location.hash = x.h; }
document.addEventListener("click", (e) => { if (e.target.closest("[data-open-palette]")) openPalette(); if (e.target.closest("[data-close-palette]")) closePalette(); const o = e.target.closest('#palette-list [role="option"]'); if (o) go(+o.dataset.i); });
pq.addEventListener("input", renderPalette);
pq.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); selectP(pSel + 1); }
  else if (e.key === "ArrowUp") { e.preventDefault(); selectP(pSel - 1); }
  else if (e.key === "Enter") { e.preventDefault(); go(pSel); }
  else if (e.key === "Escape") { e.preventDefault(); closePalette(); }
  else if (e.key === "Tab") { e.preventDefault(); }
});
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    // let a demo's own ⌘K palette win when focus/pointer is inside the stage
    if (document.activeElement?.closest?.("#stage") || $("#stage:hover")) return;
    e.preventDefault(); pal.hidden ? openPalette() : closePalette();
  } else if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable && pal.hidden) { e.preventDefault(); openPalette(); }
});

/* ---------------- boot ---------------- */
(async function boot() {
  try { REG = await (await fetch("registry.json")).json(); } catch (e) { REG = []; }
  REG.sort((a, b) => SECTIONS.findIndex((s) => s.id === a.section) - SECTIONS.findIndex((s) => s.id === b.section) || (a.order ?? 50) - (b.order ?? 50));
  buildSidebar();
  route();
})();
