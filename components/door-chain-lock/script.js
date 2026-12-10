import { clamp, reduced } from "../../js/core.js";

// Door Chain Lock — verlet chain of LINKS segments from the frame anchor; the last node is the knob.
// Knob modes: "slot" (pinned to the door's track, moves with the door), "hand" (spring toward a hand target),
// "free" (dangles), "drag" (pointer). Door gap g (px in a 600×380 world) is a damped mass pushed open by a visitor
// (target GMAX) or pulled shut while the chain is handled. Hooked: |anchor → slot| ≤ 0.985·L is a hard constraint
// on g, so the door stops dead at a crack, rebounds and shudders the frame.

const LINKS = 16, L = 150, SEG = L / LINKS, FX = 70, AX = 50, AY = 150, SLOT = 36, GMAX = 440, GRAV = 1500;

export default function mount(root) {
  const host = root.querySelector(".ma-door-chain-lock");
  if (!host) return () => {};
  const $ = (s) => host.querySelector(s);
  const svg = $("[data-dc-svg]"), sw = $("[data-dc-switch]"), swT = $("[data-dc-switch-t]"), sees = $("[data-dc-sees]");
  const metaEl = $("[data-dc-meta]"), live = $("[data-dc-live]"), stage = $("[data-dc-stage]");
  $("[data-dc-photo]").style.backgroundImage = `url(${new URL("../../assets/img/sculpture.webp", import.meta.url).href})`;
  const RM = reduced(), uid = "dc" + Math.random().toString(36).slice(2, 7);
  const offs = []; const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const NS = "http://www.w3.org/2000/svg";
  const mk = (tag, attrs, parent = svg) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };

  // ---- scene
  const defs = mk("defs", {}); const lg = mk("linearGradient", { id: `${uid}-e`, x1: "0", x2: "1" }, defs);
  mk("stop", { offset: "0", "stop-color": "#000", "stop-opacity": ".55" }, lg); mk("stop", { offset: "1", "stop-color": "#000", "stop-opacity": "0" }, lg);
  const door = mk("g", {});
  mk("rect", { x: -18, y: 0, width: 18, height: 380, fill: `url(#${uid}-e)` }, door);
  mk("rect", { class: "dc-door", x: 0, y: 0, width: 620, height: 380 }, door);
  mk("rect", { class: "dc-inset", x: 70, y: 34, width: 380, height: 130, rx: 4 }, door);
  mk("rect", { class: "dc-inset", x: 70, y: 196, width: 380, height: 150, rx: 4 }, door);
  mk("rect", { class: "dc-plate", x: 20, y: 141, width: 72, height: 18, rx: 4 }, door);
  mk("rect", { class: "dc-slot", x: SLOT - 6, y: 147.5, width: 54, height: 5, rx: 2.5 }, door);
  mk("rect", { class: "dc-lever", x: 470, y: 188, width: 60, height: 10, rx: 5 }, door);
  mk("circle", { class: "dc-plate", cx: 470, cy: 193, r: 9 }, door);
  const frame = mk("g", {});
  mk("rect", { class: "dc-frame", x: 0, y: 0, width: FX, height: 380 }, frame);
  mk("rect", { class: "dc-frame-hi", x: FX - 10.5, y: -1, width: 10, height: 382 }, frame);
  mk("rect", { class: "dc-plate", x: AX - 12, y: AY - 14, width: 22, height: 28, rx: 4 }, frame);
  const links = []; for (let i = 0; i < LINKS; i++) links.push(i % 2 ? mk("line", { class: "dc-link e" }) : mk("ellipse", { class: "dc-link", rx: SEG * 0.68, ry: 3.4 }));
  const knob = mk("circle", { class: "dc-knob", r: 6.5 }); const hit = mk("circle", { class: "dc-knob-hit", r: 22 });

  // ---- state
  const P = Array.from({ length: LINKS + 1 }, (_, i) => ({ x: AX + i * 3, y: AY + i * SEG * 0.9, px: 0, py: 0 }));
  P.forEach((p) => { p.px = p.x; p.py = p.y; });
  let g = 0, gv = 0, gT = GMAX, mode = "slot", hand = null, state = "locked", raf = 0, last = 0, visible = true, shake = 0, shakeV = 0, drag = null, quiet = 0;
  const slot = () => ({ x: FX + g + SLOT, y: AY });
  const gCrack = () => L * 0.985 - (FX - AX) - SLOT;

  const render = () => {
    door.setAttribute("transform", `translate(${(FX + g).toFixed(2)},0)`);
    for (let i = 0; i < LINKS; i++) {
      const a = P[i], b = P[i + 1], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      if (i % 2) { links[i].setAttribute("x1", a.x.toFixed(2)); links[i].setAttribute("y1", a.y.toFixed(2)); links[i].setAttribute("x2", b.x.toFixed(2)); links[i].setAttribute("y2", b.y.toFixed(2)); }
      else links[i].setAttribute("transform", `translate(${mx.toFixed(2)},${my.toFixed(2)}) rotate(${ang.toFixed(1)})`);
    }
    const k = P[LINKS]; knob.setAttribute("cx", k.x.toFixed(2)); knob.setAttribute("cy", k.y.toFixed(2)); hit.setAttribute("cx", k.x.toFixed(2)); hit.setAttribute("cy", k.y.toFixed(2));
    svg.style.transform = shake ? `translate3d(${shake.toFixed(2)}px,0,0)` : "";
    metaEl.textContent = `${state === "locked" || state === "locking" ? "chain on" : "chain off"} · crack ${Math.round(g / 10)} cm`;
  };

  const step = (h) => {
    // door
    gv += (34 * (gT - g) - 2 * Math.sqrt(34) * 0.95 * gv) * h; g += gv * h; if (g < 0) { g = 0; if (gv < 0) gv = -gv * 0.2; }
    if (mode === "slot") {
      const c = gCrack();
      if (g > c) { g = c; if (gv > 0) { if (gv > 40) { shakeV += Math.min(gv, 400) * 0.35; if (state === "locked") live.textContent = "Chain on. The door stops at a crack: visitors see your name and photo only."; } gv = -gv * 0.3; } }
    }
    shakeV += (-1400 * shake - 2 * Math.sqrt(1400) * 0.25 * shakeV) * h; shake += shakeV * h;
    // chain: verlet
    for (let i = 1; i <= LINKS; i++) {
      const p = P[i], vx = (p.x - p.px) * 0.992, vy = (p.y - p.py) * 0.992;
      p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + GRAV * h * h;
    }
    const k = P[LINKS];
    if (mode === "hand" && hand) { k.x += (hand.x - k.x) * 0.22; k.y += (hand.y - k.y) * 0.22; }
    for (let it = 0; it < 14; it++) {
      P[0].x = AX; P[0].y = AY;
      if (mode === "slot") { const s = slot(); k.x = s.x; k.y = s.y; }
      else if (mode === "drag" && drag) { k.x = drag.x; k.y = drag.y; }
      for (let i = 0; i < LINKS; i++) {
        const a = P[i], b = P[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, diff = (d - SEG) / d;
        const pinB = i + 1 === LINKS && mode !== "free" ? 1 : 0, wa = i === 0 ? 0 : pinB ? 1 : 0.5, wb = pinB ? 0 : i === 0 ? 1 : 0.5;
        a.x += dx * diff * wa; a.y += dy * diff * wa; b.x -= dx * diff * wb; b.y -= dy * diff * wb;
      }
      for (let i = 1; i <= LINKS; i++) if (P[i].x < 10) P[i].x = 10;
    }
  };

  const setSees = (priv) => sees.querySelectorAll("li").forEach((li) => { const b = li.querySelector("b"), vis = li.dataset.k === "name" || !priv; b.textContent = vis ? "visible" : "hidden"; b.classList.toggle("on", vis); });
  const finish = (priv) => {
    state = priv ? "locked" : "unlocked"; gT = GMAX;
    sw.setAttribute("aria-checked", String(priv)); swT.textContent = priv ? "Chain on · private" : "Chain off · public";
    setSees(priv);
    live.textContent = priv ? "Chain on. Profile private: visitors see your name and photo only." : "Chain off. Profile public: visitors see everything.";
    host.dispatchEvent(new CustomEvent("dc:change", { bubbles: true, detail: { private: priv } }));
  };

  const tick = (now) => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016); last = now;
    const n = 3; for (let i = 0; i < n; i++) step(dt / n);
    // sequences
    if (state === "locking" && !drag) {
      if (mode !== "hand" && mode !== "slot" && g < 24) { mode = "hand"; hand = slot(); }
      if (mode === "hand") { hand = slot(); const k = P[LINKS]; if (Math.hypot(k.x - hand.x, k.y - hand.y) < 2.5) { mode = "slot"; finish(true); } }
    }
    if (state === "unlocking" && !drag) {
      if (mode === "slot" && g < 24) { mode = "hand"; const s = slot(); hand = { x: s.x - 34, y: s.y + 6 }; }
      if (mode === "hand") { const k = P[LINKS]; if (Math.hypot(k.x - hand.x, k.y - hand.y) < 3) { mode = "free"; hand = null; finish(false); } }
    }
    render();
    let move = Math.abs(gv) > 0.3 || Math.abs(gT - g) > 0.5 && !(mode === "slot" && Math.abs(g - gCrack()) < 0.5) || Math.abs(shake) > 0.05 || Math.abs(shakeV) > 1 || drag || state === "locking" || state === "unlocking";
    let cv = 0; for (let i = 1; i <= LINKS; i++) cv = Math.max(cv, Math.abs(P[i].x - P[i].px) + Math.abs(P[i].y - P[i].py));
    if (cv > 0.03) move = true;
    quiet = move ? 0 : quiet + 1;
    if (quiet > 10) { shake = shakeV = 0; gv = 0; render(); last = 0; quiet = 0; return; }
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); };

  const settleRM = (priv) => {
    g = priv ? gCrack() : GMAX; gv = 0; mode = priv ? "slot" : "free";
    if (priv) { const s = slot(); P.forEach((p, i) => { const t = i / LINKS; p.x = p.px = AX + (s.x - AX) * t; p.y = p.py = AY + (s.y - AY) * t + Math.sin(Math.PI * t) * 2; }); }
    else P.forEach((p, i) => { p.x = p.px = AX; p.y = p.py = AY + i * SEG; });
    render(); finish(priv);
  };
  const setPrivate = (priv) => {
    if (RM) { settleRM(priv); return; }
    if (priv) { if (state === "locked" || state === "locking") return; state = "locking"; gT = 0; if (mode === "slot") mode = "free"; }
    else { if (state === "unlocked" || state === "unlocking") return; state = "unlocking"; gT = 0; }
    live.textContent = priv ? "Closing the door to hook the chain…" : "Easing the door to unhook the chain…";
    wake();
  };
  on(sw, "click", () => setPrivate(!(state === "locked" || state === "locking")));

  // drag the knob
  const world = (e) => { const r = stage.getBoundingClientRect(), k = 600 / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }; };
  on(hit, "pointerdown", (e) => {
    if (e.button > 0) return; e.preventDefault(); const w = world(e);
    drag = { id: e.pointerId, ...w }; mode = "drag"; gT = 0; state = "handling";
    try { hit.setPointerCapture(e.pointerId); } catch (_) {}
    if (RM) return; wake();
  });
  on(hit, "pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return; const w = world(e);
    const dx = w.x - AX, dy = w.y - AY, d = Math.hypot(dx, dy), m = L * 0.995;
    drag.x = d > m ? AX + (dx / d) * m : w.x; drag.y = d > m ? AY + (dy / d) * m : w.y; wake();
  });
  const up = (e) => {
    if (!drag || drag.id !== e.pointerId) return; const s = slot(), near = Math.hypot(drag.x - s.x, drag.y - s.y) < 26; drag = null;
    if (RM) { settleRM(near); return; }
    if (near) { mode = "slot"; finish(true); } else { mode = "free"; finish(false); }
    wake();
  };
  on(hit, "pointerup", up); on(hit, "pointercancel", up);

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }); io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) wake(); });
  // start hooked, door resting at the crack
  g = gCrack(); { const s = slot(); P.forEach((p, i) => { const t = i / LINKS; p.x = p.px = AX + (s.x - AX) * t; p.y = p.py = AY; }); }
  setSees(true); render();
  return () => { offs.forEach((f) => f()); io.disconnect(); cancelAnimationFrame(raf); raf = 0; svg.innerHTML = ""; svg.style.transform = ""; };
}
