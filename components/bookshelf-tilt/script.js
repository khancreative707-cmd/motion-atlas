import { clamp, reduced } from "../../js/core.js";

// Bookshelf Tilt — each book is a rigid block on the plank. Pulling book k: a finger lift y (spring) then the book
// leaves the row toward you (presence p: 1 in the slot → 0 gone, spring). As the slot empties, neighbours lose support
// and tip into the gap about their bottom corner nearest it: φ_max = asin(share·w_k / h_j), share split between sides,
// decaying outward (each rests on the one before). Lean = under-damped spring toward φ_max·open, gated so the lean
// travels outward; the slot's presence is a hard wall (φ ≤ φ_max·(1−p)), so a returning book shoulders them upright.

const img = (n) => new URL(`../../assets/img/${n}-sm.webp`, import.meta.url).href;
const BOOKS = [
  { id: "dunes", t: "Dunes", a: "R. Okafor", w: 30, h: 160, c: "#2f2d27", tc: "#e9e5d8", img: img("dunes"), b: "a field guide to sand that moves when you're not looking. mostly about patience." },
  { id: "hall", t: "The Long Hall", a: "M. Ibsen", w: 42, h: 182, c: "#d9d4c4", tc: "#171714", img: img("hall"), b: "concrete, light shafts and one small figure. an architecture book that's secretly about loneliness." },
  { id: "forest", t: "Pines at Dawn", a: "A. Sato", w: 34, h: 150, c: "#3b4a36", tc: "#e9e5d8", img: img("forest"), b: "a year of mornings in the same wood, written down before the coffee." },
  { id: "silk", t: "Silk", a: "L. Moreau", w: 26, h: 172, c: "#5a4a3c", tc: "#efe7d6", img: img("silk"), b: "short, dense, entirely too beautiful. read it in one sitting or not at all." },
  { id: "stars", t: "Night Ridge", a: "J. Varga", w: 38, h: 166, c: "#1f2430", tc: "#dfe4ee", img: img("stars"), b: "a stargazer's notebook from a ridge with no signal. the footnotes are constellations." },
  { id: "glass", t: "Frosted", a: "K. Lund", w: 30, h: 144, c: "#d0ff41", tc: "#171714", img: img("glass"), b: "on translucency: shower doors, office partitions, and the people behind them." },
  { id: "ocean", t: "Tide Tables", a: "P. Nwosu", w: 44, h: 176, c: "#2c3a40", tc: "#e2ecee", img: img("ocean"), b: "half almanac, half love letter to the sea. accurate to the minute until 2031." },
  { id: "chrome", t: "Liquid Chrome", a: "D. Reyes", w: 28, h: 156, c: "#8c8a80", tc: "#171714", img: img("chrome"), b: "a slim book of reflections, in both senses. coffee-table size, pocket ego." },
  { id: "concrete", t: "Blue Hour", a: "S. Haddad", w: 36, h: 168, c: "#3a3a35", tc: "#e9e5d8", img: img("concrete"), b: "brutalist buildings photographed in the twenty minutes they look kind." },
];

export default function mount(root) {
  const host = root.querySelector(".ma-bookshelf-tilt");
  if (!host) return () => {};
  const $ = (s) => host.querySelector(s);
  const shelf = $("[data-bt-shelf]"), cover = $("[data-bt-cover]"), info = host.querySelector(".bt-info"), byEl = $("[data-bt-by]"), nameEl = $("[data-bt-name]");
  const blurb = $("[data-bt-blurb]"), borrow = $("[data-bt-borrow]"), back = $("[data-bt-back]"), live = $("[data-bt-live]"), metaEl = $("[data-bt-meta]");
  const RM = reduced(), n = BOOKS.length;
  const offs = []; const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  const endL = document.createElement("span"); endL.className = "bt-end"; shelf.appendChild(endL);
  const B = BOOKS.map((bk, i) => {
    const el = document.createElement("button"); el.type = "button"; el.className = "bt-book"; el.setAttribute("aria-pressed", "false");
    el.setAttribute("aria-label", `${bk.t} by ${bk.a}`); el.tabIndex = i === 0 ? 0 : -1;
    el.style.cssText = `--w:${bk.w}px;--h:${bk.h}px;--c:${bk.c};--t:${bk.tc}`;
    el.innerHTML = `<span class="bt-spine"><b>${bk.t}</b><i>${bk.a}</i></span>`;
    shelf.appendChild(el);
    return { el, y: 0, vy: 0, ty: 0, p: 1, vp: 0, tp: 1, phi: 0, vphi: 0, side: 0 };
  });
  const endR = document.createElement("span"); endR.className = "bt-end"; shelf.appendChild(endR);

  let pulled = -1, raf = 0, last = 0, visible = true, drag = null, focusI = 0;
  const DECAY = [1, 0.42, 0.16, 0.05];

  // lean targets given every book's presence: each empty-ish slot pulls neighbours in from both sides
  const leanFor = (j) => {
    let best = 0, side = 0, wall = Infinity;
    for (let k = 0; k < n; k++) {
      if (k === j) continue; const open = clamp((0.85 - B[k].p) / 0.85, 0, 1); const d = Math.abs(k - j);
      const hj = B[j].el.offsetHeight || BOOKS[j].h, wk = (B[k].el.offsetWidth || BOOKS[k].w) * 0.5;
      const mx = Math.asin(clamp(wk / hj, 0, 0.6));
      if (d < DECAY.length + 1) {
        const v = mx * DECAY[d - 1] * open; if (v > best) { best = v; side = k > j ? 1 : -1; }
      }
    }
    const nb = j + side;
    if (side && nb >= 0 && nb < n) {
      const hj = B[j].el.offsetHeight || BOOKS[j].h, mx = Math.asin(clamp(((B[nb].el.offsetWidth || BOOKS[nb].w) * 0.5) / hj, 0, 0.6));
      wall = B[nb].p < 0.999 ? mx * (1 - B[nb].p) + 0.002 : Infinity;
    }
    return { t: best, side, wall };
  };

  const render = () => {
    B.forEach((b, i) => {
      if (i === pulled || b.p < 0.999 || b.y > 0.1) {
        b.el.style.transform = `translate3d(0,${(-b.y).toFixed(2)}px,0) scale(${(1 + (1 - b.p) * 0.16).toFixed(4)})`;
        b.el.style.opacity = (0.1 + 0.9 * Math.pow(b.p, 1.6)).toFixed(3);
        b.el.style.outline = b.p < 0.5 ? "1px dashed var(--ma-border-strong)" : "";
      } else {
        b.el.style.transformOrigin = b.side > 0 ? "100% 100%" : "0% 100%";
        b.el.style.transform = b.phi > 0.0005 ? `rotate(${(b.side * b.phi).toFixed(4)}rad)` : "";
        b.el.style.opacity = ""; b.el.style.outline = "";
      }
    });
  };

  const step = (h) => {
    B.forEach((b, i) => {
      const ty = drag && drag.i === i ? drag.y : b.ty;
      b.vy += (220 * (ty - b.y) - 2 * Math.sqrt(220) * 0.7 * b.vy) * h; b.y += b.vy * h;
      b.vp += (90 * (b.tp - b.p) - 2 * Math.sqrt(90) * 0.95 * b.vp) * h; b.p = clamp(b.p + b.vp * h, 0, 1);
    });
    B.forEach((b, j) => {
      if (j === pulled) { b.phi = 0; b.vphi = 0; return; }
      const L = leanFor(j); if (L.side) b.side = L.side;
      // cascade gate: lean only once the neighbour nearer the gap has gone most of the way
      const near = j + b.side; let gate = 1;
      if (L.t > 0.001 && near >= 0 && near < n && near !== pulled) { const nb = B[near]; const nt = leanFor(near).t; if (nt > 0.001 && nb.phi < nt * 0.55) gate = 0.08; }
      b.vphi += (gate * 140 * (L.t - b.phi) - 2 * Math.sqrt(140) * 0.32 * b.vphi) * h; b.phi += b.vphi * h;
      if (b.phi < 0) { b.phi = 0; if (b.vphi < 0) b.vphi = -b.vphi * 0.25; }
      if (b.phi > L.wall) { b.phi = L.wall; if (b.vphi > 0) b.vphi = -b.vphi * 0.3; }
    });
  };
  const tick = (now) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016); last = now;
    for (let k = 0; k < 4; k++) step(dt / 4);
    render();
    const busy = drag || B.some((b, j) => Math.abs(b.vy) > 0.05 || Math.abs((drag && drag.i === j ? drag.y : b.ty) - b.y) > 0.1 || Math.abs(b.vp) > 0.002 || Math.abs(b.tp - b.p) > 0.002 || Math.abs(b.vphi) > 0.002 || Math.abs(leanFor(j).t - b.phi) > 0.002 && j !== pulled);
    if (busy) raf = requestAnimationFrame(tick);
    else { B.forEach((b, j) => { b.y = b.ty; b.p = b.tp; b.vy = b.vp = b.vphi = 0; if (j !== pulled) b.phi = leanFor(j).t; }); render(); last = 0; }
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); };

  const showDetail = () => {
    const bk = pulled >= 0 ? BOOKS[pulled] : null;
    if (bk) {
      cover.style.backgroundImage = `url(${bk.img})`; cover.classList.add("has"); cover.innerHTML = `<span>${bk.t}</span>`;
      byEl.textContent = `${bk.a} · shelf 02 · no. 0${pulled + 1}`; nameEl.textContent = bk.t; blurb.textContent = bk.b;
      borrow.disabled = false; back.disabled = false; borrow.classList.remove("is-done"); borrow.textContent = "Borrow · 21 days";
    } else {
      cover.style.backgroundImage = ""; cover.classList.remove("has"); cover.innerHTML = "";
      byEl.textContent = "nothing pulled yet"; nameEl.textContent = "Choose something to read."; blurb.textContent = "Tap or drag a spine upward. Neighbours will lean in to fill the gap, as neighbours do.";
      borrow.disabled = true; back.disabled = true;
    }
    if (!RM) [cover, info].forEach((el) => { el.classList.remove("is-in"); void el.offsetWidth; el.classList.add("is-in"); });
    metaEl.textContent = pulled >= 0 ? `${n - 1} on the shelf · 1 in hand` : `${n} on the shelf`;
  };
  const instant = () => { B.forEach((b, j) => { b.y = b.ty; b.p = b.tp; b.vy = b.vp = b.vphi = 0; }); B.forEach((b, j) => { if (j !== pulled) { const L = leanFor(j); b.side = L.side || b.side; b.phi = L.t; } else b.phi = 0; }); render(); };
  const pull = (i) => {
    if (pulled === i) return putBack();
    if (pulled >= 0) { const o = B[pulled]; o.tp = 1; o.ty = 0; o.el.setAttribute("aria-pressed", "false"); o.el.setAttribute("aria-label", `${BOOKS[pulled].t} by ${BOOKS[pulled].a}`); }
    pulled = i; const b = B[i]; b.ty = 26; b.tp = 0; b.phi = 0; b.vphi = 0;
    b.el.setAttribute("aria-pressed", "true"); b.el.setAttribute("aria-label", `${BOOKS[i].t} by ${BOOKS[i].a}, pulled. Press to put back`);
    live.textContent = `Pulled ${BOOKS[i].t} by ${BOOKS[i].a}.`;
    host.dispatchEvent(new CustomEvent("bt:select", { bubbles: true, detail: { index: i, id: BOOKS[i].id, title: BOOKS[i].t } }));
    showDetail(); if (RM) instant(); else wake();
  };
  function putBack() {
    if (pulled < 0) return; const b = B[pulled], t = BOOKS[pulled].t;
    b.tp = 1; b.ty = 0; b.el.setAttribute("aria-pressed", "false"); b.el.setAttribute("aria-label", `${t} by ${BOOKS[pulled].a}`);
    pulled = -1; live.textContent = `${t} back on the shelf.`;
    host.dispatchEvent(new CustomEvent("bt:select", { bubbles: true, detail: { index: -1, id: null, title: null } }));
    showDetail(); if (RM) instant(); else wake();
  }

  B.forEach((b, i) => {
    on(b.el, "pointerdown", (e) => {
      if (e.button > 0 || RM || pulled === i) return;
      drag = { i, id: e.pointerId, y0: e.clientY, y: 0, moved: false }; try { b.el.setPointerCapture(e.pointerId); } catch (_) {} wake();
    });
    on(b.el, "pointermove", (e) => {
      if (!drag || drag.id !== e.pointerId) return; const dy = drag.y0 - e.clientY;
      if (Math.abs(dy) > 5) drag.moved = true; drag.y = clamp(dy, -4, 60) * (dy > 40 ? 0.8 : 1); wake();
    });
    const up = (e) => {
      if (!drag || drag.id !== e.pointerId) return; const d = drag; drag = null;
      if (d.moved) { b.ignoreClick = true; if (d.y > 30) pull(i); else wake(); }
    };
    on(b.el, "pointerup", up); on(b.el, "pointercancel", up);
    on(b.el, "click", () => { if (b.ignoreClick) { b.ignoreClick = false; return; } pull(i); });
    on(b.el, "focus", () => { focusI = i; B.forEach((q, j) => { q.el.tabIndex = j === i ? 0 : -1; }); });
  });
  on(shelf, "keydown", (e) => {
    const m = { ArrowRight: focusI + 1, ArrowLeft: focusI - 1, Home: 0, End: n - 1 }[e.key];
    if (m === undefined) return; e.preventDefault(); B[clamp(m, 0, n - 1)].el.focus();
  });
  on(host, "keydown", (e) => { if (e.key === "Escape" && pulled >= 0) { const i = pulled; putBack(); B[i].el.focus(); } });
  on(back, "click", () => { const i = pulled; putBack(); if (i >= 0) B[i].el.focus(); });
  on(borrow, "click", () => { borrow.classList.add("is-done"); borrow.textContent = "Borrowed · due 31.12.26"; live.textContent = `${BOOKS[pulled].t} borrowed, due 31 December.`; });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) wake(); });
  render();
  return () => { offs.forEach((f) => f()); io.disconnect(); cancelAnimationFrame(raf); raf = 0; shelf.innerHTML = ""; };
}
