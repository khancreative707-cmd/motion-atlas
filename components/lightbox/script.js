import { reduced, springToLinear, springs, clamp } from "../../js/core.js";

const FOCUSABLE = 'button:not([disabled]),[href],input,select,textarea,[tabindex]:not([tabindex="-1"])';

export default function mount(root) {
  const grid = root.querySelector(".lb-grid");
  const thumbs = [...root.querySelectorAll(".lb-thumb")];
  const layer = root.querySelector(".lb-layer");
  const scrim = root.querySelector(".lb-scrim");
  const dialog = root.querySelector(".lb-dialog");
  const fig = root.querySelector(".lb-figure");
  const img = root.querySelector(".lb-img");
  const chrome = root.querySelector(".lb-chrome");
  const closeBtn = root.querySelector(".lb-close");
  const prevBtn = root.querySelector(".lb-prev");
  const nextBtn = root.querySelector(".lb-next");
  const capT = root.querySelector(".lb-cap-title");
  const capS = root.querySelector(".lb-cap-sub");
  const count = root.querySelector(".lb-count");
  const n = thumbs.length;
  const SP = springToLinear(springs.snappy, 48);
  const SOFT = springToLinear({ stiffness: 260, damping: 26, mass: 1 }, 48);
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let index = 0, open = false, busy = false, box = null;
  const rm = () => reduced();

  const place = () => {
    const W = layer.clientWidth, H = layer.clientHeight, narrow = W < 600;
    const padX = narrow ? 14 : 76, padTop = 56, padBottom = narrow ? 70 : 56;
    const availW = W - padX * 2, availH = H - padTop - padBottom;
    const w = Math.max(120, Math.min(availW, (availH * 4) / 3)), h = (w * 3) / 4;
    box = { left: (W - w) / 2, top: padTop + (availH - h) / 2, w, h };
    Object.assign(fig.style, { left: box.left + "px", top: box.top + "px", width: w + "px", height: h + "px" });
  };
  const thumbTransform = (i) => {
    const L = layer.getBoundingClientRect(), t = thumbs[i].getBoundingClientRect();
    const s = t.width / box.w;
    return { t: `translate(${t.left - L.left - box.left}px, ${t.top - L.top - box.top}px) scale(${s})`, r: `${16 / s}px` };
  };
  const setCaption = () => {
    const t = thumbs[index];
    capT.textContent = t.dataset.title; capS.textContent = t.dataset.sub;
    count.textContent = `${String(index + 1).padStart(3, "0")} / ${String(n).padStart(3, "0")}`;
    img.className = `lb-img lb-art lb-art-${index}`;
  };
  const fadeScrim = (to, dur = 320) => {
    const from = getComputedStyle(scrim).opacity;
    scrim.animate([{ opacity: from }, { opacity: to }], { duration: rm() ? 1 : dur, easing: "cubic-bezier(0.16,1,0.3,1)", fill: "forwards" });
  };

  function openAt(i) {
    if (open || busy) return;
    open = true; index = i;
    setCaption();
    layer.hidden = false;
    grid.inert = true;
    place();
    thumbs[i].classList.add("is-hidden");
    fadeScrim(1);
    if (!rm()) {
      const { t, r } = thumbTransform(i);
      fig.animate([{ transform: t, borderRadius: r }, { transform: "none", borderRadius: "16px" }], { duration: SP.duration, easing: SP.easing });
    }
    setTimeout(() => open && chrome.classList.add("is-on"), rm() ? 0 : 160);
    closeBtn.focus({ preventScroll: true });
    window.addEventListener("resize", place);
  }

  function close(fromTransform = "none") {
    if (!open || busy) return;
    busy = true;
    chrome.classList.remove("is-on");
    fadeScrim(0, 280);
    const done = () => {
      thumbs.forEach((t) => t.classList.remove("is-hidden"));
      layer.hidden = true; grid.inert = false; open = false; busy = false;
      fig.style.transform = ""; fig.getAnimations().forEach((a) => a.cancel()); scrim.getAnimations().forEach((a) => a.cancel());
      thumbs[index].focus({ preventScroll: true });
    };
    window.removeEventListener("resize", place);
    if (rm()) return done();
    thumbs[index].classList.add("is-hidden");
    thumbs.forEach((t, k) => k !== index && t.classList.remove("is-hidden"));
    const { t, r } = thumbTransform(index);
    const a = fig.animate([{ transform: fromTransform, borderRadius: "16px", opacity: 1 }, { transform: t, borderRadius: r, opacity: 1 }], { duration: SOFT.duration * 0.8, easing: SOFT.easing, fill: "forwards" });
    a.onfinish = done;
  }

  function nav(dir, fromX = 0) {
    if (!open || busy) return;
    busy = true;
    const finish = () => { busy = false; };
    index = (index + dir + n) % n;
    if (rm()) { setCaption(); fig.style.transform = ""; return finish(); }
    const out = fig.animate([{ transform: `translateX(${fromX}px)`, opacity: 1 }, { transform: `translateX(${fromX - dir * 70}px)`, opacity: 0 }], { duration: 140, easing: "cubic-bezier(0.7,0,0.84,0)", fill: "forwards" });
    out.onfinish = () => {
      setCaption();
      fig.style.transform = "";
      out.cancel();
      const a = fig.animate([{ transform: `translateX(${dir * 70}px) scale(0.98)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: SP.duration, easing: SP.easing });
      a.onfinish = finish;
    };
  }

  /* gestures: horizontal swipe = prev/next, drag down = dismiss */
  let g = null;
  on(fig, "pointerdown", (e) => {
    if (busy || (e.button !== undefined && e.button !== 0)) return;
    g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, axis: null, dx: 0, dy: 0, lx: e.clientX, ly: e.clientY, t: performance.now(), vx: 0, vy: 0 };
    fig.setPointerCapture?.(e.pointerId);
  });
  on(fig, "pointermove", (e) => {
    if (!g || e.pointerId !== g.id) return;
    g.dx = e.clientX - g.x0; g.dy = e.clientY - g.y0;
    const now = performance.now(), dt = Math.max(1, now - g.t);
    g.vx = (e.clientX - g.lx) / dt; g.vy = (e.clientY - g.ly) / dt; g.lx = e.clientX; g.ly = e.clientY; g.t = now;
    if (!g.axis && Math.hypot(g.dx, g.dy) > 8) { g.axis = Math.abs(g.dx) > Math.abs(g.dy) ? "x" : "y"; fig.classList.add("is-dragging"); }
    if (g.axis === "x") fig.style.transform = `translateX(${g.dx}px)`;
    else if (g.axis === "y") {
      const dy = Math.max(0, g.dy) + Math.min(0, g.dy) * 0.2;
      fig.style.transform = `translateY(${dy}px) scale(${1 - clamp(dy / 1400, 0, 0.25)})`;
      scrim.getAnimations().forEach((a) => a.cancel());
      scrim.style.opacity = String(1 - clamp(dy / 420, 0, 0.8));
    }
  });
  const release = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const d = g; g = null;
    fig.classList.remove("is-dragging");
    try { fig.releasePointerCapture(d.id); } catch {}
    const cur = fig.style.transform || "none";
    if (d.axis === "x" && (Math.abs(d.dx) > box.w * 0.18 || Math.abs(d.vx) > 0.5)) { nav(d.dx < 0 ? 1 : -1, d.dx); return; }
    if (d.axis === "y" && (d.dy > 110 || d.vy > 0.6)) { scrim.style.opacity = ""; close(cur); return; }
    if (d.axis) {
      fig.style.transform = "";
      fig.animate([{ transform: cur }, { transform: "none" }], { duration: SP.duration, easing: SP.easing });
      scrim.style.opacity = ""; fadeScrim(1, 200);
    }
  };
  on(fig, "pointerup", release);
  on(fig, "pointercancel", release);

  on(dialog, "keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); nav(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); nav(-1); }
    else if (e.key === "Tab") {
      const f = [...dialog.querySelectorAll(FOCUSABLE)];
      const a = document.activeElement;
      if (e.shiftKey && (a === f[0] || a === dialog)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  thumbs.forEach((t, i) => on(t, "click", () => openAt(i)));
  on(closeBtn, "click", () => close());
  on(dialog, "click", (e) => { if (e.target === dialog) close(); });
  on(prevBtn, "click", () => nav(-1));
  on(nextBtn, "click", () => nav(1));

  return () => {
    offs.forEach((f) => f());
    window.removeEventListener("resize", place);
    fig.getAnimations().forEach((a) => a.cancel());
    scrim.getAnimations().forEach((a) => a.cancel());
    layer.hidden = true; grid.inert = false;
    thumbs.forEach((t) => t.classList.remove("is-hidden"));
  };
}
