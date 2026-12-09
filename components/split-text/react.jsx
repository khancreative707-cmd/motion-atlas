// <SplitText text="Interfaces should move the way thoughts do — quietly, with intent." italic={["quietly","intent"]} hl={["thoughts"]} />
// Uses the same class names as style.css (wrap it in <div className="ma-split-text" data-variant=...>).
import { useLayoutEffect, useRef, useState } from "react";

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const STAGGER = { chars: 18, words: 55, lines: 110 };
const VARIANTS = {
  slide: { dur: 950, frames: [{ transform: "translateY(108%)" }, { transform: "translateY(0)" }] },
  flip: { dur: 1100, frames: [{ transform: "perspective(640px) rotateX(-100deg)", opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: "perspective(640px) rotateX(0deg)", opacity: 1 }] },
  blur: { dur: 1050, frames: [{ transform: "translateY(0.3em)", filter: "blur(14px)", opacity: 0 }, { transform: "none", filter: "blur(0px)", opacity: 1 }] },
};

// italic / hl: arrays of words (lowercase, punctuation ignored) set in italic or on the lime highlight.
const key = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}'’-]/gu, "");
export function SplitText({ text, split = "words", variant = "slide", italic = [], hl = [], as: Tag = "h3", className = "st-headline" }) {
  const cls = (w) => (italic.includes(key(w)) ? " st-it" : "") + (hl.includes(key(w)) ? " st-hl" : "");
  const ref = useRef(null);
  const [lines, setLines] = useState(null); // words grouped per line, measured after first paint
  const [replay, setReplay] = useState(0);
  const words = text.split(/\s+/).filter(Boolean);

  // measure lines
  useLayoutEffect(() => {
    if (split !== "lines") return setLines(null);
    const el = ref.current; const groups = []; let top = null;
    el.querySelectorAll(".st-word").forEach((w, i) => {
      if (top === null || Math.abs(w.offsetTop - top) > 4) { groups.push([]); top = w.offsetTop; }
      groups[groups.length - 1].push(words[i]);
    });
    setLines(groups);
  }, [text, split]);

  // animate
  useLayoutEffect(() => {
    const pieces = ref.current.querySelectorAll(".st-piece");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const v = VARIANTS[variant];
    const anims = reduce
      ? [ref.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240 })]
      : [...pieces].map((p, i) => p.animate(v.frames, { duration: v.dur, delay: 120 + i * STAGGER[split], easing: EASE, fill: "backwards" }));
    return () => anims.forEach((a) => a.cancel());
  }, [split, variant, lines, replay]);

  let body;
  if (split === "lines" && lines) body = lines.map((ws, i) => <span key={i} className="st-line st-mask" aria-hidden="true"><span className="st-piece">{ws.map((w, j) => <span key={j} className={cls(w).trim() || undefined}>{w}{j < ws.length - 1 ? " " : ""}</span>)}</span></span>);
  else body = words.map((w, i) => (
    <span key={i}>
      <span className={"st-word st-mask" + cls(w)} aria-hidden="true">
        {split === "chars" ? [...w].map((c, j) => <span key={j} className="st-piece">{c}</span>) : <span className="st-piece">{w}</span>}
      </span>{i < words.length - 1 ? " " : null}
    </span>
  ));

  return <Tag ref={ref} className={className} aria-label={text} onClick={() => setReplay((n) => n + 1)}>{body}</Tag>;
}
