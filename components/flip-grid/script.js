import { reduced } from "../../js/core.js";

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

export default function mount(root) {
  const demo = root.querySelector(".ma-flip-grid");
  if (!demo) return () => {};
  const grid = demo.querySelector(".mfg-grid");
  const chips = [...demo.querySelectorAll(".mfg-chip")];
  const cards = [...demo.querySelectorAll(".mfg-card")];
  const detail = demo.querySelector(".mfg-detail");
  const dArt = detail.querySelector(".mfg-d-art");
  const dBody = detail.querySelector(".mfg-d-body");
  const closeBtn = detail.querySelector(".mfg-close");
  const dur = parseFloat(demo.dataset.duration || 560);
  const anims = new Set();
  let openCard = null, busy = false;
  const track = (a) => { anims.add(a); a.finished.catch(() => {}).finally(() => anims.delete(a)); return a; };

  // ---------- filter with FLIP ----------
  const filter = (key) => {
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.filter === key)));
    const rm = reduced();
    const gridRect = grid.getBoundingClientRect();
    const first = new Map(cards.filter((c) => !c.hidden).map((c) => [c, c.getBoundingClientRect()]));
    anims.forEach((a) => a.cancel());
    cards.forEach((c) => { c.hidden = !(key === "all" || c.dataset.cat === key); });
    if (rm) return;
    for (const c of cards) {
      const f = first.get(c);
      if (!c.hidden && f) { // moved
        const l = c.getBoundingClientRect();
        const dx = f.left - l.left, dy = f.top - l.top, sx = f.width / l.width, sy = f.height / l.height;
        if (Math.abs(dx) + Math.abs(dy) > 0.5 || Math.abs(sx - 1) > 0.01)
          track(c.animate([{ transformOrigin: "0 0", transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transformOrigin: "0 0", transform: "none" }], { duration: dur, easing: EASE }));
      } else if (!c.hidden && !f) { // entering
        track(c.animate([{ opacity: 0, transform: "scale(.85)", filter: "blur(6px)" }, { opacity: 1, transform: "none", filter: "blur(0)" }], { duration: dur, delay: 90, easing: EASE, fill: "backwards" }));
      } else if (c.hidden && f) { // leaving: ghost it at its old spot
        const ghost = c.cloneNode(true);
        ghost.hidden = false; ghost.removeAttribute("data-cat"); ghost.tabIndex = -1; ghost.setAttribute("aria-hidden", "true");
        Object.assign(ghost.style, { position: "absolute", margin: 0, left: f.left - gridRect.left + "px", top: f.top - gridRect.top + "px", width: f.width + "px", height: f.height + "px", pointerEvents: "none", zIndex: 0 });
        grid.appendChild(ghost);
        const a = track(ghost.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.85)", filter: "blur(4px)" }], { duration: dur * 0.5, easing: EASE, fill: "forwards" }));
        const kill = () => ghost.remove(); a.finished.then(kill, kill);
      }
    }
  };

  // ---------- expand / collapse with FLIP ----------
  const flipBetween = (fromRect, toEl, reverse) => {
    const to = toEl.getBoundingClientRect();
    const dx = fromRect.left - to.left, dy = fromRect.top - to.top, sx = fromRect.width / to.width, sy = fromRect.height / to.height;
    const kf = [{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, borderRadius: `${22 / sx}px / ${22 / sy}px` }, { transform: "none", borderRadius: "24px" }];
    return track(toEl.animate(reverse ? kf.reverse() : kf, { duration: dur, easing: EASE, fill: reverse ? "forwards" : "none" }));
  };
  const open = (card) => {
    if (busy || openCard) return;
    openCard = card;
    const art = card.querySelector(".mfg-art");
    const from = art.getBoundingClientRect();
    detail.style.setProperty("--img", card.style.getPropertyValue("--img"));
    detail.style.setProperty("--img-lg", card.style.getPropertyValue("--img-lg"));
    detail.querySelector(".mfg-d-title").textContent = card.querySelector("b").textContent;
    detail.querySelector(".mfg-d-cat").textContent = card.querySelector("small").textContent;
    detail.querySelector(".mfg-d-desc").textContent = card.dataset.desc || "";
    detail.hidden = false;
    closeBtn.focus({ preventScroll: true });
    if (reduced()) return;
    busy = true;
    card.classList.add("is-source");
    track(detail.animate([{ backgroundColor: "transparent" }, {}], { duration: dur * 0.6, easing: EASE }));
    track(dBody.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: dur, delay: dur * 0.25, easing: EASE, fill: "backwards" }));
    track(closeBtn.animate([{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "none" }], { duration: dur * 0.6, delay: dur * 0.3, easing: EASE, fill: "backwards" }));
    flipBetween(from, dArt, false).finished.catch(() => {}).finally(() => { busy = false; card.classList.remove("is-source"); });
  };
  const close = () => {
    if (!openCard || busy) return;
    const card = openCard; openCard = null;
    const done = () => { detail.hidden = true; card.classList.remove("is-source"); [dArt, dBody, closeBtn, detail].forEach((el) => el.getAnimations().forEach((a) => a.cancel())); busy = false; card.focus({ preventScroll: true }); };
    if (reduced()) { done(); return; }
    busy = true;
    card.classList.add("is-source");
    const to = card.querySelector(".mfg-art").getBoundingClientRect();
    track(dBody.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(10px)" }], { duration: dur * 0.3, easing: EASE, fill: "forwards" }));
    track(closeBtn.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur * 0.2, fill: "forwards" }));
    track(detail.animate([{}, { backgroundColor: "transparent" }], { duration: dur * 0.7, easing: EASE, fill: "forwards" }));
    flipBetween(to, dArt, true).finished.then(done, done);
  };

  const onChip = (e) => { const c = e.target.closest(".mfg-chip"); if (c && !openCard) filter(c.dataset.filter); };
  const onCard = (e) => { const c = e.target.closest(".mfg-card"); if (c && !c.hidden && grid.contains(c) && c.dataset.cat) open(c); };
  const onKey = (e) => { if (e.key === "Escape" && openCard) { e.stopPropagation(); close(); } };
  demo.querySelector(".mfg-chips").addEventListener("click", onChip);
  grid.addEventListener("click", onCard);
  closeBtn.addEventListener("click", close);
  demo.addEventListener("keydown", onKey);

  return () => {
    demo.querySelector(".mfg-chips").removeEventListener("click", onChip);
    grid.removeEventListener("click", onCard);
    closeBtn.removeEventListener("click", close);
    demo.removeEventListener("keydown", onKey);
    anims.forEach((a) => a.cancel());
    grid.querySelectorAll(".mfg-card:not([data-cat])").forEach((g) => g.remove());
    cards.forEach((c) => { c.hidden = false; c.classList.remove("is-source"); });
    detail.hidden = true;
  };
}
