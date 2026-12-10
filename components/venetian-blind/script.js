import { clamp, reduced } from "../../js/core.js";

// Venetian Blind — slat i is a damped spring chasing slat i-1 (slat 0 chases the cord's target), so a turn is a wave
// travelling down the chain. Angles are degrees about each slat's horizontal axis; 180° per picture. Each slat has two
// faces; the hidden face is given the next picture before the turn starts.

const PICS = [
  { src: new URL("../../assets/img/dunes.webp", import.meta.url).href, t: "Dunes" }, { src: new URL("../../assets/img/ocean.webp", import.meta.url).href, t: "Ocean" },
  { src: new URL("../../assets/img/forest.webp", import.meta.url).href, t: "Forest" }, { src: new URL("../../assets/img/night.webp", import.meta.url).href, t: "Night" },
];

export default function mount(root) {
  const host = root.querySelector(".ma-venetian-blind");
  if (!host) return () => {};
  const win = host.querySelector("[data-vb-window]"), wrap = host.querySelector("[data-vb-slats]"), cord = host.querySelector("[data-vb-cord]");
  const dots = host.querySelector("[data-vb-dots]"), capEl = host.querySelector("[data-vb-cap]"), idxEl = host.querySelector("[data-vb-index]");
  const N = clamp(parseInt(host.dataset.vbSlats || "16", 10) || 16, 6, 28), RM = reduced();
  const offs = []; const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  const slats = [], A = new Float32Array(N), V = new Float32Array(N);
  let n = 0, target = 0, H = 1, W = 1, raf = 0, visible = true, last = 0, drag = null, cordPull = 0;
  const mod = (i) => ((i % PICS.length) + PICS.length) % PICS.length;

  for (let i = 0; i < N; i++) {
    const s = document.createElement("div"); s.className = "vb-slat"; s.innerHTML = '<div class="vb-face a"></div><div class="vb-face b"></div>';
    wrap.appendChild(s); slats.push({ el: s, a: s.children[0], b: s.children[1] });
  }
  const setFace = (idx, pic) => slats.forEach((s) => { (idx % 2 === 0 ? s.a : s.b).style.backgroundImage = `url(${PICS[pic].src})`; });
  const layout = () => {
    const r = win.getBoundingClientRect(); W = r.width; H = r.height; const h = H / N;
    slats.forEach((s, i) => { s.el.style.top = i * h + "px"; s.el.style.height = h + "px";
      [s.a, s.b].forEach((f) => { f.style.backgroundSize = `${W}px ${H}px`; f.style.backgroundPosition = `0 ${-i * h}px`; }); });
  };
  setFace(0, 0); setFace(1, 1);

  const render = () => {
    for (let i = 0; i < N; i++) {
      const a = A[i], s = slats[i], c = Math.cos((a * Math.PI) / 180);
      s.el.style.transform = `rotateX(${-a}deg)`;
      s.el.style.setProperty("--vb-shade", ((1 - Math.abs(c)) * 0.6).toFixed(3));
    }
    cord.firstElementChild.style.transform = `translateX(-50%) scaleY(${1 + cordPull / 300})`;
    cord.lastElementChild.style.transform = `translate(-50%, ${cordPull}px)`;
  };
  const settled = () => { for (let i = 0; i < N; i++) if (Math.abs(A[i] - target) > 0.05 || Math.abs(V[i]) > 0.5) return false; return true; };
  const tick = (now) => {
    raf = 0; if (!visible || document.hidden) { last = 0; raf = requestAnimationFrame(tick); return; }
    const dt = Math.min(0.032, last ? (now - last) / 1000 : 0.016); last = now;
    const steps = 2, h = dt / steps;
    for (let k = 0; k < steps; k++) for (let i = 0; i < N; i++) {
      const lead = i === 0 ? target : A[i - 1], ks = i === 0 ? 160 : 230 - i * 2, c = 2 * Math.sqrt(ks) * 0.52;
      V[i] += (ks * (lead - A[i]) - c * V[i]) * h; A[i] += V[i] * h;
    }
    cordPull += ((drag ? drag.pull : 0) - cordPull) * 0.25;
    render();
    if (settled() && !drag && Math.abs(cordPull) < 0.3) { for (let i = 0; i < N; i++) { A[i] = target; V[i] = 0; } cordPull = 0; render(); last = 0; return; }
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };

  const sync = () => {
    dots.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(i === mod(n))));
    idxEl.textContent = `${String(mod(n) + 1).padStart(2, "0")} / ${String(PICS.length).padStart(2, "0")}`;
    capEl.innerHTML = `<b>${PICS[mod(n)].t}</b> · <i>seen through the blinds</i>`;
    host.dispatchEvent(new CustomEvent("vb:change", { bubbles: true, detail: { index: mod(n), title: PICS[mod(n)].t } }));
  };
  const go = (to) => {
    if (to === n) return;
    n = to; setFace(n, mod(n)); target = n * 180;
    if (RM) { A.fill(target); V.fill(0); render(); win.animate?.([{ opacity: 0.2 }, { opacity: 1 }], { duration: 250 }); }
    else wake();
    sync();
  };
  const step = (d) => { go(n + d); if (!RM) { cordPull = d > 0 ? 26 : -8; wake(); } };

  PICS.forEach((p, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "vb-dot"; b.textContent = String(i + 1); b.setAttribute("aria-label", `Show ${p.t}`);
    on(b, "click", () => { const d = i - mod(n); if (d) go(n + (d > 0 ? d : d + PICS.length)); }); dots.appendChild(b);
  });

  // drag the glass or the cord: vertical travel turns the slats; release past a threshold commits one picture
  const down = (e) => {
    if (e.button > 0) return; drag = { y: e.clientY, base: n * 180, pull: 0, id: e.pointerId, moved: false }; win.classList.add("is-drag");
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {}
  };
  const move = (e) => {
    if (!drag || e.pointerId !== drag.id) return; const dy = e.clientY - drag.y; if (Math.abs(dy) > 4) drag.moved = true;
    if (RM) return; target = drag.base + clamp(dy / (H * 0.6), -1, 1) * 180; drag.pull = clamp(dy * 0.4, -10, 34); wake();
  };
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return; const dy = e.clientY - drag.y, d = drag; drag = null; win.classList.remove("is-drag");
    const dir = dy > H * 0.18 ? 1 : dy < -H * 0.18 ? -1 : 0; target = d.base; if (!RM) wake();
    if (dir) step(dir); else if (!d.moved && e.currentTarget === cord) step(1);
  };
  [win, cord].forEach((el) => { on(el, "pointerdown", down); on(el, "pointermove", move); on(el, "pointerup", up); on(el, "pointercancel", up); });
  on(cord, "keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); step(1); } });
  on(win, "keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); step(-1); }
  });

  const ro = new ResizeObserver(layout); ro.observe(win);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; }); io.observe(host);
  layout(); render(); sync();
  return () => { offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); raf = 0; wrap.innerHTML = ""; dots.innerHTML = ""; };
}
