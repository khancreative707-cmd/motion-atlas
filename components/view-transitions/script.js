import { reduced } from "../../js/core.js";

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

export default function mount(root) {
  const demo = root.querySelector(".ma-view-transitions");
  if (!demo) return () => {};
  const list = demo.querySelector(".mvt-list");
  const detail = demo.querySelector(".mvt-detail");
  const dCover = detail.querySelector(".mvt-d-cover");
  const dTitle = detail.querySelector(".mvt-d-title");
  const dArtist = detail.querySelector(".mvt-d-artist");
  const back = detail.querySelector(".mvt-back");
  const mode = detail.querySelector(".mvt-mode");
  const dur = parseFloat(demo.dataset.duration || 520);
  const uid = Math.random().toString(36).slice(2, 8);
  const N = { cover: `mvt-cover-${uid}`, title: `mvt-title-${uid}`, root: `mvt-root-${uid}` };
  const hasVT = typeof document.startViewTransition === "function";
  if (mode) mode.textContent = hasVT ? "startViewTransition()" : "FLIP fallback";
  let current = null, transition = null, busy = false;
  const anims = new Set();

  const name = (el, n) => { if (el) el.style.viewTransitionName = n || ""; };
  const clearNames = () => { demo.querySelectorAll(".mvt-cover, .mvt-title").forEach((el) => name(el)); name(demo); };
  const fill = (tile) => {
    demo.style.setProperty("--a", tile.style.getPropertyValue("--a"));
    demo.style.setProperty("--b", tile.style.getPropertyValue("--b"));
    dCover.innerHTML = tile.querySelector(".mvt-cover").innerHTML;
    dTitle.textContent = tile.querySelector(".mvt-title").textContent;
    dArtist.textContent = tile.dataset.artist;
  };
  const swap = (toDetail) => { list.hidden = toDetail; detail.hidden = !toDetail; };
  const parts = (tile) => [tile.querySelector(".mvt-cover"), tile.querySelector(".mvt-title")];

  const tune = () => {
    // retime only this instance's pseudo-element animations
    document.getAnimations().forEach((a) => {
      const pe = a.effect && a.effect.pseudoElement;
      if (pe && pe.includes(uid)) { a.effect.updateTiming({ duration: dur, easing: EASE }); }
    });
  };

  const runVT = (update, from, to) => {
    name(demo, N.root);
    name(from[0], N.cover); name(from[1], N.title);
    transition = document.startViewTransition(() => {
      name(from[0]); name(from[1]);
      update();
      name(to[0], N.cover); name(to[1], N.title);
    });
    const t = transition;
    t.ready.then(tune).catch(() => {});
    t.updateCallbackDone.catch(() => {});
    return t.finished.catch(() => {}).finally(() => { if (transition === t) transition = null; clearNames(); });
  };

  const runFLIP = (update, from, to, extra) => {
    const r0 = from.map((el) => el.getBoundingClientRect());
    update();
    to.forEach((el, i) => {
      const r1 = el.getBoundingClientRect();
      const dx = r0[i].left - r1.left, dy = r0[i].top - r1.top, sx = r0[i].width / r1.width, sy = r0[i].height / r1.height;
      const a = el.animate([{ transformOrigin: "0 0", transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${i === 1 ? sx : sy})` }, { transformOrigin: "0 0", transform: "none" }], { duration: dur, easing: EASE });
      anims.add(a); a.finished.catch(() => {}).finally(() => anims.delete(a));
    });
    if (extra) { const a = extra.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur * 0.6, easing: EASE }); anims.add(a); a.finished.catch(() => {}).finally(() => anims.delete(a)); }
    return new Promise((r) => setTimeout(r, dur));
  };

  const go = (update, from, to, extra) => {
    if (reduced()) { update(); return Promise.resolve(); }
    return hasVT ? runVT(update, from, to) : runFLIP(update, from, to, extra);
  };

  const open = (tile) => {
    if (busy || current) return;
    busy = true; current = tile;
    go(() => { fill(tile); swap(true); }, parts(tile), [dCover, dTitle], detail).finally(() => { busy = false; });
    back.focus({ preventScroll: true });
  };
  const close = () => {
    if (busy || !current) return;
    busy = true;
    const tile = current; current = null;
    go(() => swap(false), [dCover, dTitle], parts(tile), list).finally(() => { busy = false; });
    tile.focus({ preventScroll: true });
  };

  const onList = (e) => { const t = e.target.closest(".mvt-tile"); if (t) open(t); };
  const onKey = (e) => { if (e.key === "Escape" && current) { e.stopPropagation(); close(); } };
  list.addEventListener("click", onList);
  back.addEventListener("click", close);
  demo.addEventListener("keydown", onKey);

  return () => {
    list.removeEventListener("click", onList);
    back.removeEventListener("click", close);
    demo.removeEventListener("keydown", onKey);
    if (transition) { try { transition.skipTransition(); } catch {} transition = null; }
    anims.forEach((a) => a.cancel());
    clearNames(); swap(false); current = null;
  };
}
