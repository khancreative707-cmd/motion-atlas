// <Lightbox images={[{ src, title, sub }]} />  — thumbs and viewer share a 4:3 ratio.
// Render inside <div className="ma-lightbox"> so style.css applies. Copy js/core.js as ./core.js
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { springToLinear, springs } from "./core";

const SP = springToLinear(springs.snappy, 48);

export function Lightbox({ images }) {
  const [open, setOpen] = useState(null); // index or null
  const thumbs = useRef([]);
  const fig = useRef(null), layer = useRef(null), closeRef = useRef(null);
  const last = useRef(0);

  useLayoutEffect(() => {
    if (open === null || !fig.current) return;
    const L = layer.current.getBoundingClientRect(), F = fig.current.getBoundingClientRect(), t = thumbs.current[open].getBoundingClientRect();
    const s = t.width / F.width;
    fig.current.animate([{ transform: `translate(${t.left - F.left}px, ${t.top - F.top}px) scale(${s})`, borderRadius: `${12 / s}px` }, { transform: "none", borderRadius: "16px" }],
      { duration: SP.duration, easing: SP.easing });
    closeRef.current?.focus();
    void L;
  }, [open !== null]);

  const close = () => {
    const i = open, F = fig.current.getBoundingClientRect(), t = thumbs.current[i].getBoundingClientRect(), s = t.width / F.width;
    const a = fig.current.animate([{ transform: "none" }, { transform: `translate(${t.left - F.left}px, ${t.top - F.top}px) scale(${s})` }], { duration: 380, easing: SP.easing, fill: "forwards" });
    a.onfinish = () => { setOpen(null); thumbs.current[i].focus(); };
  };
  useEffect(() => { if (open !== null) last.current = open; }, [open]);
  const go = (d) => setOpen((i) => (i + d + images.length) % images.length);

  return (
    <>
      <ul className="lb-grid" aria-label="Gallery" inert={open !== null ? "" : undefined}>
        {images.map((im, i) => (
          <li key={i}><button ref={(el) => (thumbs.current[i] = el)} className={`lb-thumb${open === i ? " is-hidden" : ""}`} aria-label={`Open image ${i + 1}: ${im.title}`} onClick={() => setOpen(i)}>
            <img className="lb-art" src={im.src} alt="" style={{ objectFit: "cover", width: "100%", height: "100%" }} />
          </button></li>
        ))}
      </ul>
      {open !== null && (
        <div className="lb-layer" ref={layer}>
          <div className="lb-scrim" style={{ opacity: 1 }} />
          <div className="lb-dialog" role="dialog" aria-modal="true" aria-label="Image viewer"
            onClick={(e) => e.target === e.currentTarget && close()}
            onKeyDown={(e) => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}>
            <div className="lb-figure" ref={fig} style={{ left: "50%", top: "50%", width: "min(80%, 640px)", aspectRatio: "4/3", translate: "-50% -55%" }}>
              <img className="lb-img" src={images[open].src} alt={images[open].title} style={{ objectFit: "cover", width: "100%", height: "100%" }} />
            </div>
            <div className="lb-chrome is-on">
              <button ref={closeRef} className="lb-btn lb-close" aria-label="Close viewer" onClick={close}>×</button>
              <button className="lb-btn lb-prev" aria-label="Previous image" onClick={() => go(-1)}>‹</button>
              <button className="lb-btn lb-next" aria-label="Next image" onClick={() => go(1)}>›</button>
              <div className="lb-cap" aria-live="polite"><span className="lb-cap-title">{images[open].title}</span><span className="lb-count">{String(open + 1).padStart(3, "0")} / {String(images.length).padStart(3, "0")}</span></div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
