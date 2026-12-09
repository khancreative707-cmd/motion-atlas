import { spring, reduced, finePointer } from "../../js/core.js";

const MAX = 1.85;      // peak magnification
const REACH = 3.2;     // falloff radius in base-icon widths

export default function mount(root) {
  const el = root.querySelector(".ma-floating-dock");
  if (!el) return () => {};
  const dock = el.querySelector(".mfd-dock");
  const items = [...el.querySelectorAll(".mfd-item")];
  const win = el.querySelector(".mfd-window");
  const title = el.querySelector("[data-mfd-title]");
  const appName = el.querySelector("[data-mfd-appname]");
  const body = el.querySelector("[data-mfd-body]");
  const offs = [], timers = new Set();
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  let base = items[0].getBoundingClientRect().width || 48;
  const magnify = finePointer() && !reduced();
  const springsArr = items.map((it) => spring(base, { stiffness: 380, damping: 30, onUpdate: (v) => it.style.setProperty("--s", `${v.toFixed(2)}px`) }));

  const labelFor = (it) => it.querySelector(".mfd-tip").textContent;
  const syncLabel = (it) => it.setAttribute("aria-label", it.hasAttribute("data-running") ? `${labelFor(it)} (open)` : labelFor(it));
  items.forEach(syncLabel);

  const scaleAround = (x) => {
    items.forEach((it, i) => {
      const r = it.getBoundingClientRect();
      const d = Math.abs(x - (r.left + r.width / 2));
      const R = base * REACH;
      const f = d < R ? (1 + Math.cos((Math.PI * d) / R)) / 2 : 0;
      springsArr[i].set(base * (1 + (MAX - 1) * f));
    });
  };
  const rest = () => springsArr.forEach((s) => s.set(base));

  if (magnify) {
    on(dock, "pointermove", (e) => { if (e.pointerType === "mouse" || e.pointerType === "pen") scaleAround(e.clientX); });
    on(dock, "pointerleave", rest);
  }

  // open an app: bounce, mark running, swap the window
  const open = (it) => {
    if (!reduced()) {
      it.classList.remove("is-bounce"); void it.offsetWidth; it.classList.add("is-bounce");
      later(() => it.classList.remove("is-bounce"), 950);
    }
    const name = labelFor(it);
    if (it.dataset.app === "trash") { title.textContent = "Trash"; }
    else {
      it.setAttribute("data-running", "");
      syncLabel(it);
      title.textContent = name;
      if (appName) appName.textContent = name;
    }
    const g = getComputedStyle(it.querySelector(".mfd-icon")).getPropertyValue("--g");
    const m = g.match(/oklch\([^)]*\)/);
    if (m && body) body.style.setProperty("--app", m[0]);
    if (!reduced()) { win.classList.remove("is-swap"); void win.offsetWidth; win.classList.add("is-swap"); }
  };
  items.forEach((it) => on(it, "click", () => open(it)));

  // toolbar keyboard: roving tabindex
  let cur = 0;
  items[0].tabIndex = 0;
  const focusAt = (i) => {
    items[cur].tabIndex = -1;
    cur = (i + items.length) % items.length;
    items[cur].tabIndex = 0;
    items[cur].focus();
  };
  on(dock, "keydown", (e) => {
    const i = items.indexOf(document.activeElement);
    if (i < 0) return;
    cur = i;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); focusAt(i + 1); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); focusAt(i - 1); }
    else if (e.key === "Home") { e.preventDefault(); focusAt(0); }
    else if (e.key === "End") { e.preventDefault(); focusAt(items.length - 1); }
  });
  if (magnify) {
    on(dock, "focusin", (e) => {
      const it = e.target.closest(".mfd-item");
      if (!it || !it.matches(":focus-visible")) return;
      const r = it.getBoundingClientRect();
      scaleAround(r.left + r.width / 2);
    });
    on(dock, "focusout", (e) => { if (!dock.contains(e.relatedTarget)) rest(); });
  }

  // keep base size in sync with the responsive CSS clamp()
  const ro = new ResizeObserver(() => {
    const probe = getComputedStyle(el).getPropertyValue("--mfd-base");
    const tmp = document.createElement("div");
    tmp.style.cssText = `position:absolute;visibility:hidden;width:${probe}`;
    el.append(tmp);
    const b = tmp.getBoundingClientRect().width;
    tmp.remove();
    if (b && Math.abs(b - base) > 0.5) { base = b; springsArr.forEach((s) => s.jump(base)); }
  });
  ro.observe(el);

  return () => {
    offs.forEach((f) => f());
    timers.forEach(clearTimeout);
    springsArr.forEach((s) => s.stop());
    ro.disconnect();
    items.forEach((it) => it.style.removeProperty("--s"));
  };
}
