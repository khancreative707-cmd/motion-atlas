import { reduced } from "../../js/core.js";

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const STAGGER = { chars: 18, words: 55, lines: 110 };
const VARIANTS = {
  slide: { dur: 950, frames: [{ transform: "translateY(108%)" }, { transform: "translateY(0)" }] },
  flip: { dur: 1100, frames: [
    { transform: "perspective(640px) rotateX(-100deg) translateY(0.15em)", opacity: 0 },
    { opacity: 1, offset: 0.35 },
    { transform: "perspective(640px) rotateX(0deg) translateY(0)", opacity: 1 }] },
  blur: { dur: 1050, frames: [
    { transform: "translateY(0.3em) scale(1.03)", filter: "blur(14px)", opacity: 0 },
    { transform: "translateY(0) scale(1)", filter: "blur(0px)", opacity: 1 }] },
};

const span = (cls, text) => { const s = document.createElement("span"); s.className = cls; if (text != null) s.textContent = text; return s; };

/** Split el's text into aria-hidden spans. Returns the array of animated pieces. */
export function split(el, mode, text) {
  el.setAttribute("aria-label", text);
  el.textContent = "";
  const words = text.split(/\s+/).filter(Boolean);
  // optional editorial styling: data-italic / data-hl list words (punctuation ignored)
  const list = (v) => (v || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
  const ital = list(el.dataset.italic), hl = list(el.dataset.hl);
  const styleOf = (w) => { const k = w.toLowerCase().replace(/[^\p{L}\p{N}'’-]/gu, ""); return (ital.includes(k) ? " st-it" : "") + (hl.includes(k) ? " st-hl" : ""); };
  const frag = document.createDocumentFragment();
  const pieces = [];
  const wordEls = [];
  words.forEach((w, i) => {
    let wordEl;
    if (mode === "chars") {
      wordEl = span("st-word st-mask" + styleOf(w));
      for (const ch of w) { const p = span("st-piece", ch); wordEl.append(p); pieces.push(p); }
    } else {
      wordEl = span("st-word st-mask" + styleOf(w));
      const p = span("st-piece", w); wordEl.append(p); pieces.push(p);
    }
    wordEl.setAttribute("aria-hidden", "true");
    wordEls.push(wordEl);
    frag.append(wordEl);
    if (i < words.length - 1) frag.append(document.createTextNode(" "));
  });
  el.append(frag);
  if (mode !== "lines") return pieces;
  // group measured words into lines
  const lines = [];
  let top = null;
  wordEls.forEach((w, i) => {
    const t = w.offsetTop;
    if (top === null || Math.abs(t - top) > 4) { lines.push([]); top = t; }
    lines[lines.length - 1].push(words[i]);
  });
  el.textContent = "";
  const out = [];
  lines.forEach((ws) => {
    const line = span("st-line st-mask");
    line.setAttribute("aria-hidden", "true");
    const p = span("st-piece");
    ws.forEach((w, i) => { const c = styleOf(w); p.append(c ? span(c.trim(), w) : document.createTextNode(w)); if (i < ws.length - 1) p.append(" "); });
    line.append(p); el.append(line); out.push(p);
  });
  return out;
}

export default function mount(root) {
  const el = root.querySelector("[data-split-text]");
  const host = root.querySelector(".ma-split-text") || root;
  const readout = root.querySelector("[data-st-readout]");
  if (!el) return () => {};
  const text = el.textContent.trim().replace(/\s+/g, " ");
  let mode = host.dataset.split || "words";
  let variant = host.dataset.variant || "slide";
  let pieces = [];
  let anims = [];
  let lastWidth = 0;

  const cancel = () => { anims.forEach((a) => a.cancel()); anims = []; };
  const render = () => { cancel(); pieces = split(el, mode, text); lastWidth = el.clientWidth; };
  const play = () => {
    cancel();
    const stagger = parseFloat(host.dataset.stagger) || STAGGER[mode];
    if (readout) readout.textContent = `${mode} · ${variant} · ${stagger}ms · ${pieces.length} pieces`;
    if (reduced()) {
      anims.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: "ease-out" }));
      return;
    }
    const v = VARIANTS[variant] || VARIANTS.slide;
    pieces.forEach((p, i) => {
      anims.push(p.animate(v.frames, { duration: v.dur, delay: 120 + i * stagger, easing: EASE, fill: "backwards" }));
    });
  };

  const sync = (attr, val) => root.querySelectorAll(`[data-set-${attr}]`).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[attr === "split" ? "setSplit" : "setVariant"] === val)));
  const onClick = (e) => {
    const b = e.target.closest("button");
    if (!b || !root.contains(b)) return;
    if (b.dataset.setSplit) { mode = host.dataset.split = b.dataset.setSplit; sync("split", mode); render(); play(); }
    else if (b.dataset.setVariant) { variant = host.dataset.variant = b.dataset.setVariant; sync("variant", variant); play(); }
    else if (b.classList.contains("st-replay")) play();
  };
  root.addEventListener("click", onClick);

  // re-measure lines when the headline width changes (no re-animation)
  const ro = new ResizeObserver(() => {
    const w = el.clientWidth;
    if (mode === "lines" && Math.abs(w - lastWidth) > 2) render();
    lastWidth = w;
  });
  ro.observe(el);

  render();
  play();
  return () => { root.removeEventListener("click", onClick); ro.disconnect(); cancel(); el.removeAttribute("aria-label"); el.textContent = text; };
}
