import { clamp, reduced } from "../../js/core.js";

// Compass Heading — a direction picker as a liquid-filled marine compass.
// The bezel is a flywheel under your hand (pointer angle unwrapped so you can spin past 360°, friction coast on
// release). The magnetised card is a separate rotor in damping fluid, pulled toward the bezel's orientation by a
// spring: φ'' = K(β − φ) − 2ζ√K·φ' (ζ ≈ 0.34), so it lags a turn, overshoots the lubber line and rings down.
// The readout is what the card shows under the lubber line, so the number swings too. An air bubble in the bowl is
// pushed against the card's angular velocity. Both rotors are static SVG turned with GPU transforms.

const CARD_K = 42, CARD_ZETA = 0.34, FRICTION = 2.6, STEP = 1 / 120;
const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const WORDS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
const SUN = ["even, cool light all day", "early sun, cool evenings", "bright, sunny mornings", "sun from breakfast to lunch", "sun from dawn to dusk", "golden afternoons, warm evenings", "long, warm evenings", "late summer sunsets only"];
const NS = "http://www.w3.org/2000/svg";
const mod = (a, n) => ((a % n) + n) % n;
const pointOf = (h) => Math.round(mod(h, 360) / 45) % 8;

export default function mount(root) {
  const host = root.querySelector(".ma-compass-heading");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const dial = q("[data-ch-dial]"), bezelEl = q("[data-ch-bezel]"), roseEl = q("[data-ch-rose]"), bubble = q("[data-ch-bubble]");
  const degEl = q("[data-ch-deg]"), pointEl = q("[data-ch-point]"), glossEl = q("[data-ch-gloss]"), readout = q("[data-ch-readout]"), live = q("[data-ch-live]"), pointsEl = q("[data-ch-points]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const uid = "ch" + Math.random().toString(36).slice(2, 8);

  /* ---------- build bezel + rose once ---------- */
  const svgEl = (parent) => { const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "-100 -100 200 200"); parent.append(s); return s; };
  const mk = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
  const pol = (r, a) => { const t = (a * Math.PI) / 180; return [r * Math.sin(t), -r * Math.cos(t)]; };
  const bz = svgEl(bezelEl), bzd = mk("defs", {}, bz);
  const met = mk("linearGradient", { id: uid + "-met", x1: "0", y1: "0", x2: "1", y2: "1" }, bzd);
  mk("stop", { offset: "0", "stop-color": "#45443e" }, met); mk("stop", { offset: ".5", "stop-color": "#1e1e1b" }, met); mk("stop", { offset: "1", "stop-color": "#34332e" }, met);
  mk("circle", { r: 100, fill: `url(#${uid}-met)` }, bz);
  mk("circle", { r: 99.4, fill: "none", stroke: "oklch(1 0 0 / .12)", "stroke-width": 1 }, bz);
  for (let a = 0; a < 360; a += 4) { const [x0, y0] = pol(94.5, a), [x1, y1] = pol(99, a); mk("line", { x1: x0.toFixed(2), y1: y0.toFixed(2), x2: x1.toFixed(2), y2: y1.toFixed(2), class: "ch-knurl" }, bz); }
  for (let a = 0; a < 360; a += 45) {
    if (a === 0) { const [x, y] = pol(87, 0); mk("circle", { cx: x, cy: y, r: 2.6, class: "ch-bz-dot" }, bz); continue; }
    const [x, y] = pol(87, a); mk("text", { x: x.toFixed(2), y: (y + 3).toFixed(2), "text-anchor": "middle", class: "ch-bz-num", transform: `rotate(${a} ${x.toFixed(2)} ${y.toFixed(2)})` }, bz).textContent = String(a);
  }
  const rs = svgEl(roseEl), rd = mk("defs", {}, rs);
  const pap = mk("radialGradient", { id: uid + "-pap", cx: "50%", cy: "40%", r: "70%" }, rd);
  mk("stop", { offset: "0", "stop-color": "#fbf8ee" }, pap); mk("stop", { offset: ".8", "stop-color": "#ede6d1" }, pap); mk("stop", { offset: "1", "stop-color": "#d6cdb2" }, pap);
  mk("circle", { r: 100, fill: `url(#${uid}-pap)` }, rs);
  for (let a = 0; a < 360; a += 5) {
    const big = a % 10 === 0, [x0, y0] = pol(99, a), [x1, y1] = pol(big ? 88 : 92.5, a);
    mk("line", { x1: x0.toFixed(2), y1: y0.toFixed(2), x2: x1.toFixed(2), y2: y1.toFixed(2), class: "ch-tick" + (big ? " is-10" : "") }, rs);
  }
  for (let a = 30; a < 360; a += 30) {
    if (a % 90 === 0) continue;
    const [x, y] = pol(78, a); mk("text", { x: x.toFixed(2), y: (y + 4).toFixed(2), "text-anchor": "middle", class: "ch-num", transform: `rotate(${a} ${x.toFixed(2)} ${y.toFixed(2)})` }, rs).textContent = String(a);
  }
  // star
  for (let i = 0; i < 8; i++) {
    const a = i * 45, len = i % 2 ? 38 : 62, w = i % 2 ? 7 : 11;
    const [tx, ty] = pol(len, a), [lx, ly] = pol(w, a - 90), [rx, ry] = pol(w, a + 90);
    mk("path", { d: `M0 0L${lx.toFixed(2)} ${ly.toFixed(2)}L${tx.toFixed(2)} ${ty.toFixed(2)}Z`, class: "ch-star-a" }, rs);
    mk("path", { d: `M0 0L${rx.toFixed(2)} ${ry.toFixed(2)}L${tx.toFixed(2)} ${ty.toFixed(2)}Z`, class: i === 0 ? "ch-north" : "ch-star-b" }, rs);
  }
  for (const [a, t] of [[0, "N"], [90, "E"], [180, "S"], [270, "W"]]) {
    const [x, y] = pol(76, a); mk("text", { x: x.toFixed(2), y: (y + 10).toFixed(2), "text-anchor": "middle", class: "ch-card-txt", transform: `rotate(${a} ${x.toFixed(2)} ${y.toFixed(2)})` }, rs).textContent = t;
  }
  mk("circle", { r: 5, fill: "#2b2a26", stroke: "#8d8a80", "stroke-width": 1.2 }, rs);

  /* ---------- quick points ---------- */
  const pbtns = POINTS.map((p, i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = p; b.setAttribute("aria-label", `Face ${WORDS[i]}`); b.setAttribute("aria-pressed", "false"); b.dataset.deg = String(i * 45); return b; });
  pointsEl.append(...pbtns);

  /* ---------- state: angles are screen rotations (deg, clockwise); heading = −rotation ---------- */
  const h0 = mod(parseFloat(host.dataset.heading) || 0, 360);
  let B = -h0, bw = 0, bT = null;             // bezel rotation, velocity, glide target
  let C = -h0, cw = 0;                         // card rotation, velocity
  let bx = 0, bxv = 0;                          // bubble
  let drag = null, raf = 0, last = 0, acc = 0, visible = true, quiet = 0;
  let shown = -1, shownPt = -1, lastSaid = null;

  const say = (t) => { if (live) live.textContent = t; };

  const render = () => {
    bezelEl.style.transform = `rotate(${B.toFixed(2)}deg)`;
    roseEl.style.transform = `rotate(${C.toFixed(2)}deg)`;
    bubble.style.transform = `translate(${bx.toFixed(1)}%, ${(Math.abs(bx) * 0.18).toFixed(1)}%)`;
    const hd = Math.round(mod(-C, 360)) % 360;
    if (hd !== shown) { shown = hd; degEl.textContent = String(hd); }
    const pt = pointOf(hd);
    if (pt !== shownPt) {
      shownPt = pt; pointEl.textContent = WORDS[pt]; glossEl.textContent = SUN[pt];
    }
    pbtns.forEach((b, i) => { const want = i === pt && hd === i * 45; if ((b.getAttribute("aria-pressed") === "true") !== want) b.setAttribute("aria-pressed", String(want)); });
    const val = Math.round(mod(-(bT ?? B), 360)) % 360;
    dial.setAttribute("aria-valuenow", String(val));
    dial.setAttribute("aria-valuetext", `${val} degrees, ${WORDS[pointOf(val)]}`);
  };

  const settle = () => {
    const hd = Math.round(mod(-B, 360)) % 360;
    if (readout) readout.textContent = `hdg ${String(hd).padStart(3, "0")}° · settled`;
    if (hd !== lastSaid) {
      const first = lastSaid === null; lastSaid = hd;
      if (!first) { say(`${hd} degrees, ${WORDS[pointOf(hd)]}: ${SUN[pointOf(hd)]}.`); host.dispatchEvent(new CustomEvent("ch:change", { bubbles: true, detail: { heading: hd, point: POINTS[pointOf(hd)] } })); }
    }
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    if (!drag) {
      if (bT !== null) { const k = 150, c = 2 * Math.sqrt(k); bw += (k * (bT - B) - c * bw) * h; if (Math.abs(bT - B) < 0.01 && Math.abs(bw) < 0.1) { B = bT; bw = 0; bT = null; } }
      else { bw *= Math.exp(-FRICTION * h); if (Math.abs(bw) < 0.4) bw = 0; }
      B += bw * h;
    }
    if (RM) { C = B; cw = 0; bx = 0; bxv = 0; return; }
    cw += (CARD_K * (B - C) - 2 * CARD_ZETA * Math.sqrt(CARD_K) * cw) * h;
    C += cw * h;
    const bt = clamp(-cw * 0.06, -22, 22);
    bxv += (60 * (bt - bx) - 9 * bxv) * h; bx += bxv * h;
  };
  const settled = () => !drag && bT === null && bw === 0 && Math.abs(B - C) < 0.25 && Math.abs(cw) < 0.6 && Math.abs(bx) < 0.3 && Math.abs(bxv) < 0.6;

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 4) {
      // re-centre the unwrapped angles so they never grow without bound
      const k = Math.round(B / 360) * 360; B -= k; C = B; cw = 0; bx = 0; bxv = 0;
      render(); settle(); return;
    }
    if (readout && !drag) readout.textContent = `hdg ${String(shown).padStart(3, "0")}° · settling`;
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  /* ---------- pointer: turn the bezel ---------- */
  const angleAt = (e) => { const r = dial.getBoundingClientRect(); return (Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI; };
  on(dial, "pointerdown", (e) => {
    if (e.button > 0) return;
    dial.focus({ preventScroll: true }); host.classList.remove("is-kbd");
    const a = angleAt(e);
    drag = { id: e.pointerId, prev: a, lastT: performance.now(), v: 0 };
    bT = null; bw = 0;
    try { dial.setPointerCapture(e.pointerId); } catch {}
    dial.classList.add("is-drag");
    if (readout) readout.textContent = "turning…";
    kick();
  });
  on(dial, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const a = angleAt(e); let d = a - drag.prev; if (d > 180) d -= 360; if (d < -180) d += 360;
    drag.prev = a; B += d;
    const now = performance.now(), dt = Math.max(1, now - drag.lastT) / 1000; drag.lastT = now;
    drag.v = drag.v * 0.6 + (d / dt) * 0.4;
    kick();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    try { dial.releasePointerCapture(drag.id); } catch {}
    bw = !RM && performance.now() - drag.lastT < 80 ? clamp(drag.v, -900, 900) : 0;
    drag = null; dial.classList.remove("is-drag");
    kick();
  };
  on(dial, "pointerup", release); on(dial, "pointercancel", release); on(dial, "lostpointercapture", release);

  const goTo = (deg) => {
    // shortest way round to heading `deg`
    const cur = bT ?? B; let t = -deg; t += Math.round((cur - t) / 360) * 360;
    bT = t; bw = 0; kick();
  };
  on(dial, "keydown", (e) => {
    const cur = Math.round(mod(-(bT ?? B), 360));
    let d = null;
    switch (e.key) {
      case "ArrowRight": case "ArrowUp": d = cur + (e.shiftKey ? 10 : 1); break;
      case "ArrowLeft": case "ArrowDown": d = cur - (e.shiftKey ? 10 : 1); break;
      case "PageUp": d = (Math.floor(cur / 45) + 1) * 45; break;
      case "PageDown": d = (Math.ceil(cur / 45) - 1) * 45; break;
      case "Home": d = 0; break;
      case "End": d = 359; break;
      default: return;
    }
    e.preventDefault(); host.classList.add("is-kbd");
    goTo(mod(d, 360));
  });
  pbtns.forEach((b) => on(b, "click", () => goTo(parseInt(b.dataset.deg, 10))));

  host.__ch = { set: (deg) => goTo(mod(+deg || 0, 360)) };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });

  render(); settle();

  return () => {
    offs.forEach((f) => f());
    io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    bezelEl.replaceChildren(); roseEl.replaceChildren(); pointsEl.replaceChildren();
    host.classList.remove("is-kbd");
    delete host.__ch;
  };
}
