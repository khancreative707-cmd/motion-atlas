// <Scramble text="DECRYPTING THE SIGNAL" charset="ABCDEF0123456789" duration={1200} />
import { useEffect, useRef, useState, useCallback } from "react";

export function useScramble(text, { charset = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", duration = 900 } = {}) {
  const [out, setOut] = useState(() => [...text].map((c) => ({ c, dud: false })));
  const raf = useRef(0);
  const play = useCallback(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    cancelAnimationFrame(raf.current);
    const n = text.length, start = performance.now();
    const reveal = [...text].map((_, i) => (i / Math.max(1, n - 1)) * duration * 0.75 + Math.random() * duration * 0.25);
    let last = 0;
    const tick = (t) => {
      if (t - last > 33) {
        last = t; const e = t - start; let done = true;
        setOut([...text].map((c, i) => {
          if (c === " " || e >= reveal[i]) return { c, dud: false };
          done = false; return { c: charset[(Math.random() * charset.length) | 0], dud: true };
        }));
        if (done) return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [text, charset, duration]);
  useEffect(() => { play(); return () => cancelAnimationFrame(raf.current); }, [play]);
  return [out, play];
}

export function Scramble({ text, as: Tag = "span", className, ...opts }) {
  const [chars, play] = useScramble(text, opts);
  return (
    <Tag className={className} onPointerEnter={play} onFocus={play} tabIndex={0}
      style={{ fontFamily: "var(--ma-font-mono)", fontVariantNumeric: "tabular-nums", whiteSpace: "pre" }}>
      <span className="sc-sr">{text}</span>
      <span aria-hidden="true">{chars.map((x, i) => x.dud ? <span key={i} className="sc-dud">{x.c}</span> : x.c)}</span>
    </Tag>
  );
}
