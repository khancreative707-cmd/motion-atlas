// Lighthouse Search — a rotating lens lights a list; rows are only as bright as the beam that reaches them.
// Lens angle θ is either free-running (idle: ω = 2π / period) or driven by a heavy spring toward a target
// (scan sweep after typing, then the selected match). Each row gets I = exp(-½(Δθ/σ)²) · falloff(r) per frame;
// matches also integrate a phosphor charge q' = 3.2·I − q/τ (τ = 1.7 s), shown as the lime fill on their <mark>.
import { clamp, reduced } from "../../js/core.js";

const SIGMA = 6.5 * Math.PI / 180, TAU = Math.PI * 2, PARK_AFTER = 12000;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let uid = 0;

export default function mount(root) {
  const host = root.querySelector(".ma-lighthouse-search");
  if (!host) return () => {};
  const sea = host.querySelector(".lh-sea"), canvas = host.querySelector(".lh-beam"), list = host.querySelector(".lh-list"), input = host.querySelector(".lh-input");
  const lampEl = host.querySelector(".lh-lamp"), countEl = host.querySelector("[data-lh-count]"), status = host.querySelector("[data-lh-status]"), live = host.querySelector("[data-lh-live]");
  const ctx = canvas.getContext("2d");
  const calm = reduced(), period = parseFloat(host.dataset.period) || 9;
  const listeners = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); listeners.push(() => el.removeEventListener(ev, fn, o)); };
  const pre = `lh${++uid}-`;
  const rows = [...list.querySelectorAll(".lh-row")].map((el, i) => {
    el.id = pre + i;
    const t = el.querySelector(".lh-t");
    return { el, t, title: t.textContent, hay: (t.textContent + " " + (el.dataset.k || "")).toLowerCase(), match: true, lit: 0, q: 0, ang: 0, r: 1, shown: -1, qs: -1 };
  });
  input.setAttribute("aria-controls", list.id || (list.id = pre + "list"));
  if (!ctx) host.classList.add("lh-static");

  // ---- geometry (CSS px of the sea)
  let W = 0, H = 0, dpr = 1, lx = 0, ly = 0, reach = 1;
  const layout = () => {
    const sr = sea.getBoundingClientRect(); if (!sr.width) return false;
    W = sr.width; H = sr.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    if (ctx) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    const lr = lampEl.getBoundingClientRect(); lx = lr.left - sr.left + lr.width / 2; ly = lr.top - sr.top + lr.height / 2;
    reach = Math.hypot(W, H);
    measure(); return true;
  };
  const measure = () => {   // row centres → angle and distance from the lamp (cheap: offsets, not rects, while scrolling)
    const sr = sea.getBoundingClientRect(), lr = list.getBoundingClientRect(), x0 = lr.left - sr.left, y0 = lr.top - sr.top - list.scrollTop;
    for (const r of rows) {
      const x = x0 + r.el.offsetLeft + Math.min(r.el.offsetWidth * 0.35, 180), y = y0 + r.el.offsetTop + r.el.offsetHeight / 2;
      r.ang = Math.atan2(y - ly, x - lx); r.r = Math.hypot(x - lx, y - ly); r.y = y;
    }
  };

  // ---- search
  let query = "", matches = rows.slice(), sel = -1;
  const render = (r, terms) => {
    if (!terms.length) { r.t.textContent = r.title; return; }
    const low = r.title.toLowerCase(); const marks = new Array(r.title.length).fill(false);
    for (const t of terms) { let i = low.indexOf(t); while (i >= 0) { for (let k = 0; k < t.length; k++) marks[i + k] = true; i = low.indexOf(t, i + t.length); } }
    let h = "", open = false;
    for (let i = 0; i < r.title.length; i++) { if (marks[i] !== open) { h += marks[i] ? "<mark>" : "</mark>"; open = marks[i]; } h += esc(r.title[i]); }
    r.t.innerHTML = h + (open ? "</mark>" : "");
  };
  const setQuery = (q) => {
    query = q.trim().toLowerCase(); pinned = null;
    const terms = query.split(/\s+/).filter(Boolean);
    matches = [];
    for (const r of rows) {
      r.match = terms.every((t) => r.hay.includes(t));
      r.el.classList.toggle("miss", terms.length > 0 && !r.match);
      render(r, r.match ? terms : []);
      if (r.match && terms.length) matches.push(r);
      if (!terms.length) r.q = 0;
    }
    countEl.textContent = terms.length ? String(matches.length) : String(rows.length);
    countEl.classList.toggle("hit", terms.length > 0 && matches.length > 0);
    select(matches.length ? 0 : -1, false);
    if (terms.length) startScan(); else { mode = "idle"; scan = null; }
    poke();
    say(!terms.length ? "Search cleared." : matches.length ? `${matches.length} found. ${matches[0].title}.` : "Nothing out there.");
  };
  const select = (i, announce) => {
    rows.forEach((r) => r.el.setAttribute("aria-selected", "false"));
    sel = i;
    if (i >= 0 && matches[i]) {
      const r = matches[i]; r.el.setAttribute("aria-selected", "true"); input.setAttribute("aria-activedescendant", r.el.id);
      // keep it in view without scrolling the page
      const top = r.el.offsetTop, bot = top + r.el.offsetHeight;
      if (top < list.scrollTop) list.scrollTop = top - 8; else if (bot > list.scrollTop + list.clientHeight) list.scrollTop = bot - list.clientHeight + 8;
      if (announce) say(`${r.title}, ${i + 1} of ${matches.length}.`);
    } else input.removeAttribute("aria-activedescendant");
  };
  const pick = (r) => {
    r.el.classList.remove("picked"); void r.el.offsetWidth; r.el.classList.add("picked");
    host.dispatchEvent(new CustomEvent("lh:pick", { detail: { id: r.el.id, title: r.title } }));
    say(`Opened ${r.title}.`);
  };
  let liveT = 0;
  const say = (m) => { clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = m; }, 300); };

  // ---- lens dynamics
  const lens = { a: -0.4, v: 0 };
  let pinned = null, mode = "idle", scan = null, hoverRow = null, lastPoke = performance.now(), parked = false;
  const startScan = () => {
    measure();
    const ys = rows.map((r) => r.ang), lo = Math.min(...ys), hi = Math.max(...ys);
    // continue from where the lens is: unwrap so it never takes the long way round
    lens.a = wrap(lens.a);
    scan = { t: 0, from: lo - SIGMA * 2, to: hi + SIGMA * 2, dur: 0.95 };
    mode = calm ? "track" : "scan";
  };
  const targetAngle = () => {
    if (hoverRow) return hoverRow.ang;
    if (mode === "scan" && scan) { const e = scan.t < 0.5 ? 2 * scan.t * scan.t : 1 - (-2 * scan.t + 2) ** 2 / 2; return scan.from + (scan.to - scan.from) * e; }
    if (sel >= 0 && matches[sel]) return matches[sel].ang;
    if (pinned) return pinned.ang;
    const mid = rows[rows.length >> 1]; return mid ? mid.ang : 0;
  };
  const poke = () => { lastPoke = performance.now(); if (parked) { parked = false; status.textContent = `lens turning · ${period} s`; } kick(); };

  // ---- frame
  const draw = () => {
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    const a = lens.a, dim = parked ? 0.55 : 1;
    for (const [w, al] of [[3.2, 0.05], [1.7, 0.08], [0.8, 0.12]]) {
      const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, reach);
      g.addColorStop(0, `rgba(255,246,216,${al * 2.4 * dim})`); g.addColorStop(0.35, `rgba(255,246,216,${al * dim})`); g.addColorStop(1, "rgba(255,246,216,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.arc(lx, ly, reach, a - SIGMA * w, a + SIGMA * w); ctx.closePath(); ctx.fill();
    }
    // the lantern: brightest when the beam swings toward the viewer's side of the tower (a lens flash)
    const flash = Math.pow(Math.max(0, Math.cos(a - Math.PI * 0.5)), 6) * 0.6;
    const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, 46 + flash * 60);
    lg.addColorStop(0, `rgba(255,248,224,${0.85 * dim})`); lg.addColorStop(0.2, `rgba(255,240,200,${(0.25 + flash) * dim})`); lg.addColorStop(1, "rgba(255,240,200,0)");
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, 46 + flash * 60, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  };
  const shade = (dt) => {
    const s2 = 2 * (SIGMA * 1.25) ** 2;
    for (const r of rows) {
      const d = wrap(r.ang - lens.a), I = Math.exp(-(d * d) / s2) * clamp(1.25 - r.r / reach, 0.35, 1) * (parked ? 0.7 : 1);
      r.lit += (I - r.lit) * Math.min(1, dt * 14);
      if (query && r.match) r.q = clamp(r.q + (3.2 * I - r.q / 1.7) * dt, 0, 1); else r.q = 0;
      const ls = Math.round(r.lit * 100) / 100, qs = Math.round(r.q * 100) / 100;
      if (ls !== r.shown) { r.shown = ls; r.el.style.setProperty("--lit", ls); }
      if (qs !== r.qs) { r.qs = qs; r.el.style.setProperty("--q", qs); r.el.classList.toggle("q-on", qs > 0.45); }
    }
  };

  let raf = 0, last = 0, visible = false;
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.04, (t - (last || t)) / 1000) || 1 / 60; last = t;
    if (!parked && !calm && mode === "idle" && !hoverRow && t - lastPoke > PARK_AFTER) { parked = true; status.textContent = "lens parked · move to wake"; }
    let moving = true;
    if (calm) { lens.a = targetAngle(); lens.v = 0; moving = false; }
    else if (mode === "idle" && !hoverRow && !parked) { lens.v += (TAU / period - lens.v) * Math.min(1, dt * 2); lens.a += lens.v * dt; }
    else {
      if (mode === "scan" && scan) { scan.t += dt / scan.dur; if (scan.t >= 1) { mode = "track"; scan = null; } }
      const tgt = targetAngle(), err = wrap(lens.a - tgt), k = mode === "scan" ? 160 : 60, c = 2 * Math.sqrt(k) * 0.82;
      lens.v += (-k * err - c * lens.v) * dt; lens.a += lens.v * dt;
      moving = mode === "scan" || Math.abs(err) > 0.002 || Math.abs(lens.v) > 0.004 || rows.some((r) => r.q > 0.01 && r.q < 0.99 && query);
    }
    shade(dt); draw();
    if (moving || rows.some((r) => Math.abs(r.lit - r.shown) > 0.01)) kick();
  };
  const kick = () => { if (!raf && visible && !document.hidden) { if (performance.now() - last > 100) last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // ---- input
  on(input, "input", () => setQuery(input.value));
  on(input, "keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (matches.length) { select((sel + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length, true); mode = "track"; scan = null; hoverRow = null; poke(); }
      e.preventDefault();
    } else if (e.key === "Enter") { if (matches[sel]) pick(matches[sel]); e.preventDefault(); }
    else if (e.key === "Escape") { input.value = ""; setQuery(""); }
  });
  on(input, "focus", poke);
  host.querySelectorAll("[data-lh-try]").forEach((b) => on(b, "click", () => { input.value = b.dataset.lhTry; setQuery(input.value); }));
  const rowOf = (e) => rows.find((r) => r.el.contains(e.target));
  on(list, "pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const r = rowOf(e); if (r !== hoverRow) { hoverRow = r || null; measure(); poke(); }
  });
  on(list, "pointerleave", () => { hoverRow = null; if (!query && !pinned) mode = "idle"; poke(); });
  on(list, "click", (e) => {
    const r = rowOf(e); if (!r) return;
    const i = matches.indexOf(r);
    if (query && i >= 0) select(i, false);
    hoverRow = null; mode = query ? "track" : mode;
    if (!query) { pinned = r; mode = "track"; rows.forEach((x) => x.el.setAttribute("aria-selected", String(x === r))); }
    pick(r); poke();
  });
  on(list, "scroll", () => { measure(); kick(); }, { passive: true });
  on(sea, "pointermove", () => { if (parked) poke(); });
  if (!matchMedia("(pointer: fine)").matches) host.querySelector("[data-lh-hint]").textContent = "Type or tap a word";

  const ro = new ResizeObserver(() => { if (layout()) { shade(1); draw(); } });
  ro.observe(sea);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? kick() : stop(); });
  io.observe(sea);
  const onVis = () => (document.hidden ? stop() : kick());
  document.addEventListener("visibilitychange", onVis);
  if (calm) status.textContent = "lens still · reduced motion";
  if (layout()) { if (calm) { lens.a = targetAngle(); } shade(1); draw(); }

  return () => {
    stop(); clearTimeout(liveT); io.disconnect(); ro.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    listeners.forEach((u) => u());
    if (ctx) canvas.width = canvas.height = 0;
  };
}
