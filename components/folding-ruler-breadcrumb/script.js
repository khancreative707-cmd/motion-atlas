import { clamp, reduced } from "../../js/core.js";

// Folding Ruler Breadcrumb — N hinged segments of fixed length L. Joint i (1..N−1) joins segment i−1 to i; its fold
// angle φ ∈ [0, π] turns segment i by s_i·φ relative to i−1, with s alternating so the rule zigzags flat when folded.
// Joint dynamics: spring to target (0 open / π folded) + damping + detent τ = −k·sin 4φ (clicks at 0°, 90°, 180°),
// hard stops at both ends. Gating: unfolding runs root→tip, folding runs tip→root, each joint waiting for its neighbour.

const N = 5;
const TREE = { label: "Home", title: "Home", kids: [
  { label: "Work", title: "Work", kids: [
    { label: "Atlas", title: "Motion Atlas", kids: [
      { label: "Lab", title: "Originals lab", kids: [
        { label: "Arch", title: "Architecture set", kids: [] },
        { label: "Optics", title: "Optics set", kids: [] },
        { label: "Nature", title: "Nature set", kids: [] } ] },
      { label: "Docs", title: "Docs", kids: [] },
      { label: "Tokens", title: "Tokens", kids: [] } ] },
    { label: "Cafe", title: "Chaatos cafe", kids: [ { label: "Menu", title: "Menu, v3", kids: [ { label: "Print", title: "Print files", kids: [] } ] } ] } ] },
  { label: "Notes", title: "Notes", kids: [ { label: "2026", title: "2026", kids: [ { label: "Dec", title: "December", kids: [] } ] } ] },
  { label: "Photos", title: "Photos", kids: [] } ] };

export default function mount(root) {
  const host = root.querySelector(".ma-folding-ruler-breadcrumb");
  if (!host) return () => {};
  const $ = (s) => host.querySelector(s);
  const bench = $("[data-fr-bench]"), ruleEl = $("[data-fr-rule]"), list = $("[data-fr-list]"), here = $("[data-fr-here]");
  const depthEl = $("[data-fr-depth]"), up = $("[data-fr-up]"), metaEl = $("[data-fr-meta]"), live = $("[data-fr-live]");
  const RM = reduced();
  const offs = []; const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  const segs = Array.from({ length: N }, (_, i) => {
    const li = document.createElement("li"), b = document.createElement("button"); b.type = "button"; b.className = "fr-seg";
    b.innerHTML = `<span class="fr-cm">${(i + 1) * 20}</span><span class="fr-lbl"></span>`; li.appendChild(b); ruleEl.appendChild(li);
    return { li, b, lbl: b.lastElementChild };
  });
  const PHI = new Float64Array(N).fill(Math.PI), W = new Float64Array(N), TGT = new Float64Array(N).fill(Math.PI);
  let path = [TREE], L = 120, H = 34, base = 150, raf = 0, last = 0, visible = true;

  const layout = () => {
    const w = bench.clientWidth, narrow = w < 560; H = narrow ? 30 : 34;
    L = clamp((w - 24) / N, 52, 150); base = bench.clientHeight - (narrow ? 30 : 34);
    segs.forEach((s) => { s.b.style.width = L + "px"; }); render();
  };
  const render = () => {
    let x = 12, y = base, dir = 0;
    for (let i = 0; i < N; i++) {
      if (i > 0) dir += (i % 2 ? -1 : 1) * PHI[i];
      segs[i].b.style.transform = `translate3d(${x.toFixed(2)}px,${(y - H / 2).toFixed(2)}px,0) rotate(${dir.toFixed(4)}rad)`;
      x += Math.cos(dir) * L; y += Math.sin(dir) * L;
    }
  };

  const step = (h) => {
    const d = path.length;
    for (let i = 1; i < N; i++) {
      let gate = 1;
      if (TGT[i] === 0) gate = i === 1 || PHI[i - 1] < 0.7 ? 1 : 0;                 // root → tip
      else for (let j = i + 1; j < N; j++) if (TGT[j] === Math.PI && PHI[j] < 2.5) { gate = 0; break; } // tip → root
      const k = 70, a = gate * k * (TGT[i] - PHI[i]) - 2 * Math.sqrt(k) * 0.62 * W[i] - 5 * Math.sin(4 * PHI[i]);
      W[i] += a * h; PHI[i] += W[i] * h;
      if (PHI[i] < 0) { PHI[i] = 0; if (W[i] < 0) W[i] = -W[i] * 0.28; }
      if (PHI[i] > Math.PI) { PHI[i] = Math.PI; if (W[i] > 0) W[i] = -W[i] * 0.22; }
    }
    void d;
  };
  const tick = (now) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016); last = now;
    for (let k = 0; k < 4; k++) step(dt / 4);
    render();
    let done = true; for (let i = 1; i < N; i++) if (Math.abs(PHI[i] - TGT[i]) > 0.002 || Math.abs(W[i]) > 0.02) { done = false; break; }
    if (done) { for (let i = 1; i < N; i++) { PHI[i] = TGT[i]; W[i] = 0; } render(); last = 0; return; }
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); };

  const sync = (announce) => {
    const d = path.length, node = path[d - 1];
    for (let i = 1; i < N; i++) TGT[i] = i < d ? 0 : Math.PI;
    segs.forEach((s, i) => {
      const vis = i < d;
      if (vis) s.lbl.textContent = path[i].label;
      s.b.classList.toggle("is-folded", !vis); s.b.tabIndex = vis ? 0 : -1;
      s.li.setAttribute("aria-hidden", String(!vis)); s.li.style.zIndex = String(vis ? 20 + i : 10 - i);
      if (i === d - 1) s.b.setAttribute("aria-current", "page"); else s.b.removeAttribute("aria-current");
      s.b.setAttribute("aria-label", vis ? (i === d - 1 ? `${path[i].title}, current folder` : `Go to ${path[i].title}`) : "");
    });
    here.textContent = node.title; depthEl.textContent = `level 0${d} · ${path.map((p) => p.label.toLowerCase()).join(" / ")}`;
    metaEl.textContent = `unfolded · ${(d * 0.2).toFixed(1)} m`; up.disabled = d === 1;
    list.innerHTML = node.kids.length ? "" : `<li class="fr-empty">nothing deeper. the rule has run out of folders.</li>`;
    node.kids.forEach((k, i) => {
      const li = document.createElement("li"), b = document.createElement("button"); b.type = "button"; b.className = "fr-row";
      b.innerHTML = `${k.title}<span>${k.kids.length ? `${k.kids.length} folder${k.kids.length > 1 ? "s" : ""}` : "empty"}</span>`;
      b.dataset.k = i; li.appendChild(b); list.appendChild(li);
    });
    if (!RM && announce) [here, list].forEach((el) => { el.classList.remove("is-in"); void el.offsetWidth; el.classList.add("is-in"); });
    if (announce) {
      live.textContent = `${node.title}. Path: ${path.map((p) => p.title).join(", ")}.`;
      host.dispatchEvent(new CustomEvent("fr:navigate", { bubbles: true, detail: { path: path.map((p) => p.label), depth: d } }));
    }
    if (RM) { for (let i = 1; i < N; i++) { PHI[i] = TGT[i]; W[i] = 0; } render(); } else wake();
  };
  const goDepth = (d) => { if (d < 1 || d === path.length) return; path = path.slice(0, d); sync(true); };

  segs.forEach((s, i) => on(s.b, "click", () => goDepth(i + 1)));
  on(list, "click", (e) => {
    const b = e.target.closest(".fr-row"); if (!b) return;
    const node = path[path.length - 1].kids[+b.dataset.k]; if (!node || path.length >= N) return;
    path = [...path, node]; sync(true);
    requestAnimationFrame(() => (list.querySelector(".fr-row") || up).focus({ preventScroll: true }));
  });
  on(up, "click", () => goDepth(path.length - 1));
  on(host, "keydown", (e) => { if (e.key === "Backspace" && !e.target.closest("input,textarea")) { e.preventDefault(); goDepth(path.length - 1); } });

  const ro = new ResizeObserver(layout); ro.observe(bench);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) wake(); });

  path = [TREE, TREE.kids[0], TREE.kids[0].kids[0]];
  sync(false); for (let i = 1; i < N; i++) PHI[i] = TGT[i]; layout();
  return () => { offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); raf = 0; ruleEl.innerHTML = ""; list.innerHTML = ""; };
}
