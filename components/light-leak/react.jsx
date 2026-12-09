// <LightLeak photos={[{src, alt}, …]} iso={400} /> — the cursor burns a light leak into the photos.
// Same class names as style.css. One low-res exposure field spans the strip; each frame draws its slice.
import { useEffect, useRef, useState } from "react";

const ISO = { 100: { gain: 0.5, tau: 3.4 }, 400: { gain: 1, tau: 2.6 }, 1600: { gain: 2, tau: 1.9 } };
const STOPS = [[0, 0, 0, 0], [0.16, 80, 12, 0], [0.45, 214, 70, 18], [0.8, 255, 156, 50], [1.15, 240, 226, 70], [1.5, 208, 255, 65], [2.4, 246, 255, 222]];
const LUT = (() => {
  const lut = new Uint8ClampedArray(768);
  for (let i = 0; i < 256; i++) {
    const e = (i / 255) * 2.4; let k = 0; while (k < STOPS.length - 2 && e > STOPS[k + 1][0]) k++;
    const a = STOPS[k], b = STOPS[k + 1], t = Math.min(1, Math.max(0, (e - a[0]) / (b[0] - a[0]))), s = t * t * (3 - 2 * t);
    for (let c = 1; c < 4; c++) lut[i * 3 + c - 1] = a[c] + (b[c] - a[c]) * s;
  }
  return lut;
})();

export default function LightLeak({ photos, iso: isoProp = 400, cell = 6 }) {
  const film = useRef(null);
  const [iso, setIso] = useState(isoProp);
  const isoRef = useRef(ISO[isoProp]);
  useEffect(() => { isoRef.current = ISO[iso]; }, [iso]);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; // CSS .ll-lit fallback instead
    const el = film.current, field = document.createElement("canvas"), fctx = field.getContext("2d");
    const r0 = el.getBoundingClientRect(), W = Math.ceil(r0.width / cell), H = Math.ceil(r0.height / cell);
    field.width = W; field.height = H;
    let E = new Float32Array(W * H), T = new Float32Array(W * H);
    const img = fctx.createImageData(W, H);
    const regions = [...el.querySelectorAll(".ll-frame")].map((f) => {
      const fr = f.getBoundingClientRect(), cv = f.querySelector("canvas");
      const g = { x: (fr.left - r0.left) / cell, y: (fr.top - r0.top) / cell, w: fr.width / cell, h: fr.height / cell, cv, ctx: cv.getContext("2d") };
      cv.width = Math.round(g.w); cv.height = Math.round(g.h); return g;
    });
    const splat = (cx, cy, amt, sig) => {
      const R = Math.ceil(sig * 2.6), inv = 1 / (2 * sig * sig);
      for (let y = Math.max(0, cy - R | 0); y <= Math.min(H - 1, cy + R); y++)
        for (let x = Math.max(0, cx - R | 0); x <= Math.min(W - 1, cx + R); x++)
          E[y * W + x] += amt * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) * inv);
    };
    const src = { x: 0, y: 0, px: 0, py: 0, on: false, speed: 0 };
    const move = (e) => { const r = el.getBoundingClientRect(); src.x = (e.clientX - r.left) / cell; src.y = (e.clientY - r.top) / cell; if (!src.on) { src.px = src.x; src.py = src.y; } src.on = true; };
    const leave = () => { src.on = false; };
    el.addEventListener("pointermove", move); el.addEventListener("pointerleave", leave);
    let raf = 0, last = 0;
    const frame = (t) => {
      const dt = Math.min(0.05, (t - (last || t)) / 1000) || 1 / 60; last = t;
      const { gain, tau } = isoRef.current;
      if (src.on) {
        const dx = src.x - src.px, dy = src.y - src.py, d = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(d));
        src.speed += ((d * cell) / dt - src.speed) * 0.35;
        const dwell = 1 / (1 + src.speed / 220);
        for (let i = 1; i <= n; i++) {
          const x = src.px + (dx * i) / n, y = src.py + (dy * i) / n;
          splat(x, y, (3.4 * gain * dwell * dt) / n, 2.6 + 3.2 * dwell);
          if (d > 1.5) splat(x, y, 0.09 * gain * Math.min(1, src.speed / 900), 1.3);
        }
        src.px = src.x; src.py = src.y;
      }
      const Dx = 5.5 * dt, Dy = 1.4 * dt, decay = Math.exp(-dt / tau);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, c = E[i];
        const v = c + Dx * (E[i - (x > 0)] + E[i + (x < W - 1)] - 2 * c) + Dy * (E[i - (y > 0) * W] + E[i + (y < H - 1) * W] - 2 * c);
        T[i] = Math.min(2.4, v * decay);
      }
      [E, T] = [T, E];
      for (let i = 0, j = 0; i < E.length; i++, j += 4) {
        const k = Math.min(255, (E[i] / 2.4) * 255) | 0;
        img.data[j] = LUT[k * 3]; img.data[j + 1] = LUT[k * 3 + 1]; img.data[j + 2] = LUT[k * 3 + 2]; img.data[j + 3] = 255;
      }
      fctx.putImageData(img, 0, 0);
      for (const g of regions) { g.ctx.clearRect(0, 0, g.cv.width, g.cv.height); g.ctx.drawImage(field, g.x, g.y, g.w, g.h, 0, 0, g.cv.width, g.cv.height); }
      raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !raf) { last = 0; raf = requestAnimationFrame(frame); } else if (!e.isIntersecting) { cancelAnimationFrame(raf); raf = 0; } });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, [cell, photos.length]);

  return (
    <div className="ma-light-leak">
      <div className="ll-seg" role="group" aria-label="Film speed">
        {[100, 400, 1600].map((v) => <button key={v} type="button" aria-pressed={iso === v} onClick={() => setIso(v)}>{v}</button>)}
      </div>
      <div className="ll-film" ref={film}>
        <div className="ll-frames">
          {photos.map((p, i) => (
            <figure key={p.src} className={`ll-frame f${i + 1}`} tabIndex={0}>
              <img src={p.src} alt={p.alt} />
              <canvas aria-hidden="true" />
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}
