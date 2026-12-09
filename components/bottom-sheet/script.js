import { spring, clamp } from "../../js/core.js";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])';
const SNAPS = [
  { name: "peek", label: "peek height", f: 0.3 },
  { name: "half", label: "half height", f: 0.56 },
  { name: "full", label: "full height", f: 1 },
];

function trap(e, el) {
  const f = [...el.querySelectorAll(FOCUSABLE)].filter((n) => n.getClientRects().length);
  if (!f.length) return;
  const i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && (i === f.length - 1 || i === -1)) { e.preventDefault(); f[0].focus(); }
}

/** pointer tracker that reports position deltas and a smoothed velocity in px/ms */
function tracker(axis) {
  let s = null;
  return {
    start(e) { const p = axis === "y" ? e.clientY : e.clientX; s = { p0: p, last: p, t: performance.now(), v: 0 }; },
    move(e) {
      const p = axis === "y" ? e.clientY : e.clientX, now = performance.now(), dt = Math.max(1, now - s.t);
      s.v = 0.7 * ((p - s.last) / dt) + 0.3 * s.v; s.last = p; s.t = now;
      return p - s.p0;
    },
    velocity() { return performance.now() - s.t > 90 ? 0 : s.v; },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-bottom-sheet") || root;
  const app = root.querySelector(".bs-app");
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  let returnTo = null;

  const opened = (layer) => { app.inert = true; layer.hidden = false; };
  const closed = (layer) => {
    layer.hidden = true;
    if (!root.querySelector(".bs-layer:not([hidden])")) app.inert = false;
    if (returnTo && root.contains(returnTo)) returnTo.focus({ preventScroll: true });
  };

  /* ---------------- bottom sheet ---------------- */
  const sLayer = root.querySelector(".bs-sheet-layer");
  const sheet = root.querySelector(".bs-sheet");
  const sScrim = sLayer.querySelector(".bs-scrim");
  const drag = root.querySelector(".bs-drag");
  const handle = root.querySelector(".bs-handle");
  let snap = 1, sheetOpen = false, sheetClosing = false;
  const fullH = () => sheet.offsetHeight;
  const hostH = () => host.clientHeight;
  const yFor = (i) => fullH() - Math.min(fullH(), SNAPS[i].f * (hostH() - 20)); // translateY for a snap index
  const renderSheet = (y) => {
    const H = fullH();
    sheet.style.transform = `translateY(${y.toFixed(1)}px)`;
    const visible = H - y;
    sScrim.style.opacity = clamp(visible / (SNAPS[1].f * hostH()), 0, 1).toFixed(3);
  };
  const sy = spring(0, {
    stiffness: 300, damping: 32, precision: 0.3, onUpdate: renderSheet,
    onRest: () => { if (sheetClosing) { sheetClosing = false; sheetOpen = false; closed(sLayer); } },
  });
  const setSnap = (i, velocity) => {
    snap = clamp(i, 0, SNAPS.length - 1);
    handle.setAttribute("aria-label", `Resize sheet, ${SNAPS[snap].label}. Press to expand, arrow keys to resize.`);
    sy.set(yFor(snap), velocity !== undefined ? { velocity } : undefined);
  };
  const openSheet = (from) => {
    if (sheetOpen) return;
    returnTo = from; sheetOpen = true; sheetClosing = false;
    opened(sLayer);
    sy.jump(fullH());
    setSnap(1);
    handle.focus({ preventScroll: true });
  };
  const closeSheet = (velocity) => {
    if (!sheetOpen || sheetClosing) return;
    sheetClosing = true;
    sy.set(fullH() + 10, velocity !== undefined ? { velocity } : undefined);
  };

  const st = tracker("y");
  let sDrag = null;
  on(drag, "pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest(".bs-close")) return;
    sy.stop(); st.start(e);
    sDrag = { id: e.pointerId, y0: sy.value, moved: false, onHandle: !!e.target.closest(".bs-handle") };
    drag.setPointerCapture?.(e.pointerId);
  });
  on(drag, "pointermove", (e) => {
    if (!sDrag || e.pointerId !== sDrag.id) return;
    const d = st.move(e);
    if (Math.abs(d) > 4) { sDrag.moved = true; drag.classList.add("is-dragging"); }
    let y = sDrag.y0 + d;
    const minY = yFor(2);
    if (y < minY) y = minY - Math.sqrt(minY - y) * 4; // rubber band above full
    sy.jump(y);
  });
  const sRelease = (e) => {
    if (!sDrag || e.pointerId !== sDrag.id) return;
    const { moved, onHandle } = sDrag; sDrag = null;
    drag.classList.remove("is-dragging");
    try { drag.releasePointerCapture(e.pointerId); } catch {}
    if (!moved) { if (onHandle) setSnap((snap + 1) % SNAPS.length); else setSnap(snap); return; }
    const v = st.velocity() * 1000; // px/s, + is down
    const projected = sy.value + v * 0.16;
    const visible = fullH() - projected;
    if (v > 1100 || visible < SNAPS[0].f * hostH() * 0.55) { closeSheet(v); return; }
    let best = 0, bd = Infinity;
    SNAPS.forEach((_, i) => { const dd = Math.abs(yFor(i) - projected); if (dd < bd) { bd = dd; best = i; } });
    setSnap(best, v);
  };
  on(drag, "pointerup", sRelease);
  on(drag, "pointercancel", sRelease);
  on(handle, "keydown", (e) => {
    if (e.key === "ArrowUp") { e.preventDefault(); setSnap(snap + 1); }
    else if (e.key === "ArrowDown") { e.preventDefault(); if (snap === 0) closeSheet(); else setSnap(snap - 1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSnap((snap + 1) % SNAPS.length); }
  });
  on(sLayer, "keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); closeSheet(); } else if (e.key === "Tab") trap(e, sheet); });
  on(sLayer, "click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });
  const openSheetBtn = root.querySelector(".bs-open-sheet");
  on(openSheetBtn, "click", () => openSheet(openSheetBtn));

  /* ---------------- left drawer ---------------- */
  const dLayer = root.querySelector(".bs-drawer-layer");
  const drawer = root.querySelector(".bs-drawer");
  const dScrim = dLayer.querySelector(".bs-scrim");
  let drawerOpen = false, drawerClosing = false, navTimer = 0;
  const dw = () => drawer.offsetWidth;
  const renderDrawer = (x) => {
    drawer.style.transform = `translateX(${x.toFixed(1)}px)`;
    dScrim.style.opacity = clamp(1 + x / dw(), 0, 1).toFixed(3);
  };
  const dx = spring(0, {
    stiffness: 340, damping: 34, precision: 0.3, onUpdate: renderDrawer,
    onRest: () => { if (drawerClosing) { drawerClosing = false; drawerOpen = false; closed(dLayer); } },
  });
  const openDrawer = (from) => {
    if (drawerOpen) return;
    returnTo = from; drawerOpen = true; drawerClosing = false;
    opened(dLayer);
    dx.jump(-dw() - 20);
    dx.set(0);
    (drawer.querySelector('[aria-current="page"]') || drawer.querySelector(FOCUSABLE)).focus({ preventScroll: true });
  };
  const closeDrawer = (velocity) => {
    if (!drawerOpen || drawerClosing) return;
    drawerClosing = true;
    dx.set(-dw() - 20, velocity !== undefined ? { velocity } : undefined);
  };
  const dt = tracker("x");
  let dDrag = null;
  on(drawer, "pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    dx.stop(); dt.start(e);
    dDrag = { id: e.pointerId, x0: dx.value, y0: e.clientY, cx: e.clientX, axis: null };
  });
  on(drawer, "pointermove", (e) => {
    if (!dDrag || e.pointerId !== dDrag.id) return;
    const d = dt.move(e);
    if (!dDrag.axis && Math.hypot(e.clientX - dDrag.cx, e.clientY - dDrag.y0) > 8) {
      dDrag.axis = Math.abs(e.clientX - dDrag.cx) > Math.abs(e.clientY - dDrag.y0) ? "x" : "y";
      if (dDrag.axis === "x") { drawer.setPointerCapture?.(e.pointerId); drawer.classList.add("is-dragging"); }
    }
    if (dDrag.axis !== "x") return;
    let x = dDrag.x0 + d;
    if (x > 0) x = Math.sqrt(x) * 3; // resist dragging further open
    dx.jump(x);
  });
  const dRelease = (e) => {
    if (!dDrag || e.pointerId !== dDrag.id) return;
    const axis = dDrag.axis; dDrag = null;
    drawer.classList.remove("is-dragging");
    try { drawer.releasePointerCapture(e.pointerId); } catch {}
    if (axis !== "x") { if (dx.value !== 0) dx.set(0); return; }
    const v = dt.velocity() * 1000;
    if (v < -700 || dx.value < -dw() * 0.4) closeDrawer(v); else dx.set(0, { velocity: v });
  };
  on(drawer, "pointerup", dRelease);
  on(drawer, "pointercancel", dRelease);
  on(dLayer, "keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); closeDrawer(); } else if (e.key === "Tab") trap(e, drawer); });
  on(dLayer, "click", (e) => {
    if (e.target.closest("[data-close]")) { closeDrawer(); return; }
    const a = e.target.closest(".bs-nav-a");
    if (a) {
      e.preventDefault();
      drawer.querySelectorAll(".bs-nav-a").forEach((n) => n.removeAttribute("aria-current"));
      a.setAttribute("aria-current", "page");
      clearTimeout(navTimer); navTimer = setTimeout(() => closeDrawer(), 140);
    }
  });
  const openDrawerBtn = root.querySelector(".bs-open-drawer");
  on(openDrawerBtn, "click", () => openDrawer(openDrawerBtn));

  return () => {
    sy.stop(); dx.stop(); clearTimeout(navTimer);
    offs.forEach((f) => f());
    sLayer.hidden = true; dLayer.hidden = true; app.inert = false;
  };
}
