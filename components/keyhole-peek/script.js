import { clamp, reduced } from "../../js/core.js";

// Keyhole Peek — world in SVG units (viewBox 600×660, origin at the keyhole).
// Cover: pendulum on a pivot above the hole, θ'' = −(g/l)·sin θ − c·θ' (+ finger spring while dragged).
// Lean-in z ∈ [0,1] on a spring. Eye distance d = D0·(1 − 0.94·z); the door (at distance d) is drawn at scale D0/d,
// the room (at distance d + R) at (D0 + R)/(d + R), so near things grow far faster: near–far parallax.
// Look direction: eye offset e (pointer, springy) shifts the room opposite to the eye, more as you get closer.

const D0 = 1, ROOMD = 3.2, HOLE = "M -7 -4 A 15 15 0 1 1 7 -4 L 11 30 L -11 30 Z";

export default function mount(root) {
  const host = root.querySelector(".ma-keyhole-peek");
  if (!host) return () => {};
  const $ = (s) => host.querySelector(s);
  const doorEl = $("[data-kh-door]"), svg = $("[data-kh-svg]"), hole = $("[data-kh-hole]"), coverBtn = $("[data-kh-coverbtn]");
  const metaEl = $("[data-kh-meta]"), live = $("[data-kh-live]");
  const RM = reduced(), uid = "kh" + Math.random().toString(36).slice(2, 7);
  const offs = []; const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const room = new URL("../../assets/img/hall.webp", import.meta.url).href;

  svg.innerHTML = `<defs>
      <clipPath id="${uid}-c"><path data-kh-clip d="${HOLE}"/></clipPath>
      <radialGradient id="${uid}-v" cx="50%" cy="50%" r="55%"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".85"/></radialGradient>
      <radialGradient id="${uid}-g" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffe7b0" stop-opacity=".55"/><stop offset="100%" stop-color="#ffe7b0" stop-opacity="0"/></radialGradient>
    </defs>
    <g data-kh-near>
      <rect class="kh-wood" x="-900" y="-900" width="1800" height="1800"/>
      <rect class="kh-panel" x="-170" y="-215" width="340" height="140" rx="6"/><rect class="kh-panel-hi" x="-167" y="-212" width="334" height="134" rx="5"/>
      <rect class="kh-panel" x="-170" y="75" width="340" height="140" rx="6"/><rect class="kh-panel-hi" x="-167" y="78" width="334" height="134" rx="5"/>
      <circle data-kh-glow r="70" fill="url(#${uid}-g)" opacity="0"/>
      <rect class="kh-plate" x="-34" y="-62" width="68" height="132" rx="34"/><rect class="kh-plate-hi" x="-31" y="-59" width="62" height="126" rx="31"/>
      <path class="kh-black" d="${HOLE}"/>
    </g>
    <g clip-path="url(#${uid}-c)" data-kh-far-wrap>
      <g data-kh-far><image href="${room}" x="-760" y="-520" width="1520" height="1040" preserveAspectRatio="xMidYMid slice"/></g>
      <rect data-kh-vig x="-40" y="-40" width="80" height="80" fill="url(#${uid}-v)"/>
    </g>
    <g data-kh-near2><path class="kh-rim" d="${HOLE}"/>
      <g data-kh-cover><path class="kh-cover" d="M -5 -44 L 5 -44 L 19 6 A 19 19 0 0 1 -19 6 Z"/><circle class="kh-pivot" cy="-44" r="4"/></g>
    </g>`;
  const near = svg.querySelector("[data-kh-near]"), near2 = svg.querySelector("[data-kh-near2]"), clip = svg.querySelector("[data-kh-clip]");
  const far = svg.querySelector("[data-kh-far]"), vig = svg.querySelector("[data-kh-vig]"), coverG = svg.querySelector("[data-kh-cover]"), glow = svg.querySelector("[data-kh-glow]");

  let th = 0, thv = 0, z = 0, zv = 0, zT = 0, ex = 0, ey = 0, exT = 0, eyT = 0, raf = 0, last = 0, visible = true, cdrag = null, peekId = null, wasExposed = false;
  const exposed = () => clamp((Math.abs(th) - 0.35) / 0.5, 0, 1);

  const render = () => {
    const d = D0 * (1 - 0.94 * z), sN = (D0 / d) * 1.4, sF = (D0 + ROOMD) / (d + ROOMD);
    const open = exposed(), look = 60 + z * 260;
    near.setAttribute("transform", `scale(${sN.toFixed(4)})`);
    near2.setAttribute("transform", `scale(${sN.toFixed(4)})`);
    clip.setAttribute("transform", `scale(${sN.toFixed(4)})`);
    vig.setAttribute("transform", `scale(${(sN * 0.62).toFixed(4)})`);
    far.setAttribute("transform", `translate(${(-ex * look).toFixed(2)},${(-ey * look * 0.6).toFixed(2)}) scale(${(sF * 0.75).toFixed(4)})`);
    far.parentNode.setAttribute("opacity", open.toFixed(3));
    glow.setAttribute("opacity", (open * (1 - z) * 0.9).toFixed(3));
    coverG.setAttribute("transform", `rotate(${((th * 180) / Math.PI).toFixed(2)} 0 -44)`);
    metaEl.textContent = `cover ${open > 0.5 ? "aside" : "down"} · eye ${Math.round((1 - 0.94 * z) * 30)} cm`;
  };
  const step = (h) => {
    if (cdrag) thv += (240 * (cdrag.t - th) - 2 * Math.sqrt(240) * 0.8 * thv) * h;
    else thv += (-(24) * Math.sin(th) - 0.9 * thv) * h;
    th = clamp(th + thv * h, -2.6, 2.6);
    if (zT > 0 && exposed() < 0.9 && !cdrag && Math.abs(thv) < 6) thv += (th >= 0 ? 1 : -1) * 40 * h; // the leaning finger nudges the cover aside
    const zs = 70; zv += (zs * (zT - z) - 2 * Math.sqrt(zs) * 0.9 * zv) * h; z = clamp(z + zv * h, 0, 1);
    ex += (exT - ex) * Math.min(1, h * 9); ey += (eyT - ey) * Math.min(1, h * 9);
  };
  const tick = (now) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016); last = now;
    for (let k = 0; k < 4; k++) step(dt / 4);
    render();
    const ex2 = exposed() > 0.5; if (ex2 !== wasExposed) { wasExposed = ex2; if (ex2 && zT === 0) live.textContent = "Cover swung aside. Light behind the door."; }
    const busy = cdrag || Math.abs(thv) > 0.01 || Math.abs(th) > 0.004 && !zT || Math.abs(zv) > 0.002 || Math.abs(zT - z) > 0.002 || Math.abs(exT - ex) > 0.002 || Math.abs(eyT - ey) > 0.002 || (zT > 0 && exposed() < 0.9);
    if (busy) raf = requestAnimationFrame(tick); else { last = 0; render(); }
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); };

  const peek = (onOff) => {
    if ((zT > 0) === onOff) return;
    zT = onOff ? 1 : 0; doorEl.classList.toggle("is-peek", onOff);
    if (!onOff) { exT = 0; eyT = 0; }
    live.textContent = onOff ? "Peeking: a long concrete hall, a shaft of light, one person at the far end." : "Stepped back from the door.";
    host.dispatchEvent(new CustomEvent("kh:peek", { bubbles: true, detail: { peeking: onOff } }));
    if (RM) { z = zT; if (onOff) th = 1.1; ex = exT; ey = eyT; render(); doorEl.animate?.([{ opacity: .4 }, { opacity: 1 }], { duration: 220 }); return; }
    wake();
  };
  const lookAt = (e) => { const r = doorEl.getBoundingClientRect(); exT = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1); eyT = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1); if (RM) { ex = exT; ey = eyT; render(); } else wake(); };

  // cover: drag from anywhere on the plate area that isn't the hole button; the hole button = lean in
  const svgPt = (e) => { const r = doorEl.getBoundingClientRect(), k = Math.max(600 / r.width, 660 / r.height) / 1; return { x: (e.clientX - r.left - r.width / 2) * k, y: (e.clientY - r.top - r.height / 2) * k }; };
  on(doorEl, "pointerdown", (e) => {
    if (e.button > 0 || e.target === hole) return; const p = svgPt(e), s = 1.4 / (1 - 0.94 * z);
    if (Math.hypot(p.x / s, (p.y / s) + 10) > 70 || z > 0.3) { lookAt(e); return; }
    cdrag = { id: e.pointerId, t: th }; try { doorEl.setPointerCapture(e.pointerId); } catch (_) {} wake();
  });
  on(doorEl, "pointermove", (e) => {
    if (cdrag && cdrag.id === e.pointerId) { const p = svgPt(e); cdrag.t = clamp(Math.atan2(-p.x, p.y + 44 * 1.4), -2.4, 2.4); wake(); return; }
    if (zT > 0) lookAt(e);
  });
  const cup = (e) => { if (cdrag && cdrag.id === e.pointerId) { cdrag = null; wake(); } };
  on(doorEl, "pointerup", cup); on(doorEl, "pointercancel", cup);
  on(hole, "pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); peekId = e.pointerId; try { hole.setPointerCapture(e.pointerId); } catch (_) {} peek(true); lookAt(e); });
  on(hole, "pointermove", (e) => { if (peekId === e.pointerId) lookAt(e); });
  const hup = (e) => { if (peekId !== e.pointerId) return; peekId = null; peek(false); };
  on(hole, "pointerup", hup); on(hole, "pointercancel", hup);
  on(hole, "click", (e) => { if (e.detail === 0) return; });
  on(hole, "keydown", (e) => {
    if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); peek(true); }
    const m = { ArrowLeft: [-0.6, 0], ArrowRight: [0.6, 0], ArrowUp: [0, -0.6], ArrowDown: [0, 0.6] }[e.key];
    if (m && zT > 0) { e.preventDefault(); exT = clamp(exT + m[0], -1, 1); eyT = clamp(eyT + m[1], -1, 1); if (RM) { ex = exT; ey = eyT; render(); } else wake(); }
  });
  on(hole, "keyup", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); peek(false); } });
  on(hole, "blur", () => peek(false));
  on(coverBtn, "click", () => { if (RM) { th = exposed() > 0.5 ? 0 : 1.1; render(); live.textContent = th ? "Cover swung aside." : "Cover down."; return; } thv += th > 0.2 ? -5 : 9; wake(); });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) wake(); });
  render();
  if (!RM) { thv = 4.2; wake(); } // a little swing on arrival
  return () => { offs.forEach((f) => f()); io.disconnect(); cancelAnimationFrame(raf); raf = 0; svg.innerHTML = ""; };
}
