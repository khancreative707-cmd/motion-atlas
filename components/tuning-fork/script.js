import { clamp, reduced } from "../../js/core.js";

// Tuning-fork Notification — strike (or pluck) the fork and each tine rings as a damped mass-spring (x'' = -w²x - c x').
// The fork shows a strobed pair of ghost tines scaled by amplitude, rings radiate from the stem while it sounds, and
// the unread dots in the list resonate sympathetically. A strike that is loud enough marks the next notification heard.

const W = 2 * Math.PI * 7;      // visual frequency (rad/s): slow enough to read, fast enough to blur
const C = 1.15;                 // damping (1/s): rings for a few seconds
const TINE_L = 150, BASE_Y = 196, GAP = 14, MAX = 26, STEP = 1 / 120, HEARD_AT = 9;
const NS = "http://www.w3.org/2000/svg";

export default function mount(root) {
  const host = root.querySelector(".ma-tuning-fork");
  if (!host) return () => {};
  const stage = host.querySelector("[data-tf-stage]"), hit = host.querySelector("[data-tf-hit]");
  const forkEl = host.querySelector("[data-tf-fork]"), ghosts = host.querySelector("[data-tf-ghosts]"), rings = host.querySelector("[data-tf-rings]");
  const items = [...host.querySelectorAll("[data-tf-item]")];
  const countEl = host.querySelector("[data-tf-count]"), stateEl = host.querySelector("[data-tf-state]");
  const readout = host.querySelector("[data-tf-readout]"), live = host.querySelector("[data-tf-live]");
  const reset = host.querySelector("[data-tf-reset]");
  const RM = reduced();
  const offs = [];
  // unique gradient id so two mounted copies (docs + preview) never share or lose a <linearGradient> when one is hidden
  const gid = "tf-steel-" + Math.random().toString(36).slice(2, 8);
  const grad = host.querySelector("linearGradient");
  if (grad) { grad.id = gid; host.querySelectorAll("[fill^='url(#tf-steel']").forEach((el) => el.setAttribute("fill", `url(#${gid})`)); }
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let x = 0, v = 0;               // tine tip displacement (svg units) and velocity — both tines mirror it
  let heard = 0, raf = 0, last = 0, acc = 0, visible = true, t = 0, peak = 0, drag = null, svgScale = 1;
  const ringList = [];
  const ghostPaths = [0, 1].map(() => { const p = document.createElementNS(NS, "path"); ghosts.append(p); return p; });
  const dots = items.map((li) => li.querySelector(".tf-dot"));

  // a tine's centreline as a cantilever: deflection grows with (s)^2 along its length
  const tinePath = (d, side, w) => {
    const bx = 110 + side * GAP, pts = [];
    for (let i = 0; i <= 10; i++) { const s = i / 10; pts.push([bx + side * 0 + d * s * s * side, BASE_Y - s * TINE_L]); }
    return pts;
  };
  const outline = (d) => {
    // closed shape: left tine, bridge, right tine, with 9-unit thick prongs
    const L = tinePath(d, -1), R = tinePath(d, 1), th = 7;
    let s = `M ${L[0][0] - th} ${BASE_Y + 6} `;
    for (const p of L) s += `L ${p[0] - th} ${p[1]} `;
    s += `L ${L[10][0] + th} ${L[10][1]} `;
    for (let i = 10; i >= 0; i--) s += `L ${L[i][0] + th} ${L[i][1] + (i === 0 ? -14 : 0)} `;
    s += `Q 110 ${BASE_Y - 34} ${R[0][0] - th} ${R[0][1] - 14} `;
    for (let i = 0; i <= 10; i++) s += `L ${R[i][0] - th} ${R[i][1]} `;
    s += `L ${R[10][0] + th} ${R[10][1]} `;
    for (let i = 10; i >= 0; i--) s += `L ${R[i][0] + th} ${R[i][1]} `;
    s += `L ${R[0][0] + th} ${BASE_Y + 6} Q 110 ${BASE_Y + 22} ${L[0][0] - th} ${BASE_Y + 6} Z`;
    return s;
  };
  const centerline = (d, side) => tinePath(d, side).map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");

  const say = (s) => { if (live) live.textContent = s; };
  const render = () => {
    const d = clamp(x, -MAX, MAX);
    forkEl.setAttribute("d", outline(d));
    const a = Math.min(1, Math.abs(d) / MAX);
    // strobed ghosts: the opposite extreme of the swing, faint, so a ringing fork reads as a blur
    ghostPaths.forEach((p, k) => {
      const side = k ? 1 : -1;
      p.setAttribute("d", centerline(-d * 0.9, side));
      p.style.strokeWidth = "12"; p.style.opacity = (RM ? 0 : Math.min(0.28, a * 0.3)).toFixed(3);
    });
    const amp = Math.sqrt(x * x + (v / W) * (v / W));          // envelope of the vibration
    for (let i = 0; i < dots.length; i++) {
      if (items[i].classList.contains("is-heard")) { dots[i].style.transform = ""; continue; }
      const k = Math.min(1, amp / MAX), s = 1 + k * 0.5 * Math.abs(Math.sin(t * W * 0.5 + i));
      dots[i].style.transform = amp > 0.4 ? `translateX(${(x * 0.12 * (i % 2 ? -1 : 1)).toFixed(2)}px) scale(${s.toFixed(3)})` : "";
    }
    readout.textContent = amp > 0.8 ? `A 440 Hz · ringing ${Math.round(Math.min(1, amp / MAX) * 100)}%` : "A 440 Hz · at rest";
  };

  const addRing = () => {
    if (RM) return;
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", 110); c.setAttribute("cy", BASE_Y + 4); c.setAttribute("r", 10); c.setAttribute("class", "tf-ring");
    rings.append(c); ringList.push({ c, age: 0 });
    if (ringList.length > 8) ringList.shift().c.remove();
  };
  const stepRings = (dt) => {
    for (let i = ringList.length - 1; i >= 0; i--) {
      const q = ringList[i]; q.age += dt;
      const k = q.age / 1.6;
      if (k >= 1) { q.c.remove(); ringList.splice(i, 1); continue; }
      q.c.setAttribute("r", (10 + k * 120).toFixed(1));
      q.c.style.opacity = ((1 - k) * 0.6).toFixed(3); q.c.style.strokeWidth = (2.2 - k * 1.6).toFixed(2);
    }
  };

  const refreshList = () => {
    const unheard = items.length - heard;
    countEl.textContent = String(unheard);
    stateEl.textContent = unheard ? "waiting" : "all heard";
    host.classList.toggle("is-clear", unheard === 0);
    items.forEach((li, i) => li.classList.toggle("is-heard", i < heard));
  };
  const markHeard = () => {
    if (heard >= items.length) return;
    heard++; refreshList();
    say(heard >= items.length ? "Heard. No notifications left." : `Heard: ${items[heard - 1].querySelector("span").textContent}. ${items.length - heard} left.`);
  };

  const strike = (impulse) => {
    v += impulse; peak = Math.max(peak, Math.abs(v) / W);
    addRing(); kick();
  };
  const tick = (now) => {
    raf = 0;
    if (!visible) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; acc += dt;
    let n = 0;
    while (acc >= STEP && n++ < 12) {
      const a = -W * W * x - 2 * C * v;
      v += a * STEP; x += v * STEP; t += STEP; acc -= STEP;
      if (peak >= HEARD_AT && Math.abs(x) < 1.2 && Math.abs(v) / W < 3 && heard < items.length) { markHeard(); peak = 0; }
    }
    if (acc > STEP) acc = 0;
    stepRings(dt);
    render();
    const amp = Math.abs(x) + Math.abs(v) / W;
    if (amp > 0.05 || ringList.length || drag) raf = requestAnimationFrame(tick);
    else { x = 0; v = 0; last = 0; peak = 0; render(); }
  };
  const kick = () => { if (!raf && visible) { last = 0; raf = requestAnimationFrame(tick); } };

  /* ---------- input ---------- */
  const toSvg = (e) => { const r = stage.getBoundingClientRect(); svgScale = 220 / (r.width || 220); return { x: (e.clientX - r.left) * svgScale, y: (e.clientY - r.top) * svgScale }; };
  on(hit, "pointerdown", (e) => {
    if (e.button > 0) return;
    hit.setPointerCapture?.(e.pointerId);
    const p = toSvg(e);
    drag = { id: e.pointerId, sx: p.x, moved: false, side: p.x < 110 ? -1 : 1 };
    hit.classList.add("is-drag"); v = 0; kick();
  });
  on(hit, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = toSvg(e), dx = (p.x - drag.sx) * drag.side * 1;
    if (Math.abs(p.x - drag.sx) > 4) drag.moved = true;
    if (drag.moved) { x = clamp((p.x - drag.sx) * (drag.side > 0 ? 1 : 1), -MAX, MAX); v = 0; peak = Math.max(peak, Math.abs(x) * 0.9); void dx; }
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag; drag = null; hit.classList.remove("is-drag");
    if (!d.moved) strike(RM ? 0 : 600); else { peak = Math.abs(x) * 0.9 * 1; addRing(); kick(); }
    if (RM && !d.moved) { markHeard(); }
  };
  on(hit, "pointerup", release); on(hit, "pointercancel", release);
  on(hit, "keydown", (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (e.repeat) return;
      if (RM) markHeard(); else strike(600);
    }
  });
  on(reset, "click", () => {
    heard = 0; peak = 0; x = 0; v = 0; refreshList(); say("Notifications replayed. 3 waiting."); render();
  });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });

  refreshList(); render();
  return () => {
    offs.forEach((f) => f());
    io.disconnect(); cancelAnimationFrame(raf); raf = 0;
    ringList.splice(0).forEach((q) => q.c.remove());
    drag = null; host.classList.remove("is-clear");
  };
}
