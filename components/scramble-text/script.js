import { reduced } from "../../js/core.js";

export const CHARSETS = {
  alpha: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  hex: "0123456789ABCDEF",
  binary: "01",
  symbols: "!<>-_\\/[]{}=+*^?#%&$@",
};
const LABELS = { alpha: "A–Z", hex: "0–F", binary: "0/1", symbols: "#%&" };
const esc = (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c);

export default function mount(root) {
  const host = root.querySelector(".ma-scramble-text") || root;
  const label = root.querySelector("[data-sc-charset]");
  const items = [...root.querySelectorAll("[data-scramble]")].map((el) => {
    const text = el.textContent;
    el.textContent = "";
    const sr = document.createElement("span"); sr.className = "sc-sr"; sr.textContent = text;
    const vis = document.createElement("span"); vis.setAttribute("aria-hidden", "true"); vis.textContent = text;
    el.append(sr, vis);
    return { el, text, vis, job: null };
  });
  const charset = () => CHARSETS[host.dataset.charset] || host.dataset.charset || CHARSETS.alpha;

  let raf = 0, lastFrame = 0;
  const active = new Set();
  const frame = (t) => {
    raf = 0;
    if (t - lastFrame >= 33) {
      lastFrame = t;
      const cs = charset();
      for (const it of active) {
        const j = it.job, e = t - j.start;
        if (e < 0) continue;
        let html = "", done = true;
        for (let i = 0; i < it.text.length; i++) {
          const ch = it.text[i];
          if (ch === " " || e >= j.reveal[i]) html += esc(ch);
          else { done = false; html += `<span class="sc-dud">${esc(cs[(Math.random() * cs.length) | 0])}</span>`; }
        }
        it.vis.innerHTML = html;
        if (done) { it.vis.textContent = it.text; it.job = null; active.delete(it); }
      }
    }
    if (active.size) raf = requestAnimationFrame(frame);
  };

  const run = (it, delay = 0) => {
    if (reduced()) { it.vis.textContent = it.text; return; }
    if (it.job && performance.now() - it.job.start < 200) return; // already churning
    const dur = parseFloat(it.el.dataset.duration) || 900;
    const n = it.text.length;
    // left-to-right reveal with a little jitter so it feels decoded, not typed
    const reveal = Array.from({ length: n }, (_, i) => (i / Math.max(1, n - 1)) * dur * 0.75 + Math.random() * dur * 0.25 + 120);
    it.job = { start: performance.now() + delay, reveal };
    active.add(it);
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const runAll = () => items.forEach((it, i) => run(it, i * 70));

  const offs = [];
  const on = (el, ev, fn) => { el.addEventListener(ev, fn); offs.push(() => el.removeEventListener(ev, fn)); };
  items.forEach((it) => {
    const trigger = it.el.closest(".sc-row") || it.el;
    on(trigger, "pointerenter", (e) => { if (e.pointerType !== "touch") run(it); });
    on(trigger, "focus", () => run(it));
    on(trigger, "click", () => run(it));
  });
  on(root, "click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.setCharset) {
      host.dataset.charset = b.dataset.setCharset;
      root.querySelectorAll("[data-set-charset]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if (label) label.textContent = LABELS[b.dataset.setCharset];
      runAll();
    } else if (b.classList.contains("sc-rerun")) runAll();
  });

  runAll();
  return () => {
    offs.forEach((f) => f());
    cancelAnimationFrame(raf); raf = 0; active.clear();
    items.forEach((it) => { it.el.textContent = it.text; });
  };
}
