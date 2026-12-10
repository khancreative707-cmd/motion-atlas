import { reduced } from "../../js/core.js";

const GAP = 10, MAX = 5, VISIBLE = 3, DURATION = 4500;
const ICONS = {
  success: '<circle cx="10" cy="10" r="9" fill="currentColor"/><path d="M6 10.3l2.7 2.7L14.2 7.4" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  error: '<circle cx="10" cy="10" r="9" fill="currentColor"/><path d="M7 7l6 6M13 7l-6 6" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/>',
  info: '<circle cx="10" cy="10" r="9" fill="currentColor"/><path d="M10 9v4.6" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/><circle cx="10" cy="6.2" r="1.15" fill="#fff"/>',
};
const SPIN = '<circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-opacity=".2" stroke-width="2"/><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="14 60" stroke-linecap="round"/>';
const COPY = {
  success: ["Changes saved", "Your profile is up to date. It was always fine."],
  error: ["Payment failed", "The card said no. Politely, but firmly."],
  info: ["New version available", "Refresh for Atlas 2.1. Or don't, we're not your boss."],
  loading: ["Deploying atlas-web…", "Building for 003 regions"],
  resolved: ["Deployed to production", "atlas-web is live in 003 regions. Go outside."],
};

export default function mount(root) {
  const host = root.querySelector(".ma-toasts") || root;
  const list = root.querySelector(".ts-list");
  const polite = root.querySelector(".ts-polite");
  const assertive = root.querySelector(".ts-assertive");
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  let toasts = []; // newest first
  let hovered = false, focused = false, visible = true, raf = 0, last = 0, uid = 0;
  const expanded = () => hovered || focused;

  const announce = (msg, urgent) => {
    const el = urgent ? assertive : polite;
    el.textContent = "";
    later(() => (el.textContent = msg), 30);
  };

  function layout() {
    const ex = expanded();
    const frontH = toasts[0]?.h || 0;
    let acc = 0;
    toasts.forEach((t, i) => {
      const el = t.el;
      let y, s, h;
      if (ex) { y = -acc; s = 1; h = t.h; acc += t.h + GAP; }
      else { y = -i * 14; s = 1 - i * 0.055; h = i === 0 ? t.h : frontH; }
      t.y = y; t.s = s;
      el.style.transform = `translateY(${y}px) scale(${s})`;
      el.style.height = h + "px";
      el.style.zIndex = String(100 - i);
      el.style.opacity = !ex && i >= VISIBLE ? "0" : "";
      el.style.pointerEvents = !ex && i >= VISIBLE ? "none" : "";
      el.classList.toggle("is-behind", !ex && i > 0);
    });
    list.style.height = frontH + "px";
    list.style.setProperty("--hit", (ex ? acc + 20 : frontH + 30) + "px");
  }

  const measure = (t) => { const prev = t.el.style.height; t.el.style.height = "auto"; t.h = t.el.offsetHeight; t.el.style.height = prev; };

  function build(type) {
    const el = document.createElement("li");
    el.className = "ts-toast";
    el.dataset.type = type;
    el.innerHTML = `<span class="ts-ic" aria-hidden="true"><svg class="ts-ic-main" viewBox="0 0 20 20" width="20" height="20"></svg><svg class="ts-ic-spin" viewBox="0 0 20 20" width="20" height="20">${SPIN}</svg></span>
      <div class="ts-text"><p class="ts-t"></p><p class="ts-d"></p></div>
      <button type="button" class="ts-x" aria-label="Dismiss notification"><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button>
      <span class="ts-bar" aria-hidden="true"></span>`;
    return el;
  }
  function setContent(t, type, [title, desc]) {
    t.type = type;
    t.el.dataset.type = type;
    if (ICONS[type]) t.el.querySelector(".ts-ic-main").innerHTML = ICONS[type];
    t.el.querySelector(".ts-t").textContent = title;
    t.el.querySelector(".ts-d").textContent = desc;
  }

  function add(kind) {
    const type = kind === "promise" ? "loading" : kind;
    const t = { id: ++uid, el: build(type), h: 0, remaining: type === "loading" ? Infinity : DURATION, total: DURATION };
    setContent(t, type, COPY[type]);
    if (type === "loading") t.el.querySelector(".ts-ic-main").innerHTML = ICONS.success; // ready to morph in
    t.el.style.transform = "translateY(110%) scale(1)";
    t.el.style.opacity = "0";
    list.prepend(t.el);
    measure(t);
    t.el.style.height = t.h + "px";
    toasts.unshift(t);
    wire(t);
    while (toasts.length > MAX) dismiss(toasts[toasts.length - 1], "fade");
    void t.el.offsetWidth;
    layout();
    announce(`${COPY[type][0]}. ${COPY[type][1]}`, type === "error");
    if (kind === "promise") later(() => resolve(t), 2200);
    ensureLoop();
  }

  function resolve(t) {
    if (!toasts.includes(t)) return;
    setContent(t, "success", COPY.resolved);
    t.remaining = DURATION;
    measure(t); layout();
    announce(`${COPY.resolved[0]}. ${COPY.resolved[1]}`);
    ensureLoop();
  }

  function dismiss(t, how = "fade", dir = 1) {
    if (!toasts.includes(t)) return;
    const hadFocus = t.el.contains(document.activeElement);
    const idx = toasts.indexOf(t);
    toasts = toasts.filter((x) => x !== t);
    t.el.style.pointerEvents = "none";
    if (how === "swipe") { t.el.style.translate = `${dir * (t.el.offsetWidth + 60)}px 0`; t.el.style.opacity = "0"; }
    else { t.el.style.opacity = "0"; t.el.style.transform = `translateY(${t.y + 8}px) scale(${(t.s || 1) * 0.94})`; }
    later(() => t.el.remove(), reduced() ? 180 : 380);
    if (hadFocus) {
      const next = toasts[Math.min(idx, toasts.length - 1)];
      (next ? next.el.querySelector(".ts-x") : root.querySelector(".ts-btn")).focus({ preventScroll: true });
    }
    if (!toasts.length) { hovered = false; focused = false; }
    layout();
  }

  function wire(t) {
    const el = t.el;
    el.querySelector(".ts-x").addEventListener("click", () => dismiss(t));
    el.addEventListener("keydown", (e) => { if (e.key === "Escape" || e.key === "Delete") { e.preventDefault(); dismiss(t); } });
    let sw = null;
    el.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".ts-x") || (e.button !== undefined && e.button !== 0)) return;
      sw = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, last: e.clientX, t: performance.now(), v: 0, axis: null };
    });
    el.addEventListener("pointermove", (e) => {
      if (!sw || e.pointerId !== sw.id) return;
      const dx = e.clientX - sw.x0, dy = e.clientY - sw.y0;
      if (!sw.axis && Math.hypot(dx, dy) > 6) {
        sw.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        if (sw.axis === "x") { el.setPointerCapture?.(sw.id); el.classList.add("is-swiping"); t.swiping = true; }
      }
      if (sw.axis !== "x") return;
      const now = performance.now();
      sw.v = (e.clientX - sw.last) / Math.max(1, now - sw.t); sw.last = e.clientX; sw.t = now;
      sw.dx = dx < 0 ? dx * 0.6 : dx;
      el.style.translate = `${sw.dx}px 0`;
      el.style.opacity = String(Math.max(0.2, 1 - Math.abs(sw.dx) / (el.offsetWidth * 0.9)));
    });
    const end = (e) => {
      if (!sw || e.pointerId !== sw.id) return;
      const s = sw; sw = null;
      el.classList.remove("is-swiping"); t.swiping = false;
      try { el.releasePointerCapture(s.id); } catch {}
      if (s.axis !== "x") return;
      const v = performance.now() - s.t > 90 ? 0 : s.v;
      if (Math.abs(s.dx) > el.offsetWidth * 0.32 || Math.abs(v) > 0.45) dismiss(t, "swipe", Math.sign(s.dx || v) || 1);
      else { el.style.translate = "0px 0"; el.style.opacity = ""; }
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  /* timers: one rAF loop that pauses while expanded, swiping, hidden or offscreen */
  const frame = (now) => {
    const dt = Math.min(100, now - last); last = now;
    if (!visible) { raf = 0; return; }   // offscreen: sleep entirely; the observer below wakes the loop
    const paused = expanded() || document.hidden || !visible;
    toasts.forEach((t) => {
      if (!Number.isFinite(t.remaining)) return;
      if (!paused && !t.swiping) t.remaining -= dt;
      t.el.style.setProperty("--p", Math.max(0, t.remaining / t.total).toFixed(3));
      if (t.remaining <= 0) dismiss(t);
    });
    if (toasts.some((t) => Number.isFinite(t.remaining)) || toasts.some((t) => t.type === "loading")) raf = requestAnimationFrame(frame);
    else raf = 0;
  };
  function ensureLoop() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) ensureLoop(); });
  io.observe(host);

  on(list, "pointerenter", (e) => { if (e.pointerType !== "touch") { hovered = true; layout(); } });
  on(list, "pointerleave", () => { if (hovered) { hovered = false; layout(); } });
  on(list, "focusin", () => { if (!focused) { focused = true; layout(); } });
  on(list, "focusout", (e) => { if (!list.contains(e.relatedTarget)) { focused = false; layout(); } });
  root.querySelectorAll(".ts-btn").forEach((b) => on(b, "click", () => add(b.dataset.type)));

  // greet with one toast so the demo never looks empty
  later(() => add("success"), reduced() ? 0 : 450);

  return () => {
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout);
    offs.forEach((f) => f());
    list.innerHTML = "";
    toasts = [];
  };
}
