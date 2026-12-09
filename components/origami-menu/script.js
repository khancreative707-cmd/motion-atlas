// Folding Menu — the page is cut into hinged facets and folds like a map (accordion: valley, ridge, valley…).
// Kinematics are exact: each facet is a rigid plane hinged to the previous one, so creases never gap or overlap.
// The crease layout is chosen at grab time so one crease lands exactly under the finger.
import { spring, clamp, reduced } from "../../js/core.js";

const N = 5;                       // facets
const MAX = (84 * Math.PI) / 180;  // fully folded angle
const DEFAULT_CREASES = [0.21, 0.45, 0.68, 0.86];

/** One crease at g, the rest spread evenly above and below it. Returns N-1 crease fractions. */
export function creasesFor(g) {
  g = clamp(g, 0.16, 0.84);
  const rest = N - 2;
  const above = clamp(Math.round(rest * g), 0, rest), below = rest - above;
  const out = [];
  for (let k = 1; k <= above; k++) out.push((g * k) / (above + 1));
  out.push(g);
  for (let k = 1; k <= below; k++) out.push(g + ((1 - g) * k) / (below + 1));
  return out;
}

export default function mount(root) {
  const host = root.querySelector(".ma-origami-menu");
  if (!host) return () => {};
  const stage = host.querySelector(".om-stage"), sheet = host.querySelector(".om-sheet"), src = host.querySelector(".om-page");
  const menu = host.querySelector(".om-menu"), btn = host.querySelector(".om-toggle"), btnTxt = host.querySelector(".om-toggle-txt");
  const cast = host.querySelector(".om-cast"), foldOut = host.querySelector("[data-om-fold]"), creaseOut = host.querySelector("[data-om-crease]"), live = host.querySelector("[data-om-live]");
  const items = [...menu.querySelectorAll(".om-item")];
  const uid = "om-" + Math.random().toString(36).slice(2, 8);
  menu.id = uid; btn.setAttribute("aria-controls", uid);

  // cut the sheet: the original stays for screen readers, facets are inert visual copies
  src.classList.add("om-src");
  const panels = [];
  for (let i = 0; i < N; i++) {
    const el = document.createElement("div");
    el.className = "om-panel " + (i % 2 ? "is-odd" : "is-even");
    el.setAttribute("aria-hidden", "true");
    const face = document.createElement("div");
    face.className = "om-face";
    const copy = src.cloneNode(true);
    copy.classList.remove("om-src");
    copy.inert = true;
    copy.querySelectorAll("img").forEach((im) => { im.alt = ""; im.loading = "eager"; });
    face.append(copy);
    const shade = document.createElement("div");
    shade.className = "om-shade";
    el.append(face, shade);
    sheet.append(el);
    panels.push({ el, face });
  }

  let H = 0, creases = DEFAULT_CREASES.slice(), sizes = [], p = 0, open = false;
  const layout = () => {
    H = stage.clientHeight || 400;
    const cuts = [0, ...creases, 1];
    sizes = [];
    panels.forEach((P, i) => {
      const top = cuts[i] * H, h = (cuts[i + 1] - cuts[i]) * H;
      sizes.push(h);
      P.el.style.height = h + 0.6 + "px"; // hairline overlap hides sub-pixel seams
      P.face.style.height = H + "px";
      P.face.style.top = -top + "px";
    });
  };

  const render = (v) => {
    p = v;
    const a = v * MAX, c = Math.cos(a), s = Math.sin(a), shade = Math.min(1, Math.abs(s) * 1.15);
    let y = 0, z = 0;
    for (let i = 0; i < N; i++) {
      const P = panels[i], h = sizes[i], odd = i % 2;
      P.el.style.transform = `translate3d(0,${y.toFixed(2)}px,${z.toFixed(2)}px) rotateX(${(odd ? a : -a).toFixed(4)}rad)`;
      P.el.style.setProperty("--s", shade.toFixed(3));
      y += h * c;
      z += odd ? h * s : -h * s;
    }
    cast.style.transform = `translateY(${y.toFixed(1)}px)`;
    cast.style.opacity = clamp(v * 1.6, 0, 1).toFixed(3);
    // menu rows surface in order as the paper clears them
    const shown = reduced() ? (v > 0.5 ? 1 : 0) : null;
    items.forEach((it, i) => {
      const k = shown ?? clamp((v - 0.22 - i * 0.07) / 0.32, 0, 1);
      it.style.opacity = k.toFixed(3);
      it.style.transform = k >= 1 ? "" : `translateY(${((1 - k) * 18).toFixed(1)}px)`;
    });
    if (foldOut) foldOut.textContent = Math.round(clamp(v, 0, 1) * 84) + "°";
  };

  const setOpen = (o, announce = true) => {
    open = o;
    btn.setAttribute("aria-expanded", String(o));
    btnTxt.textContent = o ? "Close" : "Menu";
    menu.inert = !o;
    host.classList.toggle("is-open", o);
    if (announce && live) live.textContent = o ? "Menu open" : "Menu closed";
  };

  const sp = spring(0, { stiffness: 190, damping: 21, onUpdate: render });
  const go = (o, velocity) => { setOpen(o); sp.set(o ? 1 : 0, velocity !== undefined ? { velocity } : undefined); };
  const showCreases = () => { if (creaseOut) creaseOut.textContent = creases.map((c) => Math.round(c * 100)).join(" · ") + "%"; };

  layout(); showCreases(); render(0); setOpen(false, false);

  // ---- drag to fold / unfold -------------------------------------------------
  let drag = null, touched = false;
  const onDown = (e) => {
    if (e.button !== undefined && e.button > 0) return;
    const r = stage.getBoundingClientRect();
    const y = e.clientY - r.top;
    // closed: only the page itself folds; open: drag anywhere (bundle or menu) to pull it back
    if (!open && p < 0.02) {
      creases = creasesFor(y / H);
      layout(); showCreases(); render(p);
    }
    touched = true;
    drag = { id: e.pointerId, y0: e.clientY, p0: p, last: e.clientY, t: performance.now(), v: 0, moved: false };
    sp.stop();
  };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = drag.y0 - e.clientY;
    if (!drag.moved && Math.abs(dy) < 6) return;
    if (!drag.moved) { drag.moved = true; host.classList.add("is-dragging"); try { stage.setPointerCapture(e.pointerId); } catch {} }
    let v = drag.p0 + dy / (H * 0.78);
    if (v > 1) v = 1 + (v - 1) * 0.18;
    if (v < 0) v = v * 0.18;
    const now = performance.now(), dt = Math.max(1, now - drag.t);
    drag.v = 0.7 * drag.v + 0.3 * (((drag.last - e.clientY) / (H * 0.78)) / (dt / 1000));
    drag.last = e.clientY; drag.t = now;
    sp.jump(v);
  };
  const onUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    host.classList.remove("is-dragging");
    if (!d.moved) { if (open && e.target.closest(".om-sheet")) go(false); return; } // a tap on the bundle unfolds
    const target = d.v > 1.2 ? true : d.v < -1.2 ? false : p > 0.5;
    go(target, clamp(d.v, -6, 6));
  };
  const onClickCapture = (e) => { if (host.classList.contains("is-dragging")) { e.preventDefault(); e.stopPropagation(); } };

  const onBtn = () => { touched = true; if (!open && p < 0.02) { creases = DEFAULT_CREASES.slice(); layout(); showCreases(); } go(!open); };
  const onLink = (e) => {
    const a = e.target.closest(".om-item a");
    if (!a) return;
    e.preventDefault();
    const name = a.querySelector(".om-w").textContent;
    if (live) live.textContent = "Opened " + name;
    if (creaseOut) creaseOut.textContent = "→ " + name.toLowerCase();
    go(false);
    btn.focus({ preventScroll: true });
  };
  const onKey = (e) => { if (e.key === "Escape" && open) { go(false); btn.focus({ preventScroll: true }); } };

  stage.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  stage.addEventListener("click", onClickCapture, true);
  menu.addEventListener("click", onLink);
  btn.addEventListener("click", onBtn);
  host.addEventListener("keydown", onKey);
  const noDrag = (e) => e.preventDefault();
  stage.addEventListener("dragstart", noDrag);

  const ro = new ResizeObserver(() => { const h = stage.clientHeight; if (h && Math.abs(h - H) > 1) { layout(); render(p); } });
  ro.observe(stage);

  // a one-time peek so people discover the paper is foldable
  const timers = [];
  const io = new IntersectionObserver(([en]) => {
    if (!en.isIntersecting) return;
    io.disconnect();
    if (reduced()) return;
    timers.push(setTimeout(() => { if (!touched) sp.set(0.34); }, 650));
    timers.push(setTimeout(() => { if (!touched) sp.set(0); }, 1500));
  });
  io.observe(host);

  return () => {
    sp.stop(); io.disconnect(); ro.disconnect(); timers.forEach(clearTimeout);
    stage.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    stage.removeEventListener("click", onClickCapture, true);
    stage.removeEventListener("dragstart", noDrag);
    menu.removeEventListener("click", onLink);
    btn.removeEventListener("click", onBtn);
    host.removeEventListener("keydown", onKey);
    panels.forEach((P) => P.el.remove());
    src.classList.remove("om-src");
    items.forEach((it) => { it.style.opacity = ""; it.style.transform = ""; });
    menu.inert = false;
  };
}
