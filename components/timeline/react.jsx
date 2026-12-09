// <Timeline items={[{ date: "2026-01", label: "Jan 2026", tag: "v1.0", title: "...", body: "..." }]} />
// Render inside <div className="ma-timeline"> so style.css applies. Copy js/core.js as ./core.js
import { useEffect, useRef, useState } from "react";
import { spring, springs, clamp, reduced } from "./core";

export function Timeline({ items, title = "A year of shipping" }) {
  const vp = useRef(null), track = useRef(null), fill = useRef(null);
  const [reached, setReached] = useState(-1);
  const [visible, setVisible] = useState(() => new Set());

  useEffect(() => {
    const v = vp.current, t = track.current;
    const sp = spring(0, { ...springs.snappy, precision: 0.0005, onUpdate: (p) => (fill.current.style.transform = `scaleY(${clamp(p, 0, 1)})`) });
    let raf = 0;
    const update = () => {
      raf = 0;
      const line = v.scrollTop + v.clientHeight * 0.55;
      const atEnd = v.scrollTop + v.clientHeight >= v.scrollHeight - 2;
      sp.set(atEnd ? 1 : clamp((line - t.offsetTop) / t.offsetHeight, 0, 1));
      const lis = [...t.querySelectorAll(".tl-item")];
      let r = -1; lis.forEach((li, i) => { if (atEnd || t.offsetTop + li.offsetTop + 22 <= line) r = i; });
      setReached(r);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting &&
      setVisible((s) => new Set(s).add(+e.target.dataset.i))), { root: v, rootMargin: "0px 0px -10% 0px" });
    t.querySelectorAll(".tl-item").forEach((li) => (reduced() ? setVisible((s) => new Set(s).add(+li.dataset.i)) : io.observe(li)));
    v.addEventListener("scroll", onScroll, { passive: true });
    update();
    return () => { v.removeEventListener("scroll", onScroll); io.disconnect(); cancelAnimationFrame(raf); sp.stop(); };
  }, [items]);

  return (
    <div className="tl-viewport" ref={vp} tabIndex={0} role="region" aria-label="Release timeline, scrollable">
      <header className="tl-intro"><h3 className="tl-title">{title}</h3></header>
      <div className="tl-track" ref={track}>
        <div className="tl-rail" aria-hidden="true"><div className="tl-fill" ref={fill} /></div>
        <ol className="tl-list">
          {items.map((it, i) => (
            <li key={i} data-i={i} className={`tl-item${visible.has(i) ? " is-visible" : ""}${i <= reached ? " is-active" : ""}${i === reached ? " is-current" : ""}`}>
              <time className="tl-date" dateTime={it.date}>{it.label}</time>
              <span className="tl-node" aria-hidden="true" />
              <div className="tl-card">
                {it.thumb && <img className="tl-thumb" src={it.thumb} alt="" loading="lazy" decoding="async" />}
                <div className="tl-card-top"><span className="tl-n">{String(i + 1).padStart(3, "0")} / {String(items.length).padStart(3, "0")}</span><span className="tl-tag">{it.tag}</span></div>
                <h4 className="tl-h">{it.title}</h4>
                <p className="tl-p">{it.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <p className="tl-end">That's everything.</p>
    </div>
  );
}
