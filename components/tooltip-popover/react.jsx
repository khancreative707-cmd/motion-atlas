// <Tooltip label="Bold" kbd="⌘B" side="top"><button aria-label="Bold">B</button></Tooltip>
// Wrap a group in <TooltipGroup> so neighbours open instantly once one is open.
// Render inside a positioned .ma-tooltip-popover container so style.css applies.
import { cloneElement, createContext, useContext, useId, useLayoutEffect, useRef, useState } from "react";

const Group = createContext({ warmUntil: { current: 0 } });
export function TooltipGroup({ children }) { return <Group.Provider value={{ warmUntil: useRef(0) }}>{children}</Group.Provider>; }

const OPP = { top: "bottom", bottom: "top", left: "right", right: "left" };
function place(a, w, h, pref, W, H, gap = 10, pad = 8) {
  const fits = { top: a.top - h - gap >= pad, bottom: a.bottom + h + gap <= H - pad, left: a.left - w - gap >= pad, right: a.right + w + gap <= W - pad };
  const side = [pref, OPP[pref], "top", "bottom", "right", "left"].find((s) => fits[s]) || pref;
  const cx = (a.left + a.right) / 2, cy = (a.top + a.bottom) / 2, c = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const x = side === "top" || side === "bottom" ? c(cx - w / 2, pad, W - w - pad) : side === "left" ? a.left - w - gap : a.right + gap;
  const y = side === "left" || side === "right" ? c(cy - h / 2, pad, H - h - pad) : side === "top" ? a.top - h - gap : a.bottom + gap;
  return { side, x, y, ax: c(cx - x, 12, w - 12), ay: c(cy - y, 12, h - 12) };
}

export function Tooltip({ label, kbd, side = "top", delay = 500, children }) {
  const { warmUntil } = useContext(Group);
  const id = useId();
  const anchor = useRef(null), tip = useRef(null), timer = useRef(0);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    if (!open) return;
    const box = tip.current.offsetParent.getBoundingClientRect(), r = anchor.current.getBoundingClientRect();
    const a = { left: r.left - box.left, right: r.right - box.left, top: r.top - box.top, bottom: r.bottom - box.top };
    const p = place(a, tip.current.offsetWidth, tip.current.offsetHeight, side, box.width, box.height);
    Object.assign(tip.current.style, { transform: `translate(${p.x}px, ${p.y}px)` });
    tip.current.dataset.side = p.side;
    tip.current.style.setProperty("--ax", p.ax + "px");
    tip.current.style.setProperty("--ay", p.ay + "px");
  }, [open]);

  const show = (now) => { clearTimeout(timer.current); if (now || performance.now() < warmUntil.current) setOpen(true); else timer.current = setTimeout(() => setOpen(true), delay); };
  const hide = () => { clearTimeout(timer.current); if (open) warmUntil.current = performance.now() + 400; setOpen(false); };

  return (
    <>
      {cloneElement(children, {
        ref: anchor, "aria-describedby": open ? id : undefined,
        onPointerEnter: (e) => e.pointerType === "mouse" && show(false), onPointerLeave: hide,
        onFocus: (e) => e.currentTarget.matches(":focus-visible") && show(true), onBlur: hide,
        onKeyDown: (e) => e.key === "Escape" && hide(),
      })}
      {open && (
        <div ref={tip} id={id} role="tooltip" className="tp-tip is-entering" style={{ position: "absolute", left: 0, top: 0 }}>
          <div className="tp-tip-inner"><span className="tp-tip-t">{label}</span>{kbd && <kbd className="tp-kbd">{kbd}</kbd>}<span className="tp-arrow" aria-hidden="true" /></div>
        </div>
      )}
    </>
  );
}
