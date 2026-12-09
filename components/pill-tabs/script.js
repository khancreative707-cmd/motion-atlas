import { spring, reduced } from "../../js/core.js";

/** Indicator whose two edges are separate springs: the leading edge is stiffer, so it stretches toward the target, then settles. */
function edgeIndicator(ind) {
  let l = 0, r = 0;
  const paint = () => { ind.style.transform = `translateX(${l.toFixed(2)}px)`; ind.style.width = `${Math.max(0, r - l).toFixed(2)}px`; };
  const lead = { stiffness: 520, damping: 38 }, trail = { stiffness: 230, damping: 26 };
  let sl = spring(0, { ...lead, onUpdate: (v) => { l = v; paint(); } });
  let sr = spring(0, { ...lead, onUpdate: (v) => { r = v; paint(); } });
  let first = true;
  return {
    to(left, width) {
      const right = left + width;
      if (first || reduced()) { first = false; sl.jump(left); sr.jump(right); return; }
      const goingRight = left > l;
      // rebuild springs from current values with direction-aware stiffness
      sl.stop(); sr.stop();
      const cl = l, cr = r, vl = sl.velocity, vr = sr.velocity;
      sl = spring(cl, { ...(goingRight ? trail : lead), onUpdate: (v) => { l = v; paint(); } });
      sr = spring(cr, { ...(goingRight ? lead : trail), onUpdate: (v) => { r = v; paint(); } });
      sl.set(left, { velocity: vl }); sr.set(right, { velocity: vr });
    },
    stop() { sl.stop(); sr.stop(); },
  };
}

export default function mount(root) {
  const el = root.querySelector(".ma-pill-tabs");
  if (!el) return () => {};
  const offs = [], inds = [], ros = [];
  const on = (t, ev, fn) => { t.addEventListener(ev, fn); offs.push(() => t.removeEventListener(ev, fn)); };

  const animateIn = (node, dir) => {
    if (reduced()) return;
    node.style.setProperty("--dir", dir);
    node.classList.remove("is-in"); void node.offsetWidth; node.classList.add("is-in");
  };

  // generic roving group: tabs (selection follows focus) or radios
  const group = (list, itemSel, attr, onSelect) => {
    const items = [...list.querySelectorAll(itemSel)];
    const ind = edgeIndicator(list.querySelector(".mpt-ind"));
    inds.push(ind);
    let cur = Math.max(0, items.findIndex((t) => t.getAttribute(attr) === "true"));
    const place = () => { const t = items[cur]; ind.to(t.offsetLeft, t.offsetWidth); };
    const select = (i, focus) => {
      i = (i + items.length) % items.length;
      const dir = i >= cur ? 1 : -1;
      const prev = cur;
      cur = i;
      items.forEach((t, k) => { t.setAttribute(attr, String(k === i)); t.tabIndex = k === i ? 0 : -1; });
      if (focus) items[i].focus();
      // keep the active tab visible in scrollable lists
      const t = items[i];
      if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: t.offsetLeft - (list.clientWidth - t.offsetWidth) / 2, behavior: reduced() ? "auto" : "smooth" });
      place();
      if (prev !== i) onSelect(items[i], dir);
    };
    items.forEach((t, i) => on(t, "click", () => select(i, false)));
    on(list, "keydown", (e) => {
      const i = items.indexOf(document.activeElement);
      if (i < 0) return;
      const map = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 };
      if (e.key in map) { e.preventDefault(); select(map[e.key], true); }
    });
    place();
    const ro = new ResizeObserver(() => { const t = items[cur]; ind.stop(); ind.to(t.offsetLeft, t.offsetWidth); });
    ro.observe(list); ros.push(ro);
    return { items, list };
  };

  // pill tabs with separate panels
  el.querySelectorAll('[data-mpt-tabs][data-mode="pill"]').forEach((list) => {
    group(list, '[role="tab"]', "aria-selected", (tab, dir) => {
      list.querySelectorAll('[role="tab"]').forEach((t) => {
        const p = el.querySelector(`#${t.getAttribute("aria-controls")}`);
        if (!p) return;
        p.hidden = t !== tab;
        if (t === tab) animateIn(p, dir);
      });
    });
  });

  // underline tabs sharing one panel
  el.querySelectorAll('[data-mpt-tabs][data-mode="line"]').forEach((list) => {
    group(list, '[role="tab"]', "aria-selected", (tab, dir) => {
      const panel = el.querySelector(`#${tab.getAttribute("aria-controls")}`);
      if (!panel) return;
      panel.setAttribute("aria-labelledby", tab.id);
      panel.querySelectorAll("[data-for]").forEach((p) => {
        p.hidden = p.dataset.for !== tab.id;
        if (!p.hidden) animateIn(p, dir);
      });
    });
  });

  // segmented control (radiogroup)
  el.querySelectorAll("[data-mpt-seg]").forEach((seg) => {
    const out = el.querySelector("[data-mpt-seg-out]");
    group(seg, '[role="radio"]', "aria-checked", (opt) => {
      if (out) out.textContent = `Showing this ${opt.textContent.toLowerCase()}`;
    });
    on(seg, "pointerdown", () => seg.classList.add("is-press"));
    const up = () => seg.classList.remove("is-press");
    on(seg, "pointerup", up); on(seg, "pointerleave", up); on(seg, "pointercancel", up);
  });

  return () => { offs.forEach((f) => f()); inds.forEach((i) => i.stop()); ros.forEach((r) => r.disconnect()); };
}
