import { clamp, reduced } from "../../js/core.js";

// Seatbelt Consent — fasten a latch plate into a buckle to opt in.
// Plate: 2D unit mass. Retractor pull along the webbing toward the slot: F = F0 + k·paid-out, always on.
// Dragging: compliant hand spring (K_H) to the pointer. Buckle face at x = FACE accepts the plate only within ±TOL of
// the slot line; otherwise it's a wall (restitution). Inside the slot y is constrained to the slot line and the latch
// spring resists from LATCH0 to LATCH1 (a ramp); past LATCH1 the latch catches (one-way): fastened, plate held at
// HOLD by the latch against the retractor. ELR: pay-out speed above ELR locks the retractor (webbing can't pay out)
// for 0.6 s. Release: ejector impulse + latch open, retractor reels the plate home to its stop with a bounce.

const NS = "http://www.w3.org/2000/svg";
const RX = 64, RY = 100, REST = 132, FACE = 470, SLOTY = 100, TOL = 13, LATCH0 = 486, LATCH1 = 512, HOLD = 508;
const F0 = 220, KR = 0.5, KH = 220, ELR = 1100, STEP = 1 / 240;

export default function mount(root) {
  const host = root.querySelector(".ma-seatbelt-buckle-consent");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const rig = q("[data-sc-rig]"), svg = q("[data-sc-svg]"), art = q("[data-sc-art]"), relB = q("[data-sc-release]"), policy = q("[data-sc-policy]");
  const stateEl = q("[data-sc-state]"), readout = q("[data-sc-readout]"), meta = q("[data-sc-meta]"), live = q("[data-sc-live]");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const mk = (tag, attrs, parent = art) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };

  /* ---------- drawing ---------- */
  mk("rect", { x: 20, y: 48, width: 70, height: 104, rx: 16, class: "sc-retractor" });
  mk("circle", { cx: 48, cy: 100, r: 26, class: "sc-spool" });
  const spoolMark = mk("path", { d: "M48 78 V92", class: "sc-spool-mark" });
  mk("rect", { x: RX + 6, y: RY - 15, width: 10, height: 30, rx: 3, class: "sc-slotguide" });
  const strap = mk("path", { class: "sc-strap" });
  const strapStitch = mk("path", { class: "sc-stitch" });
  const buckleG = mk("g", { class: "sc-buckle" });
  mk("rect", { x: FACE, y: 58, width: 136, height: 84, rx: 22, class: "sc-buckle-body" }, buckleG);
  mk("rect", { x: FACE - 2, y: SLOTY - 9, width: 34, height: 18, rx: 4, class: "sc-mouth" }, buckleG);
  const relG = mk("g", { class: "sc-relbtn" }, buckleG);
  mk("rect", { x: FACE + 48, y: 76, width: 62, height: 48, rx: 12, class: "sc-red" }, relG);
  mk("text", { x: FACE + 79, y: 105, "text-anchor": "middle", class: "sc-press" }, relG).textContent = "PRESS";
  const lampEl = mk("circle", { cx: FACE + 124, cy: 72, r: 4.5, class: "sc-lamp" }, buckleG);
  mk("path", { d: `M${FACE + 136} 100 H640`, class: "sc-anchor" });
  const plateG = mk("g", { class: "sc-plate" });
  mk("path", { d: "M-34 -22 H0 L6 -9 H44 Q48 -9 48 -5 V5 Q48 9 44 9 H6 L0 22 H-34 Q-40 22 -40 16 V-16 Q-40 -22 -34 -22 Z", class: "sc-metal" }, plateG);
  mk("rect", { x: -32, y: -15, width: 8, height: 30, rx: 3, class: "sc-hole" }, plateG);
  mk("rect", { x: 18, y: -3, width: 18, height: 6, rx: 3, class: "sc-window" }, plateG);
  mk("path", { d: "M-16 -14 V14", class: "sc-grip" }, plateG); mk("path", { d: "M-10 -14 V14", class: "sc-grip" }, plateG); mk("path", { d: "M-4 -14 V14", class: "sc-grip" }, plateG);
  const hit = mk("rect", { x: -60, y: -40, width: 120, height: 80, class: "sc-hit" }, plateG);
  art.append(buckleG);                                   // the buckle sits over the inserted plate

  /* ---------- state ---------- */
  const startOn = host.dataset.on === "true";
  let x = startOn ? HOLD : REST, y = SLOTY, vx = 0, vy = 0, on2 = startOn, inSlot = startOn, hand = null, lockT = 0, auto = null;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, spool = 0;
  const say = (m) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = m; }, 30); };
  const ui = () => {
    rig.setAttribute("aria-checked", String(on2));
    stateEl.textContent = on2 ? "Fastened · sharing crash reports" : "Not sharing";
    relB.hidden = !on2;
    host.classList.toggle("is-on", on2);
    if (readout) readout.textContent = `${on2 ? "buckled · on" : lockT > 0 ? "retractor locked" : "unbuckled · off"}`;
    if (meta) meta.textContent = lockT > 0 ? "ELR · locked · pull gently" : `webbing ${Math.max(0, Math.round((x - REST) / 9))} cm`;
  };
  const setOn = (v) => {
    if (v === on2) return;
    on2 = v; ui();
    say(v ? "Click. Fastened: sharing crash reports." : "Released. Not sharing crash reports.");
    host.dispatchEvent(new CustomEvent("sc:change", { bubbles: true, detail: { on: v } }));
    if (v) { host.classList.remove("is-click"); void host.offsetWidth; host.classList.add("is-click"); }
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    if (lockT > 0) lockT -= h;
    const dx = x - (RX + 10), dy = y - RY, L = Math.hypot(dx, dy) || 1;
    const pull = F0 + KR * Math.max(0, x - REST);
    let fx = -pull * dx / L, fy = -pull * dy / L;
    const tgt = hand || (auto && auto.t);
    if (tgt) { const K = hand ? KH : KH * 1.4, c = 2 * 0.7 * Math.sqrt(K); fx += K * (tgt[0] - x) - c * vx; fy += K * (tgt[1] - y) - c * vy; }
    else { fx -= 0.8 * vx + 0.006 * vx * Math.abs(vx); fy -= 6 * vy; }
    if (auto) { auto.t[0] += clamp(auto.goal - auto.t[0], -420 * h, 420 * h); auto.t[1] += (SLOTY - auto.t[1]) * Math.min(1, h * 8); if (on2 && auto.goal > LATCH1) auto = null; }
    // latch spring inside the slot
    if (inSlot && !on2 && x > LATCH0) fx -= 1500 * Math.min(1, (x - LATCH0) / (LATCH1 - LATCH0)) * 0.55;
    vx += fx * h; vy += fy * h;
    // ELR: webbing pay-out speed
    if (vx > ELR && hand) { lockT = 0.6; host.classList.remove("is-lock"); void host.offsetWidth; host.classList.add("is-lock"); }
    if (lockT > 0 && vx > 0 && !inSlot) vx = 0;
    x += vx * h; y += vy * h;
    // rest stop at the retractor slot guide
    if (x < REST) { x = REST; if (vx < -40) vx = -vx * 0.25; else vx = Math.max(0, vx); }
    y = clamp(y, 30, 170);
    // buckle face / slot
    if (!inSlot && x + 44 > FACE) {
      if (Math.abs(y - SLOTY) < TOL) inSlot = true;
      else { x = FACE - 44; vx = vx > 0 ? -vx * 0.3 : vx; }
    }
    if (inSlot) {
      y = SLOTY; vy = 0;
      if (!on2 && x >= LATCH1) { setOn(true); }
      if (on2) { if (x < HOLD) { x = HOLD; vx = vx < -30 ? -vx * 0.15 : 0; } if (x > LATCH1 + 4) { x = LATCH1 + 4; vx = Math.min(0, vx); } }
      else if (x + 44 < FACE) inSlot = false;
      if (x > LATCH1 + 6) { x = LATCH1 + 6; vx = Math.min(0, vx); }
    }
  };
  const render = () => {
    plateG.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    const ax = RX + 10, mx = (ax + x - 40) / 2, sag = Math.max(0, 18 - 0.03 * (x - REST)) * 0;
    const d = `M${ax} ${RY} Q${mx.toFixed(1)} ${((RY + y) / 2 + sag).toFixed(1)} ${(x - 36).toFixed(1)} ${y.toFixed(1)}`;
    strap.setAttribute("d", d); strapStitch.setAttribute("d", d);
    spool = (x - REST) * 1.4;
    spoolMark.setAttribute("transform", `rotate(${spool.toFixed(1)} 48 100)`);
    lampEl.classList.toggle("is-on", on2);
    ui();
  };
  const settled = () => !hand && !auto && Math.abs(vx) < 0.5 && Math.abs(vy) < 0.5 && lockT <= 0 && (x === REST || (on2 && x === HOLD));

  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet > 4) return;
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  function kick() {
    quiet = 0;
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  }

  /* ---------- actions ---------- */
  const fasten = () => {
    if (on2) return;
    if (RM) { x = HOLD; y = SLOTY; inSlot = true; vx = vy = 0; setOn(true); render(); return; }
    auto = { t: [x, y], goal: LATCH1 + 10 }; kick();
  };
  const release = () => {
    if (!on2) return;
    setOn(false); auto = null;
    if (RM) { x = REST; inSlot = false; vx = 0; render(); return; }
    vx = -520; kick();
  };
  const set = (v) => (v ? fasten() : release());

  /* ---------- input ---------- */
  const toSvg = (e) => { const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, k = vb.width / r.width; return [vb.x + (e.clientX - r.left) * k, vb.y + (e.clientY - r.top) * k]; };
  let grab = null;
  on(hit, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); rig.focus({ preventScroll: true });
    if (on2) return;                                  // fastened plates don't come out by pulling
    const [px, py] = toSvg(e); grab = [px - x, py - y]; auto = null;
    hand = [x, y];
    try { hit.setPointerCapture(e.pointerId); } catch {}
    host.classList.add("is-drag"); kick();
  });
  on(hit, "pointermove", (e) => {
    if (!grab) return;
    const [px, py] = toSvg(e); hand = [px - grab[0], py - grab[1]];
    if (RM) { x = clamp(hand[0], REST, LATCH1 + 4); y = clamp(hand[1], 30, 170); if (x + 44 > FACE && Math.abs(y - SLOTY) < TOL) { y = SLOTY; if (x >= LATCH1) { x = HOLD; inSlot = true; setOn(true); grab = null; hand = null; } } render(); return; }
    kick();
  });
  const up = () => { if (!grab) return; grab = null; hand = null; host.classList.remove("is-drag"); if (RM && !on2) { x = REST; y = SLOTY; render(); } kick(); };
  on(hit, "pointerup", up); on(hit, "pointercancel", up); on(hit, "lostpointercapture", up);
  on(relG, "click", (e) => { e.stopPropagation(); release(); });
  on(relB, "click", release);
  on(rig, "pointerdown", () => host.classList.remove("is-kbd"));
  on(rig, "keydown", (e) => { host.classList.add("is-kbd"); if (e.key === " " || e.key === "Enter") { e.preventDefault(); set(!on2); } });
  on(policy, "click", (e) => { e.preventDefault(); say("Policy: anonymous stack traces only, deleted after 30 days."); });

  host.__sc = { set, get on() { return on2; }, get state() { return { x: +x.toFixed(1), y: +y.toFixed(1), vx: +vx.toFixed(1), inSlot, lock: lockT > 0 }; } };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  const ro = new ResizeObserver(() => svg.setAttribute("viewBox", host.clientWidth < 560 ? "14 26 626 148" : "0 0 640 200"));
  ro.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });
  render();

  return () => {
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    art.replaceChildren();
    host.classList.remove("is-on", "is-click", "is-lock", "is-drag", "is-kbd");
    delete host.__sc;
  };
}
