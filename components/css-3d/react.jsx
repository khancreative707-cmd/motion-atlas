// React: <RingCarousel items={[{ title: "Chrome", src: "/assets/img/chrome-sm.webp" }, ...]} />  (8 items → 45° steps; style.css classes)
import { useState } from "react";

export function RingCarousel({ items }) {
  const [idx, setIdx] = useState(0);
  const n = items.length, step = 360 / n, k = ((idx % n) + n) % n;
  return (
    <section className="mc3-cell" aria-roledescription="carousel" aria-label="Ring carousel">
      <div className="mc3-stage mc3-ring-stage" tabIndex={0}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") setIdx(idx - 1); if (e.key === "ArrowRight") setIdx(idx + 1); }}>
        <div className="mc3-ring" style={{ "--idx": idx, transform: `translateZ(calc(var(--r) * -1)) rotateY(${-idx * step}deg)` }}>
          {items.map((it, i) => (
            <div key={it.title} className="mc3-item" aria-hidden={i !== k}
              style={{ "--i": i, transform: `rotateY(${i * step}deg) translateZ(var(--r))` }}>
              <img src={it.src} alt="" loading="lazy" decoding="async" />
              <span className="mc3-item-n">{String(i + 1).padStart(2, "0")}</span><strong>{it.title}</strong>
            </div>
          ))}
        </div>
      </div>
      <div className="mc3-ring-ui">
        <button className="mc3-btn" aria-label="Previous item" onClick={() => setIdx(idx - 1)}>←</button>
        <span className="mc3-now" aria-live="polite">{items[k].title}</span>
        <button className="mc3-btn" aria-label="Next item" onClick={() => setIdx(idx + 1)}>→</button>
      </div>
    </section>
  );
}
// Wrap in <div className="ma-css-3d ma-scene">…</div>
