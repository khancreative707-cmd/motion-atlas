import { reduced } from "../../js/core.js";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const visibleFocusables = (el) => [...el.querySelectorAll(FOCUSABLE)].filter((n) => n.getClientRects().length && !(n.type === "radio" && !n.checked));

export default function mount(root) {
  const page = root.querySelector(".md-page");
  const status = root.querySelector(".md-status");
  const layers = Object.fromEntries([...root.querySelectorAll(".md-layer")].map((l) => [l.dataset.dialog, l]));
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const offs = [];
  const on = (el, ev, fn) => { el.addEventListener(ev, fn); offs.push(() => el.removeEventListener(ev, fn)); };

  let active = null, returnTo = null;

  // Esc still works if the user clicked outside the demo (focus fell back to <body>)
  const onDocKey = (e) => {
    if (e.key === "Escape" && active && (document.activeElement === document.body || root.contains(document.activeElement))) close();
  };
  document.addEventListener("keydown", onDocKey);
  offs.push(() => document.removeEventListener("keydown", onDocKey));

  function open(name, trigger) {
    const layer = layers[name];
    if (!layer || active) return;
    active = layer; returnTo = trigger || document.activeElement;
    layer.hidden = false;
    layer.dataset.state = "open";
    page.inert = true;
    const first = layer.querySelector("[data-autofocus]") || visibleFocusables(layer)[0] || layer.querySelector(".md-dialog");
    first.focus({ preventScroll: true });
    if (first.select && first.tagName === "INPUT") first.select();
  }

  function close() {
    const layer = active;
    if (!layer || layer.dataset.state === "closing") return;
    layer.dataset.state = "closing";
    const dlg = layer.querySelector(".md-dialog");
    let done = false;
    const finish = () => {
      if (done) return; done = true;
      layer.hidden = true; delete layer.dataset.state;
      layer.querySelectorAll(".is-busy").forEach((b) => b.classList.remove("is-busy"));
      page.inert = false; active = null;
      if (returnTo && root.contains(returnTo)) returnTo.focus({ preventScroll: true });
    };
    dlg.addEventListener("animationend", finish, { once: true });
    later(finish, reduced() ? 150 : 260); // safety net if animations are disabled
  }

  function nudge(layer) {
    const dlg = layer.querySelector(".md-dialog");
    dlg.classList.remove("is-nudge"); void dlg.offsetWidth; dlg.classList.add("is-nudge");
    later(() => dlg.classList.remove("is-nudge"), 450);
  }

  const say = (msg) => { status.textContent = ""; later(() => (status.textContent = msg), 40); };

  root.querySelectorAll("[data-open]").forEach((btn) => on(btn, "click", () => open(btn.dataset.open, btn)));

  Object.values(layers).forEach((layer) => {
    const isStatic = layer.hasAttribute("data-static");
    // keep focus inside the dialog when the backdrop is pressed (so Esc and Tab keep working)
    on(layer, "mousedown", (e) => { if (e.target.classList.contains("md-backdrop")) e.preventDefault(); });
    on(layer, "click", (e) => {
      const c = e.target.closest("[data-close]");
      if (!c) return;
      if (isStatic && c.classList.contains("md-backdrop")) { nudge(layer); return; }
      close();
    });
    on(layer, "keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key !== "Tab") return;
      const f = visibleFocusables(layer);
      if (!f.length) return;
      const a = document.activeElement, i = f.indexOf(a);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === f.length - 1 || i === -1)) { e.preventDefault(); f[0].focus(); }
    });
  });

  const form = root.querySelector(".md-form");
  on(form, "submit", (e) => {
    e.preventDefault();
    const btn = form.querySelector(".md-save");
    btn.classList.add("is-busy");
    const name = form.elements.name.value.trim() || "Profile";
    later(() => { close(); say(`Saved — ${name} updated.`); }, reduced() ? 300 : 700);
  });
  const del = root.querySelector(".md-confirm-btn");
  on(del, "click", () => {
    del.classList.add("is-busy");
    later(() => { close(); say("Atlas Studio deleted (demo — nothing was removed)."); }, reduced() ? 300 : 900);
  });

  return () => {
    timers.forEach(clearTimeout);
    offs.forEach((f) => f());
    Object.values(layers).forEach((l) => { l.hidden = true; delete l.dataset.state; });
    page.inert = false;
  };
}
