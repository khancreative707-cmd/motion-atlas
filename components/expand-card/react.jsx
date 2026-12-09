// React version. Uses the same class names as style.css. Copy js/core.js next to this file as ./core.js
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { spring, lerp, clamp } from "./core";

export function AccordionItem({ n = 1, title, tag, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className="xc-item" data-open={String(open)}>
      <h3 className="xc-h">
        <button className="xc-trigger" id={`${id}-t`} aria-expanded={open} aria-controls={`${id}-p`} onClick={() => setOpen((o) => !o)}>
          <span className="xc-n" aria-hidden="true">{String(n).padStart(3, "0")}</span>
          <span className="xc-tt">{title}</span>
          <span className="xc-lead" aria-hidden="true" />
          {tag && <span className="xc-tag" aria-hidden="true">{tag}</span>}
          <span className="xc-chev" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="12" height="12"><path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
          </span>
        </button>
      </h3>
      <div className="xc-panel" id={`${id}-p`} role="region" aria-labelledby={`${id}-t`}>
        <div className="xc-panel-inner"><p>{children}</p></div>
      </div>
    </div>
  );
}

/** Card that FLIPs into a dialog filling the nearest positioned ancestor (wrap both in .ma-expand-card). */
// art 0/1/2 = forest / ocean / sculpture photos (see .xc-art-N in style.css)
export function ExpandCard({ art = 0, title, kicker = "001 / 003", children }) {
  const cardRef = useRef(null), sheetRef = useRef(null), innerRef = useRef(null), scrimRef = useRef(null);
  const [open, setOpen] = useState(false);
  const anim = useRef(null);
  const titleId = useId();

  useLayoutEffect(() => {
    if (!open) return;
    const sheet = sheetRef.current, inner = innerRef.current, scrim = scrimRef.current, card = cardRef.current;
    const b = sheet.getBoundingClientRect(), c = card.getBoundingClientRect();
    inner.style.width = b.width + "px"; inner.style.height = b.height + "px";
    const apply = (p) => {
      const w = lerp(c.width, b.width, p), h = lerp(c.height, b.height, p);
      const sx = w / b.width, sy = h / b.height;
      sheet.style.transform = `translate(${lerp(c.left, b.left, p) - b.left}px, ${lerp(c.top, b.top, p) - b.top}px) scale(${sx}, ${sy})`;
      sheet.style.borderRadius = `${24 / sx}px / ${24 / sy}px`;
      inner.style.transform = `scale(${1 / sx}, ${1 / sy})`;
      scrim.style.opacity = clamp(p, 0, 1);
      sheet.style.setProperty("--xc-content", clamp((p - 0.5) / 0.5, 0, 1));
    };
    anim.current = spring(0, { stiffness: 260, damping: 30, onUpdate: apply, onRest: (v) => v === 0 && setOpen(false) });
    anim.current.set(1);
    sheet.querySelector(".xc-close").focus();
    return () => anim.current?.stop();
  }, [open]);

  const close = () => anim.current?.set(0);
  useEffect(() => { if (!open) cardRef.current?.focus(); }, [open]);

  return (
    <>
      <button ref={cardRef} className={`xc-card${open ? " is-lifted" : ""}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className={`xc-art xc-art-${art}`} aria-hidden="true" />
        <span className="xc-card-meta"><span className="xc-card-k">{kicker}</span><span className="xc-card-t">{title}</span></span>
      </button>
      {open && (
        <div className="xc-layer">
          <div className="xc-scrim" ref={scrimRef} onClick={close} />
          <div ref={sheetRef} className="xc-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
              if (e.key === "Tab") {
                const f = [...sheetRef.current.querySelectorAll("button,a[href],input,[tabindex]:not([tabindex='-1'])")];
                if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
                else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
              }
            }}>
            <div className="xc-sheet-inner" ref={innerRef}>
              <div className={`xc-sheet-art xc-art xc-art-${art}`} aria-hidden="true" />
              <div className="xc-sheet-body">
                <p className="xc-card-k">{kicker}</p>
                <h2 className="xc-mtitle" id={titleId}>{title}</h2>
                <div className="xc-mdesc">{children}</div>
              </div>
            </div>
            <button className="xc-close" aria-label="Close dialog" onClick={close}>×</button>
          </div>
        </div>
      )}
    </>
  );
}
