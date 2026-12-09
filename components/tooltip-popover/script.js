import { clamp, finePointer } from "../../js/core.js";

const OPP = { top: "bottom", bottom: "top", left: "right", right: "left" };

/** Place a floating box next to an anchor inside a bounding box, flipping when the preferred side does not fit. */
function place(a, w, h, pref, W, H, gap = 10, pad = 8) {
  const fits = {
    top: a.top - h - gap >= pad,
    bottom: a.bottom + h + gap <= H - pad,
    left: a.left - w - gap >= pad,
    right: a.right + w + gap <= W - pad,
  };
  const order = [pref, OPP[pref], ...["top", "bottom", "right", "left"].filter((s) => s !== pref && s !== OPP[pref])];
  const side = order.find((s) => fits[s]) || pref;
  const cx = (a.left + a.right) / 2, cy = (a.top + a.bottom) / 2;
  let x, y;
  if (side === "top" || side === "bottom") {
    x = clamp(cx - w / 2, pad, Math.max(pad, W - w - pad));
    y = side === "top" ? a.top - h - gap : a.bottom + gap;
  } else {
    y = clamp(cy - h / 2, pad, Math.max(pad, H - h - pad));
    x = side === "left" ? a.left - w - gap : a.right + gap;
  }
  const ax = clamp(cx - x, 12, w - 12), ay = clamp(cy - y, 12, h - 12);
  const origin = side === "top" ? [`${ax}px`, "100%"] : side === "bottom" ? [`${ax}px`, "0%"] : side === "left" ? ["100%", `${ay}px`] : ["0%", `${ay}px`];
  return { side, x: Math.round(x), y: Math.round(y), ax, ay, origin };
}

export default function mount(root) {
  const host = root.querySelector(".ma-tooltip-popover") || root;
  const tip = root.querySelector(".tp-tip");
  const tipT = root.querySelector(".tp-tip-t");
  const tipK = root.querySelector(".tp-kbd");
  const pop = root.querySelector(".tp-pop");
  const share = root.querySelector(".tp-share");
  const tools = [...root.querySelectorAll(".tp-toolbar > button")];
  const anchors = [...root.querySelectorAll("[data-tip]")];
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const cancel = (t) => { clearTimeout(t); timers.delete(t); };

  const rel = (el) => {
    const R = host.getBoundingClientRect(), r = el.getBoundingClientRect();
    return { left: r.left - R.left, top: r.top - R.top, right: r.right - R.left, bottom: r.bottom - R.top };
  };
  const apply = (el, anchor, pref) => {
    const p = place(rel(anchor), el.offsetWidth, el.offsetHeight, pref, host.clientWidth, host.clientHeight);
    el.dataset.side = p.side;
    el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
    el.style.setProperty("--ax", p.ax + "px");
    el.style.setProperty("--ay", p.ay + "px");
    el.style.setProperty("--ox", p.origin[0]);
    el.style.setProperty("--oy", p.origin[1]);
  };
  const restart = (el, cls) => { el.classList.remove("is-entering", "is-leaving"); void el.offsetWidth; el.classList.add(cls); };

  /* ---------------- tooltips with a delay group ---------------- */
  const OPEN_DELAY = 500, WARM_MS = 400;
  let current = null, openTimer = 0, hideTimer = 0, warmUntil = 0, leaveTimer = 0;

  const showTip = (anchor) => {
    cancel(openTimer); cancel(hideTimer); cancel(leaveTimer);
    if (anchor === share && !pop.hidden) return;
    const gliding = current && !tip.hidden && !tip.classList.contains("is-leaving");
    if (current && current !== anchor) current.removeAttribute("aria-describedby");
    tipT.textContent = anchor.dataset.tip;
    tipK.textContent = anchor.dataset.kbd || "";
    tip.hidden = false;
    tip.classList.toggle("is-gliding", !!gliding);
    if (!gliding) tip.classList.remove("is-gliding");
    apply(tip, anchor, anchor.dataset.side || "top");
    if (gliding) { tipT.classList.remove("is-swap"); void tipT.offsetWidth; tipT.classList.add("is-swap"); }
    else restart(tip, "is-entering");
    anchor.setAttribute("aria-describedby", tip.id);
    current = anchor;
  };
  const hideTip = (immediate = false) => {
    cancel(openTimer);
    if (!current) return;
    current.removeAttribute("aria-describedby");
    current = null;
    warmUntil = performance.now() + WARM_MS;
    if (immediate) { tip.hidden = true; return; }
    tip.classList.remove("is-gliding");
    restart(tip, "is-leaving");
    leaveTimer = later(() => { tip.hidden = true; tip.classList.remove("is-leaving"); }, 120);
  };
  const requestShow = (anchor) => {
    cancel(hideTimer);
    const warm = (current && !tip.hidden) || performance.now() < warmUntil;
    if (warm) showTip(anchor);
    else { cancel(openTimer); openTimer = later(() => showTip(anchor), OPEN_DELAY); }
  };

  anchors.forEach((a) => {
    on(a, "pointerenter", (e) => { if (e.pointerType === "mouse" || (e.pointerType === "" && finePointer())) requestShow(a); });
    on(a, "pointerleave", () => { cancel(openTimer); cancel(hideTimer); hideTimer = later(() => hideTip(), 70); });
    on(a, "pointerdown", () => { cancel(openTimer); if (a === share) hideTip(true); });
    on(a, "focus", () => { if (a.matches(":focus-visible")) { cancel(hideTimer); showTip(a); } });
    on(a, "blur", () => { if (current === a) hideTip(); });
  });

  /* toolbar: roving tabindex + arrow keys */
  tools.forEach((t, i) => on(t, "keydown", (e) => {
    const m = { ArrowRight: 1, ArrowLeft: -1 };
    let j = null;
    if (e.key in m) j = (i + m[e.key] + tools.length) % tools.length;
    else if (e.key === "Home") j = 0; else if (e.key === "End") j = tools.length - 1;
    if (j === null) return;
    e.preventDefault();
    tools.forEach((x, k) => (x.tabIndex = k === j ? 0 : -1));
    tools[j].focus();
  }));

  on(host, "keydown", (e) => { if (e.key === "Escape" && current) { hideTip(); } });

  /* ---------------- click popover ---------------- */
  let popOpen = false, popTimer = 0;
  const onDocDown = (e) => { if (!pop.contains(e.target) && !share.contains(e.target)) closePop(false); };
  const openPop = () => {
    if (popOpen) return;
    popOpen = true;
    cancel(popTimer);
    hideTip(true);
    pop.hidden = false;
    apply(pop, share, "bottom");
    restart(pop, "is-entering");
    share.setAttribute("aria-expanded", "true");
    pop.querySelector(".tp-copy").focus({ preventScroll: true });
    document.addEventListener("pointerdown", onDocDown, true);
  };
  function closePop(returnFocus = true) {
    if (!popOpen) return;
    popOpen = false;
    document.removeEventListener("pointerdown", onDocDown, true);
    share.setAttribute("aria-expanded", "false");
    restart(pop, "is-leaving");
    popTimer = later(() => { pop.hidden = true; pop.classList.remove("is-leaving"); }, 120);
    if (returnFocus) share.focus({ preventScroll: true });
  }
  on(share, "click", () => (popOpen ? closePop() : openPop()));
  on(pop, "keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePop(true); } });
  on(pop, "focusout", (e) => { if (popOpen && e.relatedTarget && !pop.contains(e.relatedTarget) && e.relatedTarget !== share) closePop(false); });

  const sw = pop.querySelector(".tp-switch");
  on(sw, "click", () => sw.setAttribute("aria-checked", String(sw.getAttribute("aria-checked") !== "true")));
  const copyBtn = pop.querySelector(".tp-copy");
  const input = pop.querySelector(".tp-link-input");
  on(copyBtn, "click", async () => {
    let ok = false;
    try { await navigator.clipboard.writeText("https://" + input.value); ok = true; } catch { ok = false; }
    if (!ok) { input.focus(); input.select(); }
    copyBtn.textContent = ok ? "Copied" : "Press ⌘C";
    copyBtn.classList.toggle("is-done", ok);
    later(() => { copyBtn.textContent = "Copy"; copyBtn.classList.remove("is-done"); }, 1600);
  });

  const onResize = () => { if (current && !tip.hidden) apply(tip, current, current.dataset.side || "top"); if (popOpen) apply(pop, share, "bottom"); };
  window.addEventListener("resize", onResize);

  return () => {
    timers.forEach(clearTimeout);
    offs.forEach((f) => f());
    window.removeEventListener("resize", onResize);
    document.removeEventListener("pointerdown", onDocDown, true);
    tip.hidden = true; pop.hidden = true;
  };
}
