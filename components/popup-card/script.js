import { clamp, reduced } from "../../js/core.js";

// Pop-up Card — an invitation whose paper engineering really works. Every building is a parallel (box) fold:
// a parallelogram linkage O, A = (a, 0) on the floor leaf, B = b·(cos α, sin α) on the back leaf, C = A + B, so
// its front stays parallel to the back leaf and its roof stays parallel to the floor, and the street stands up,
// leans and flattens exactly as the card's opening angle α says. α is the card's own dynamics: a hinged leaf
// with inertia that lags the hand, and on release a spring toward open or shut (the folds push it open a little
// near closed), under-damped so the street bounces as it lands. Faces are CSS 3D planes shaded by their normal.

const OPEN = 88 * Math.PI / 180;
const STEP = 1 / 240;
// x0, width (fractions of card width), a = how far forward, b = height (fractions of leaf depth); colours
const BUILDINGS = [
  { x: 0.05, w: 0.15, a: 0.30, b: 0.56, front: "#e4dcc8", top: "#efe9db", win: "rgba(23,23,20,.55)" },
  { x: 0.21, w: 0.19, a: 0.44, b: 0.36, front: "#2a2a26", top: "#3a3a35", win: "#d0ff41", door: true },
  { x: 0.42, w: 0.13, a: 0.22, b: 0.72, front: "#ebe5d5", top: "#f5f1e6", win: "rgba(23,23,20,.5)" },
  { x: 0.57, w: 0.19, a: 0.52, b: 0.30, front: "#d9d0b9", top: "#e6dfcc", win: "rgba(23,23,20,.5)", door: true },
  { x: 0.78, w: 0.15, a: 0.34, b: 0.48, front: "#ece6d6", top: "#f6f2e8", win: "rgba(23,23,20,.55)" },
];

export default function mount(root) {
  const host = root.querySelector(".ma-popup-card");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-pc-stage]"), model = q("[data-pc-model]"), readout = q("[data-pc-readout]"), live = q("[data-pc-live]"), btn = q("[data-pc-toggle]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  const face = (cls, html = "") => {
    const el = document.createElement("div");
    el.className = "pc-f " + cls;
    el.innerHTML = html + '<span class="pc-sh"></span>';
    model.appendChild(el);
    return { el, sh: el.lastChild, last: "" };
  };
  const shadow = document.createElement("div"); shadow.className = "pc-shadow"; model.appendChild(shadow);
  const floor = face("pc-floor two", '<span class="pc-road"></span><div class="pc-floor-in"><span>19.12 · 20:00</span><b>bring nothing</b></div>');
  const wall = face("pc-wall", '<span class="pc-sun"></span><div class="pc-wall-in">come over.<small>housewarming · flat 4b</small></div>');
  const cover = face("pc-cover", '<div class="pc-cover-in">You\'re<em>invited.</em><span>lift here</span></div>');
  const blds = BUILDINGS.map((b) => {
    const front = face("pc-front two", `<span class="pc-win" style="--w:${b.win}"></span>${b.door ? '<span class="pc-door"></span>' : ""}`);
    const top = face("pc-top two");
    front.el.style.background = b.front; top.el.style.background = b.top;
    return { ...b, front, top };
  });

  let shownInside = true, Wc = 400, D = 200, alpha = 0, om = 0, target = 0, drag = null, yaw = 0, yawT = 0, yawV = 0;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0, opened = false, liveT = 0, intro = 0, introDone = false;
  const LIGHT = { u: 0.45, v: 0.89 };

  // place a face: starts at section point (u, v), runs along angle th for length L, spans x0..x0+w
  const place = (f, x0, w, u, v, th, L) => {
    const a = th + Math.PI / 2;
    const tf = `translate3d(${x0.toFixed(2)}px, ${(-v).toFixed(2)}px, ${u.toFixed(2)}px) rotateX(${a.toFixed(5)}rad)`;
    if (f.last !== tf) { f.el.style.transform = tf; f.last = tf; }
    const sz = `${w.toFixed(1)}|${Math.max(0.01, L).toFixed(2)}`;
    if (f.sz !== sz) { f.el.style.width = w.toFixed(1) + "px"; f.el.style.height = Math.max(0.01, L).toFixed(2) + "px"; f.sz = sz; }
    // CSS front normal in (u, v): (−sin th, cos th); shade by how far it turns from the light
    const nd = -Math.sin(th) * LIGHT.u + Math.cos(th) * LIGHT.v;
    const o = (clamp(1 - Math.abs(nd), 0, 1) * 0.42).toFixed(3);
    if (f.so !== o) { f.sh.style.opacity = o; f.so = o; }
  };

  const render = () => {
    const ca = Math.cos(alpha), sa = Math.sin(alpha);
    model.style.transform = `rotateX(-30deg) rotateY(${yaw.toFixed(3)}deg) translate3d(${(-Wc / 2).toFixed(1)}px, 0px, ${(-D * 0.45).toFixed(1)}px)`;
    place(floor, 0, Wc, 0, 0, 0, D);
    // back leaf: printed side runs from its top edge down to the spine; the cover is its outside
    place(wall, 0, Wc, D * ca, D * sa, alpha + Math.PI, D);
    place(cover, 0, Wc, -sa * 1.5, ca * 1.5, alpha, D);   // the cover sits a card's thickness outside the leaf
    // shut, everything inside is pressed flat between the leaves; hide it rather than let it z-fight
    const inside = alpha > 0.035;
    if (inside !== shownInside) { shownInside = inside; for (const f of [wall, ...blds.flatMap((b) => [b.front, b.top])]) f.el.style.visibility = inside ? "" : "hidden"; }
    for (const b of blds) {
      const A = b.a * D, B = b.b * D, x0 = b.x * Wc, w = b.w * Wc;
      const Bu = B * ca, Bv = B * sa, Cu = A + Bu, Cv = Bv;
      place(b.front, x0, w, Cu, Cv, alpha + Math.PI, B);   // C → A, parallel to the back leaf
      place(b.top, x0, w, Bu, Bv, 0, A);                    // B → C, parallel to the floor
    }
    // contact shadow under the card, tighter as it closes
    shadow.style.width = Wc * 1.25 + "px"; shadow.style.height = D * 1.5 + "px";
    shadow.style.transform = `translate3d(${(-Wc * 0.125).toFixed(1)}px, 1px, ${(-D * 0.3).toFixed(1)}px) rotateX(90deg)`;
    shadow.style.opacity = (0.55 + 0.45 * Math.min(1, alpha / OPEN)).toFixed(3);
    const deg = Math.round(alpha * 180 / Math.PI), pct = Math.round(clamp(alpha / OPEN, 0, 1) * 100);
    if (readout) readout.textContent = deg < 2 ? "closed · 0°" : `${pct >= 98 ? "open" : "opening"} · ${deg}°`;
    stage.setAttribute("aria-valuenow", String(pct));
    stage.setAttribute("aria-valuetext", pct < 2 ? "Closed" : pct >= 98 ? "Open: come over, housewarming, 19.12 at 20:00, flat 4b" : `${pct}% open`);
    const isOpen = pct >= 90;
    if (isOpen !== opened) {
      opened = isOpen;
      btn.textContent = isOpen ? "Close card" : "Open card";
      clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = isOpen ? "Card open. Come over: housewarming, 19.12 at 20:00, flat 4b. Bring nothing." : ""; }, 60);
      if (isOpen) host.dispatchEvent(new CustomEvent("pc:open", { bubbles: true }));
    }
  };

  /* ---------- dynamics ---------- */
  const step = (h) => {
    let k, z, goal;
    if (drag) { goal = clamp(drag.a0 + ((drag.y0 - drag.y) / (D * 1.25)) * (Math.PI / 2), 0, Math.PI * 0.56); k = 320; z = 0.9; }
    else { goal = target; k = 70; z = 0.32; }
    // the folds act as springs: near closed they push the leaf back open a little
    const push = !drag && target > 0 ? 2.5 * Math.max(0, 0.4 - alpha) : 0;
    om += (k * (goal - alpha) - 2 * z * Math.sqrt(k) * om + push) * h;
    alpha += om * h;
    if (alpha < 0) { alpha = 0; om = om < -0.6 ? -om * 0.25 : 0; }  // leaf slaps shut, a tiny rebound
    // gentle yaw parallax toward the pointer
    yawV += (60 * (yawT - yaw) - 2 * 0.8 * Math.sqrt(60) * yawV) * h; yaw += yawV * h;
  };
  const settled = () => !drag && Math.abs(target - alpha) < 0.0005 && Math.abs(om) < 0.002 && Math.abs(yawT - yaw) < 0.02 && Math.abs(yawV) < 0.02;
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (RM) { alpha = drag ? clamp(drag.a0 + ((drag.y0 - drag.y) / (D * 1.25)) * (Math.PI / 2), 0, OPEN) : target; om = 0; yaw = yawT; yawV = 0; }
    else { acc += dt; while (acc >= STEP) { step(STEP); acc -= STEP; } }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet < 8 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };
  const setOpen = (v) => { target = v ? OPEN : 0; if (!v && !RM) om -= 0.4; kick(); };

  /* ---------- input ---------- */
  on(stage, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); stage.focus({ preventScroll: true, focusVisible: false });
    introDone = true; clearTimeout(intro);
    drag = { id: e.pointerId, y0: e.clientY, y: e.clientY, a0: alpha, moved: 0 };
    try { stage.setPointerCapture(e.pointerId); } catch {}
    stage.classList.add("is-drag"); kick();
  });
  on(stage, "pointermove", (e) => {
    if (e.pointerType === "mouse") {
      const r = stage.getBoundingClientRect();
      yawT = clamp(((e.clientX - r.left) / r.width - 0.5) * 16, -8, 8); kick();
    }
    if (!drag || e.pointerId !== drag.id) return;
    drag.y = e.clientY; drag.moved = Math.max(drag.moved, Math.abs(drag.y - drag.y0)); kick();
  });
  on(stage, "pointerleave", () => { yawT = 0; kick(); });
  const up = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag; drag = null;
    try { stage.releasePointerCapture(d.id); } catch {}
    stage.classList.remove("is-drag");
    if (d.moved < 5) setOpen(alpha < OPEN * 0.5);           // a tap opens or closes it
    else setOpen(alpha > (d.a0 > OPEN * 0.5 ? OPEN * 0.62 : OPEN * 0.38));   // past the tipping point it carries on
  };
  on(stage, "pointerup", up); on(stage, "pointercancel", up); on(stage, "lostpointercapture", up);
  on(stage, "keydown", (e) => {
    let v = null;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") v = target + OPEN / 8;
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") v = target - OPEN / 8;
    else if (e.key === "Home") v = 0; else if (e.key === "End") v = OPEN;
    else if (e.key === "Enter" || e.key === " ") v = alpha < OPEN * 0.5 ? OPEN : 0;
    if (v === null) return;
    e.preventDefault(); introDone = true; clearTimeout(intro);
    target = clamp(v, 0, OPEN); kick();
  });
  on(btn, "click", () => { introDone = true; clearTimeout(intro); setOpen(alpha < OPEN * 0.5); });

  /* ---------- layout + lifecycle ---------- */
  const layout = () => {
    const r = stage.getBoundingClientRect();
    if (!r.width) return;
    Wc = Math.round(Math.min(r.width * 0.86, 560));
    D = Math.round(Math.min(Wc * 0.5, r.height * 0.56));
    model.style.top = (r.height * 0.5 + D * 0.42).toFixed(0) + "px";
    render();
  };
  const ro = new ResizeObserver(layout); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible) {
      kick();
      // the first time it comes into view, the card opens itself once
      if (!introDone) { introDone = true; intro = setTimeout(() => { if (target === 0) setOpen(true); }, RM ? 0 : 650); }
    }
  });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });

  layout();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT); clearTimeout(intro);
    if (drag) { try { stage.releasePointerCapture(drag.id); } catch {} drag = null; }
    model.textContent = "";
  };
}
