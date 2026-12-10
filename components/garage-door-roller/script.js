import { clamp, reduced } from "../../js/core.js";

// Garage Door Roller — door travel s ∈ [0,1] (fraction of the opening), velocity v (1/s).
// Counterbalanced: no net gravity mid-travel; spring over-wind bias pulls the last 12% open or shut.
// Friction: Coulomb + viscous (a balanced door stays where you leave it). Hand: stiff spring to the finger.
// Opener: S-curve velocity profile v_cmd = dir·min(VMAX, √(2·A·dist), ramp) chased by the drive.
// Track: straight up to A = H − 0.7·ph, then a quarter arc (radius r) back into the header; each panel's centre
// on the arc sets its rotateX(α), lift r·sin α and depth r(1 − cos α), so panels tip away one after another.
// Closing impact squashes the bottom seal (spring) and rebounds a little.

const N = 5, VMAX = 0.42, ACC = 1.1;

export default function mount(root) {
  const host = root.querySelector(".ma-garage-door-roller");
  if (!host) return () => {};
  const $ = (s) => host.querySelector(s);
  const opening = $("[data-gd-opening]"), doorEl = $("[data-gd-door]"), handle = $("[data-gd-handle]"), behind = $("[data-gd-behind]");
  const remote = $("[data-gd-remote]"), remoteT = $("[data-gd-remote-t]"), metaEl = $("[data-gd-meta]"), live = $("[data-gd-live]"), shot = $("[data-gd-shot]");
  const RM = reduced();
  const offs = []; const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  shot.style.backgroundImage = `url(${new URL("../../assets/img/chrome.webp", import.meta.url).href})`;

  const panels = Array.from({ length: N }, (_, i) => {
    const p = document.createElement("div"); p.className = "gd-panel";
    if (i === N - 1) p.innerHTML = `<span class="gd-win"><i></i><i></i><i></i><i></i><i></i><i></i></span>`;
    if (i === 0) p.innerHTML = `<span class="gd-seal"></span>`;
    doorEl.appendChild(p); return p;
  });
  const seal = panels[0].querySelector(".gd-seal");

  let H = 330, ph = 66, r = 50, s = 0, v = 0, drive = 0, vcmd = 0, raf = 0, last = 0, visible = true, drag = null, sq = 0, sqv = 0, target = null, lastRest = "0";

  const layout = () => { H = opening.clientHeight; ph = H / N; r = ph * 0.9; panels.forEach((p) => { p.style.height = ph + 1 + "px"; }); render(); };
  const render = () => {
    const A = H - ph * 0.7;
    for (let i = 0; i < N; i++) {
      const Lc = s * H + (i + 0.5) * ph; let y, z = 0, a = 0;
      if (Lc <= A) y = H - Lc;
      else { const u = Lc - A, arcLen = (Math.PI / 2) * r; a = Math.min(Math.PI / 2, u / r); y = H - A - r * Math.sin(a); z = -(r - r * Math.cos(a)); if (u > arcLen) { z -= u - arcLen; } }
      panels[i].style.transform = `translate3d(0,${(y - ph / 2).toFixed(2)}px,${z.toFixed(2)}px) rotateX(${a.toFixed(4)}rad)`;
      panels[i].style.setProperty("--gd-shade", (Math.sin(a) * 0.55).toFixed(3));
    }
    seal.style.setProperty("--gd-squash", (1 - sq).toFixed(3));
    handle.style.transform = `translate3d(0,${Math.max(4, H - s * H - ph * 0.62 - 22).toFixed(2)}px,0)`;
    const pct = Math.round(s * 100);
    handle.setAttribute("aria-valuenow", String(pct)); handle.setAttribute("aria-valuetext", `${pct}% open`);
    metaEl.textContent = `${pct < 1 ? "shut" : pct > 99 ? "open" : "travelling"} · ${pct}%`;
    shot.style.setProperty("--gd-lit", (0.35 + s * 0.65).toFixed(3));
  };

  const step = (h) => {
    let a;
    const bias = s < 0.12 ? -0.9 * (0.12 - s) / 0.12 : s > 0.88 ? 0.9 * (s - 0.88) / 0.12 : 0;
    if (drag) a = 260 * (drag.s - s) - 2 * Math.sqrt(260) * 0.9 * v;
    else if (drive) {
      const dist = drive > 0 ? 1 - s : s, want = drive * Math.min(VMAX, Math.sqrt(2 * ACC * Math.max(0, dist)) + 0.02);
      vcmd += clamp(want - vcmd, -ACC * h * 1.6, ACC * h * 1.6);
      a = 40 * (vcmd - v);
      if (dist < 0.002) { drive = 0; vcmd = 0; running(false); }
    } else a = bias - 2.2 * v - (Math.abs(v) > 0.003 ? Math.sign(v) * 0.6 : 0);
    v += a * h;
    if (!drag && !drive && Math.abs(v) < 0.6 * h * 1.2 && Math.abs(bias) < 0.6) v = 0;
    s += v * h;
    if (s < 0) { if (v < -0.06) { sqv += -v * 30; } s = 0; v = v < 0 ? -v * 0.18 : v; }
    if (s > 1) { s = 1; v = v > 0 ? -v * 0.12 : v; }
    if (!drag && !drive && ((s >= 1 && v <= 0.03 && bias > 0) || (s <= 0 && v >= -0.03 && bias <= 0 && sqv === sqv)) && Math.abs(v) < 0.03) { v = 0; s = s >= 1 ? 1 : 0; }
    sqv += (-500 * sq - 2 * Math.sqrt(500) * 0.35 * sqv) * h; sq = clamp(sq + sqv * h, -0.3, 0.6);
  };
  const tick = (now) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016); last = now;
    for (let k = 0; k < 4; k++) step(dt / 4);
    render();
    const rest = !drag && !drive && v === 0 && Math.abs(sq) < 0.003 && Math.abs(sqv) < 0.05 && (s === 0 || s === 1 || (s > 0.12 && s < 0.88));
    if (rest) { sq = sqv = 0; render(); settled(); last = 0; return; }
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); };
  const running = (on2) => host.classList.toggle("is-running", on2);
  const syncRemote = () => { const opening2 = drive ? drive < 0 : s > 0.5; remoteT.textContent = drive ? "Stop" : opening2 ? "Close" : "Open"; remote.setAttribute("aria-label", drive ? "Stop the door" : opening2 ? "Close the door" : "Open the door"); };
  const settled = () => {
    const pct = Math.round(s * 100), key = String(pct); syncRemote();
    if (s > 0.5) behind.removeAttribute("inert"); else behind.setAttribute("inert", "");
    if (key === lastRest) return; lastRest = key;
    live.textContent = pct >= 100 ? "Door open. Chrome collection revealed." : pct <= 0 ? "Door shut." : `Door held at ${pct}% open.`;
    host.dispatchEvent(new CustomEvent("gd:change", { bubbles: true, detail: { open: pct >= 100, percent: pct } }));
  };
  const goTo = (t) => {
    t = clamp(t, 0, 1);
    if (RM) { s = t; v = 0; drive = 0; render(); settled(); return; }
    drag = null; drive = 0; target = t;
    // a short hand-assisted move: model as a drag toward t that releases on arrival
    drag = { s: t, id: -1 }; wake();
    clearTimeout(target); target = setTimeout(() => { if (drag && drag.id === -1) { drag = null; wake(); } }, 700);
  };

  on(remote, "click", () => {
    if (drive) { drive = 0; vcmd = 0; running(false); syncRemote(); wake(); return; }
    const dir = s > 0.5 ? -1 : 1;
    if (RM) { s = dir > 0 ? 1 : 0; render(); settled(); return; }
    drag = null; drive = dir; vcmd = v; running(true); syncRemote(); wake();
  });

  on(handle, "pointerdown", (e) => {
    if (e.button > 0) return; drive = 0; running(false);
    drag = { id: e.pointerId, y0: e.clientY, s0: s, s }; handle.classList.add("is-grab");
    try { handle.setPointerCapture(e.pointerId); } catch (_) {} syncRemote(); wake();
  });
  on(handle, "pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return; drag.s = clamp(drag.s0 + (drag.y0 - e.clientY) / H, -0.02, 1.02);
    if (RM) { s = clamp(drag.s, 0, 1); render(); return; } wake();
  });
  const up = (e) => { if (!drag || drag.id !== e.pointerId) return; drag = null; handle.classList.remove("is-grab"); if (RM) settled(); else wake(); };
  on(handle, "pointerup", up); on(handle, "pointercancel", up);
  on(handle, "keydown", (e) => {
    const m = { ArrowUp: 0.1, ArrowRight: 0.1, ArrowDown: -0.1, ArrowLeft: -0.1, PageUp: 0.3, PageDown: -0.3 }[e.key];
    if (m) { e.preventDefault(); goTo(Math.round((s + m) * 10) / 10); }
    else if (e.key === "Home") { e.preventDefault(); goTo(0); } else if (e.key === "End") { e.preventDefault(); goTo(1); }
  });

  const ro = new ResizeObserver(layout); ro.observe(opening);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) wake(); });
  layout(); syncRemote();
  return () => { offs.forEach((f) => f()); clearTimeout(target); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); raf = 0; doorEl.innerHTML = ""; host.classList.remove("is-running"); };
}
