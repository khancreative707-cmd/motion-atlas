import { loopWhileVisible, reduced, finePointer, clamp } from "../../js/core.js";

export default function mount(root) {
  const host = root.querySelector(".ma-variable-wave");
  const text = host && host.querySelector("[data-variable-wave]");
  if (!text) return () => {};
  const min = parseFloat(host.dataset.min) || 200, max = parseFloat(host.dataset.max) || 900;
  const radius = parseFloat(host.dataset.radius) || 150;
  const peakEl = host.querySelector("[data-vw-peak]"), modeEl = host.querySelector("[data-vw-mode]");
  const full = [...text.querySelectorAll(".vw-line")].map((l) => l.textContent.trim()).join(" ");
  const originalHTML = text.innerHTML;
  text.setAttribute("aria-label", full);

  // split each line into letter spans
  const letters = [];
  text.querySelectorAll(".vw-line").forEach((line) => {
    const s = line.textContent.trim();
    line.textContent = "";
    line.setAttribute("aria-hidden", "true");
    for (const ch of s) {
      const el = document.createElement("span");
      el.className = "vw-ch";
      el.textContent = ch === " " ? "\u00a0" : ch;
      line.append(el);
      letters.push({ el, w: min, cx: 0, cy: 0, lastW: -1 });
    }
  });

  if (reduced()) {
    if (modeEl) modeEl.textContent = "Reduced motion";
    return () => { text.innerHTML = originalHTML; text.removeAttribute("aria-label"); };
  }

  // cache letter centres in host space (measured at rest, refreshed on resize)
  const measure = () => {
    const hr = host.getBoundingClientRect();
    letters.forEach((l) => { const r = l.el.getBoundingClientRect(); l.cx = r.left - hr.left + r.width / 2; l.cy = r.top - hr.top + r.height / 2; });
  };
  measure();
  const ro = new ResizeObserver(() => measure());
  ro.observe(host);

  const fine = finePointer();
  let px = null, py = null, lastMove = -10, now = 0, waveMix = fine ? 0 : 1;
  if (modeEl) modeEl.textContent = fine ? "Hover the words" : "Auto wave · drag to steer";
  const onMove = (e) => {
    const r = host.getBoundingClientRect();
    px = e.clientX - r.left; py = e.clientY - r.top; lastMove = now;
  };
  const onLeave = () => { px = py = null; };
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerleave", onLeave);
  host.addEventListener("pointercancel", onLeave);

  let last = 0;
  const stop = loopWhileVisible(host, (t) => {
    const dt = Math.min(0.05, t - last || 0.016); last = t; now = t;
    // blend to the ambient wave when nobody is steering
    const steering = px !== null && now - lastMove < (fine ? 1e9 : 1.2);
    waveMix += ((steering ? 0 : 1) - waveMix) * Math.min(1, dt * 2.5);
    const k = 1 - Math.exp(-dt * 14); // frame-rate independent smoothing
    const hw = host.clientWidth || 1;
    let peak = min;
    for (const l of letters) {
      let p = 0;
      if (px !== null) { const d = Math.hypot(l.cx - px, (l.cy - py) * 1.3); p = Math.exp(-(d * d) / (radius * radius)); }
      const phase = (l.cx / hw) * Math.PI * 2.2 - t * 2.1 + l.cy * 0.004;
      const wave = Math.pow(0.5 + 0.5 * Math.sin(phase), 3);
      const f = clamp(p * (1 - waveMix) + wave * waveMix, 0, 1);
      l.w += (min + (max - min) * f - l.w) * k;
      if (l.w > peak) peak = l.w;
      const w = Math.round(l.w);
      if (Math.abs(w - l.lastW) < 2) continue;
      l.lastW = w;
      const n = (w - min) / (max - min);
      const s = l.el.style;
      s.fontWeight = w;
      s.fontVariationSettings = `"wght" ${w}`;
      s.webkitTextStroke = `${(n * 0.022).toFixed(4)}em currentColor`;
      s.transform = `translateY(${(-n * 0.035).toFixed(4)}em)`;
      s.color = `color-mix(in oklch, var(--ma-fg) ${Math.round(55 + n * 45)}%, var(--ma-fg-subtle))`;
    }
    if (peakEl) peakEl.textContent = Math.round(peak);
  });

  return () => {
    stop(); ro.disconnect();
    host.removeEventListener("pointermove", onMove);
    host.removeEventListener("pointerleave", onLeave);
    host.removeEventListener("pointercancel", onLeave);
    text.innerHTML = originalHTML; text.removeAttribute("aria-label");
  };
}
