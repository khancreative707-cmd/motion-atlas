import { spring, lerp, clamp, reduced } from "../../js/core.js";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const focusables = (el) => [...el.querySelectorAll(FOCUSABLE)].filter((n) => n.getClientRects().length);

const CARDS = [
  { t: "Low cloud", d: "Pines at dawn, fog doing most of the composition. Shot handheld, graded quietly, and printed small so you have to lean in.", s: ["024 frames", "fog / pine", "02.12.26"] },
  { t: "Dusk swell", d: "The Atlantic from above, twenty minutes after sunset. Every wave is equally unqualified to be the subject, which is the point.", s: ["018 frames", "ink / foam", "21.11.26"] },
  { t: "Plinth", d: "One vase, one spotlight, one very patient afternoon. A study in how little a frame needs before it starts to feel expensive.", s: ["031 frames", "stone / dark", "08.10.26"] },
];

export default function mount(root) {
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  /* ---------------- accordion ---------------- */
  const triggers = [...root.querySelectorAll(".xc-trigger")];
  triggers.forEach((btn, i) => {
    const item = btn.closest(".xc-item");
    on(btn, "click", () => {
      const open = item.dataset.open !== "true";
      item.dataset.open = String(open);
      btn.setAttribute("aria-expanded", String(open));
    });
    on(btn, "keydown", (e) => {
      let j = null;
      if (e.key === "ArrowDown") j = (i + 1) % triggers.length;
      else if (e.key === "ArrowUp") j = (i - 1 + triggers.length) % triggers.length;
      else if (e.key === "Home") j = 0;
      else if (e.key === "End") j = triggers.length - 1;
      if (j !== null) { e.preventDefault(); triggers[j].focus(); }
    });
  });

  /* ---------------- card -> dialog (FLIP) ---------------- */
  const wrap = root.querySelector(".xc-wrap");
  const layer = root.querySelector(".xc-layer");
  const scrim = root.querySelector(".xc-scrim");
  const sheet = root.querySelector(".xc-sheet");
  const inner = root.querySelector(".xc-sheet-inner");
  const art = root.querySelector(".xc-sheet-art");
  const closeBtn = root.querySelector(".xc-close");
  let card = null, first = null, last = null, state = "closed";

  const measure = () => {
    sheet.style.transform = "none";
    inner.style.transform = "none";
    const b = sheet.getBoundingClientRect();
    last = { x: b.left, y: b.top, w: b.width, h: b.height };
    inner.style.width = b.width + "px";
    inner.style.height = b.height + "px";
    const c = card.getBoundingClientRect();
    first = { x: c.left, y: c.top, w: c.width, h: c.height };
  };

  const apply = (p) => {
    if (!first || !last) return;
    const x = lerp(first.x, last.x, p), y = lerp(first.y, last.y, p);
    const w = Math.max(1, lerp(first.w, last.w, p)), h = Math.max(1, lerp(first.h, last.h, p));
    const sx = w / last.w, sy = h / last.h;
    const r = lerp(16, 24, clamp(p, 0, 1));
    sheet.style.transform = `translate(${x - last.x}px, ${y - last.y}px) scale(${sx}, ${sy})`;
    sheet.style.borderRadius = `${r / sx}px / ${r / sy}px`;
    inner.style.transform = `scale(${1 / sx}, ${1 / sy})`;
    scrim.style.opacity = clamp(p, 0, 1);
    sheet.style.setProperty("--xc-content", clamp((p - 0.5) / 0.5, 0, 1).toFixed(3));
  };

  const progress = spring(0, {
    stiffness: 260, damping: 30, mass: 1, precision: 0.002,
    onUpdate: apply,
    onRest: (v) => {
      if (v === 0 && state === "closing") finishClose();
      if (v === 1) {
        state = "open";
        sheet.style.transform = "none"; inner.style.transform = "none"; sheet.style.borderRadius = "";
      }
    },
  });

  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key !== "Tab") return;
    const f = focusables(sheet);
    if (!f.length) { e.preventDefault(); return; }
    const a = document.activeElement;
    if (e.shiftKey && (a === f[0] || a === sheet)) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  };
  const onResize = () => { if (state === "open" && card) { measure(); apply(1); sheet.style.transform = "none"; inner.style.transform = "none"; } };

  function open(c) {
    if (state !== "closed") return;
    card = c;
    const data = CARDS[+c.dataset.card] || CARDS[0];
    root.querySelector(".xc-mtitle").textContent = data.t;
    root.querySelector(".xc-mdesc").textContent = data.d;
    root.querySelector(".xc-s1").textContent = data.s[0];
    root.querySelector(".xc-s2").textContent = data.s[1];
    root.querySelector(".xc-s3").textContent = data.s[2];
    art.className = `xc-sheet-art xc-art xc-art-${c.dataset.card}`;
    layer.hidden = false;
    wrap.inert = true;
    measure();
    card.classList.add("is-lifted");
    state = "opening";
    progress.jump(0);
    progress.set(1);
    closeBtn.focus({ preventScroll: true });
    window.addEventListener("resize", onResize);
  }
  function close() {
    if (state === "closed" || state === "closing") return;
    state = "closing";
    window.removeEventListener("resize", onResize);
    // re-measure the card in case the layout moved while open
    const c = card.getBoundingClientRect();
    first = { x: c.left, y: c.top, w: c.width, h: c.height };
    if (progress.value >= 1) {
      const b = sheet.getBoundingClientRect();
      last = { x: b.left, y: b.top, w: b.width, h: b.height };
    }
    progress.set(0);
  }
  function finishClose() {
    state = "closed";
    layer.hidden = true;
    wrap.inert = false;
    sheet.style.transform = ""; inner.style.transform = ""; sheet.style.borderRadius = "";
    const c = card; card = null;
    if (c) { c.classList.remove("is-lifted"); c.focus({ preventScroll: true }); }
  }

  root.querySelectorAll(".xc-card").forEach((c) => on(c, "click", () => open(c)));
  on(closeBtn, "click", close);
  on(scrim, "click", close);
  on(sheet, "keydown", onKey);

  if (reduced()) sheet.style.transition = "none";

  return () => {
    progress.stop();
    window.removeEventListener("resize", onResize);
    offs.forEach((f) => f());
    wrap.inert = false;
    layer.hidden = true;
    root.querySelectorAll(".is-lifted").forEach((n) => n.classList.remove("is-lifted"));
  };
}
