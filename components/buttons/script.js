import { reduced } from "../../js/core.js";

export default function mount(root) {
  const el = root.querySelector(".ma-buttons");
  if (!el) return () => {};
  const offs = [];
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  const live = el.querySelector("[data-mbt-live]");
  const say = (m) => { if (live) { live.textContent = ""; later(() => (live.textContent = m), 30); } };

  // liquid fill: grow from the pointer's entry point
  el.querySelectorAll(".mbt-liquid").forEach((b) => {
    const setPos = (e) => {
      const r = b.getBoundingClientRect();
      b.style.setProperty("--x", `${e.clientX - r.left}px`);
      b.style.setProperty("--y", `${e.clientY - r.top}px`);
    };
    on(b, "pointerenter", setPos);
    on(b, "pointerleave", setPos);
  });

  // split button menu
  const split = el.querySelector(".mbt-split");
  if (split) {
    const toggle = split.querySelector(".mbt-split-toggle");
    const main = split.querySelector(".mbt-split-main");
    const menu = split.querySelector(".mbt-menu");
    const items = [...menu.querySelectorAll(".mbt-item")];
    const isOpen = () => menu.classList.contains("is-open");
    const open = (focusIdx) => {
      menu.classList.add("is-open");
      toggle.setAttribute("aria-expanded", "true");
      const idx = focusIdx ?? Math.max(0, items.findIndex((i) => i.getAttribute("aria-checked") === "true"));
      requestAnimationFrame(() => items[idx]?.focus());
    };
    const close = (refocus) => {
      if (!isOpen()) return;
      menu.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      if (refocus) toggle.focus();
    };
    const choose = (item) => {
      items.forEach((i) => i.setAttribute("aria-checked", String(i === item)));
      main.textContent = item.dataset.label;
      say(`${item.dataset.label} selected`);
      close(true);
    };
    on(toggle, "click", () => (isOpen() ? close(false) : open()));
    on(toggle, "keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); open(); }
      if (e.key === "ArrowUp") { e.preventDefault(); open(items.length - 1); }
    });
    items.forEach((item) => on(item, "click", () => choose(item)));
    on(menu, "keydown", (e) => {
      const i = items.indexOf(document.activeElement);
      const go = (n) => { e.preventDefault(); items[(n + items.length) % items.length].focus(); };
      if (e.key === "ArrowDown") go(i + 1);
      else if (e.key === "ArrowUp") go(i - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(items.length - 1);
      else if (e.key === "Escape") { e.preventDefault(); close(true); }
      else if (e.key === "Tab") close(false);
    });
    on(document, "pointerdown", (e) => { if (isOpen() && !split.contains(e.target)) close(false); });
    on(main, "click", () => say(`${main.textContent} — done`));
  }

  // like toggle
  el.querySelectorAll(".mbt-like").forEach((b) => on(b, "click", () => {
    const p = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", String(p));
    b.classList.remove("is-pop"); void b.offsetWidth; if (p) b.classList.add("is-pop");
  }));
  // copy feedback (visual only; no clipboard access needed for the demo)
  el.querySelectorAll(".mbt-copy").forEach((b) => on(b, "click", () => {
    b.classList.add("is-done"); say("Link copied");
    later(() => b.classList.remove("is-done"), 1400);
  }));

  // loading -> success morph
  el.querySelectorAll(".mbt-morph").forEach((b) => {
    const label = b.querySelector(".mbt-morph-label");
    const H = () => b.offsetHeight;
    const setIdleWidth = () => { if (b.dataset.state === "idle") b.style.width = `${label.offsetWidth}px`; };
    setIdleWidth();
    on(b, "click", () => {
      if (b.dataset.state !== "idle") return;
      b.style.width = `${label.offsetWidth}px`;
      b.dataset.state = "loading";
      b.setAttribute("aria-busy", "true");
      say("Working…");
      requestAnimationFrame(() => (b.style.width = `${H()}px`));
      later(() => {
        b.dataset.state = "success";
        b.removeAttribute("aria-busy");
        say(`${label.textContent.trim()}: success`);
        later(() => { b.dataset.state = "idle"; b.style.width = `${label.offsetWidth}px`; }, reduced() ? 1600 : 1700);
      }, reduced() ? 900 : 1600);
    });
  });

  return () => {
    offs.forEach((f) => f());
    timers.forEach((t) => clearTimeout(t));
    el.querySelectorAll(".mbt-morph").forEach((b) => { b.style.width = ""; b.dataset.state = "idle"; b.removeAttribute("aria-busy"); });
  };
}
