import { loopWhileVisible, reduced } from "../../js/core.js";

// Words prefixed with * render in the editorial serif italic.
const parse = (w) => (w[0] === "*" ? { text: w.slice(1), it: true } : { text: w, it: false });
const pad = (n) => String(n).padStart(2, "0");

export default function mount(root) {
  const host = root.querySelector(".ma-gooey-morph-text");
  if (!host) return () => {};
  const a = host.querySelector(".gm-a"), b = host.querySelector(".gm-b");
  const live = host.querySelector("[data-gm-live]"), dotsEl = host.querySelector("[data-gm-dots]");
  const toggle = host.querySelector(".gm-toggle"), wrap = host.querySelector(".gm-text");
  const toggleLabel = host.querySelector(".gm-toggle-l"), tc = host.querySelector("[data-gm-tc]");
  const words = (host.dataset.words || "Design,Motion").split(",").map((w) => w.trim()).filter(Boolean).map(parse);
  const morphDur = parseFloat(host.dataset.morph) || 1.1;
  const hold = parseFloat(host.dataset.hold) || 1.6;
  const calm = reduced();

  dotsEl.innerHTML = "";
  const dots = words.map((w) => { const s = document.createElement("span"); s.textContent = w.text; dotsEl.append(s); return s; });
  let idx = 0, phase = "hold", t = 0, last = null, paused = false, clock = 0;

  const paint = (el, w) => { el.textContent = w.text; el.classList.toggle("gm-it", w.it); };
  const show = () => {
    paint(a, words[idx]); paint(b, words[(idx + 1) % words.length]);
    live.textContent = words[idx].text;
    dots.forEach((d, i) => d.toggleAttribute("data-on", i === idx));
  };
  const set = (el, f) => {
    if (calm) { el.style.filter = ""; el.style.opacity = f; return; }
    f = Math.max(f, 1e-4);
    el.style.filter = f >= 1 ? "" : `blur(${Math.min(8 / f - 8, 100)}px)`;
    el.style.opacity = `${Math.pow(f, 0.4) * 100}%`;
  };
  const rest = () => { set(a, 1); b.style.opacity = "0"; b.style.filter = ""; };
  show(); rest();

  let lastTc = "";
  const stop = loopWhileVisible(host, (time) => {
    const dt = last == null ? 0 : Math.min(0.05, time - last);
    last = time;
    if (paused) return;
    t += dt; clock += dt;
    if (tc) { // film timecode at 24fps, written only when it changes
      const f = Math.floor(clock * 24), s = Math.floor(clock);
      const str = `00:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}:${pad(f % 24)}`;
      if (str !== lastTc) { tc.textContent = str; lastTc = str; }
    }
    if (phase === "hold") {
      host.style.setProperty("--gm-p", Math.min(1, t / hold).toFixed(3));
      if (t >= hold) { phase = "morph"; t = 0; if (!calm) wrap.classList.add("is-morphing"); }
      return;
    }
    const f = Math.min(1, t / (calm ? 0.5 : morphDur));
    host.style.setProperty("--gm-p", (1 - f).toFixed(3));
    // ease the fraction so the melt starts slow and settles softly
    const e = f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2;
    set(b, e); set(a, 1 - e);
    if (f >= 1) { idx = (idx + 1) % words.length; show(); rest(); phase = "hold"; t = 0; wrap.classList.remove("is-morphing"); }
  });

  const onToggle = () => {
    paused = !paused;
    toggle.setAttribute("aria-pressed", String(paused));
    toggle.setAttribute("aria-label", paused ? "Resume morphing" : "Pause morphing");
    if (toggleLabel) toggleLabel.textContent = paused ? "Play" : "Pause";
  };
  toggle.addEventListener("click", onToggle);
  return () => { stop(); toggle.removeEventListener("click", onToggle); host.style.removeProperty("--gm-p"); };
}
