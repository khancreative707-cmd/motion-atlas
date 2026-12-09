import { clamp, reduced, finePointer } from "../../js/core.js";

export default function mount(root) {
  const el = root.querySelector(".ma-morphing-navbar");
  if (!el) return () => {};
  const scroller = el.querySelector("[data-mmn-scroller]");
  const header = el.querySelector("[data-mmn-header]");
  const mega = el.querySelector("[data-mmn-mega]");
  const inner = el.querySelector("[data-mmn-mega-in]");
  const triggers = [...el.querySelectorAll(".mmn-trigger")];
  const panels = [...el.querySelectorAll(".mmn-panel")];
  const order = ["products", "resources", "menu"];
  const offs = [], timers = new Set();
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const cancel = (t) => { clearTimeout(t); timers.delete(t); };

  // --- scroll morph --------------------------------------------------------
  const RANGE = 140;
  let raf = 0;
  const update = () => {
    raf = 0;
    const p = clamp(scroller.scrollTop / RANGE, 0, 1);
    // ease the progress so the morph decelerates into the pill
    const e = reduced() ? (p > 0.5 ? 1 : 0) : 1 - Math.pow(1 - p, 3);
    scroller.style.setProperty("--p", e.toFixed(4));
  };
  on(scroller, "scroll", () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  update();

  // demo page: keep "#" links from touching the host page's URL/scroll
  on(el, "click", (e) => { const a = e.target.closest('a[href="#"]'); if (a) e.preventDefault(); });

  // --- mega menu -----------------------------------------------------------
  let current = null, closeT = 0, openT = 0;
  const panelOf = (name) => panels.find((p) => p.dataset.panel === name);
  const setHeight = () => { const p = panelOf(current); if (p) mega.style.height = `${p.offsetHeight}px`; };

  const show = (name, { focusFirst = false } = {}) => {
    cancel(closeT);
    const prev = current;
    current = name;
    const from = prev ? Math.sign(order.indexOf(name) - order.indexOf(prev)) : 0;
    panels.forEach((p) => {
      const active = p.dataset.panel === name;
      p.style.setProperty("--from", active ? from : -from);
      if (active && prev !== name) {
        // start offset, then settle
        p.style.transition = "none"; p.classList.remove("is-active"); void p.offsetWidth; p.style.transition = "";
      }
      p.classList.toggle("is-active", active);
      p.toggleAttribute("inert", !active);
    });
    triggers.forEach((t) => t.setAttribute("aria-expanded", String(t.dataset.panel === name)));
    if (!prev) { mega.style.height = "0px"; void mega.offsetHeight; }
    mega.classList.add("is-open");
    setHeight();
    if (focusFirst) requestAnimationFrame(() => panelOf(name)?.querySelector("a")?.focus());
  };
  const hide = (refocus) => {
    if (!current) return;
    const t = triggers.find((x) => x.dataset.panel === current && x.offsetParent !== null);
    current = null;
    mega.classList.remove("is-open");
    mega.style.height = "0px";
    triggers.forEach((x) => x.setAttribute("aria-expanded", "false"));
    if (refocus && t) t.focus();
  };

  triggers.forEach((t) => {
    on(t, "click", () => (current === t.dataset.panel ? hide(false) : show(t.dataset.panel)));
    on(t, "keydown", (e) => { if (e.key === "ArrowDown") { e.preventDefault(); show(t.dataset.panel, { focusFirst: true }); } });
    if (finePointer() && !t.classList.contains("mmn-burger")) {
      on(t, "pointerenter", () => { cancel(closeT); cancel(openT); openT = later(() => show(t.dataset.panel), current ? 0 : 90); });
      on(t, "pointerleave", () => cancel(openT));
    }
  });
  if (finePointer()) {
    on(header, "pointerleave", () => { cancel(openT); if (current && current !== "menu") closeT = later(() => hide(false), 220); });
    on(mega, "pointerenter", () => cancel(closeT));
  }
  on(header, "keydown", (e) => {
    if (e.key === "Escape" && current) { e.preventDefault(); hide(true); }
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && mega.contains(document.activeElement)) {
      const links = [...panelOf(current).querySelectorAll("a")];
      const i = links.indexOf(document.activeElement);
      e.preventDefault();
      links[(i + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length].focus();
    }
  });
  on(header, "focusout", (e) => { if (current && !header.contains(e.relatedTarget)) hide(false); });
  on(document, "pointerdown", (e) => { if (current && !header.contains(e.target)) hide(false); });

  const ro = new ResizeObserver(() => { if (current) setHeight(); });
  panels.forEach((p) => ro.observe(p));

  return () => {
    offs.forEach((f) => f());
    timers.forEach(clearTimeout);
    cancelAnimationFrame(raf);
    ro.disconnect();
  };
}
