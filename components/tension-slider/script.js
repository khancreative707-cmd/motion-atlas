import { clamp, reduced } from "../../js/core.js";

// Rubber-band Slider — a range input that is a stretched elastic band between two pegs.
// The thumb rides on the band: drag it and the band deforms (two taut quadratic spans that thin as they
// stretch), pull it off-axis or past an end and it resists like rubber, let go and it snaps back with overshoot
// while each span twangs at a pitch set by its tension. Full ARIA slider semantics on the thumb.

const PAD = 30;          // peg inset, matches --ts-pad
const MAX_PULL = 64;     // how far past an end the band will give
const MAX_LIFT = 48;     // how far off-axis
const rubber = (d, max) => { const s = Math.sign(d), a = Math.abs(d); return s * max * (1 - 1 / (a / max * 0.9 + 1)); };

export default function mount(root) {
  const host = root.querySelector(".ma-tension-slider");
  if (!host) return () => {};
  const track = host.querySelector("[data-ts-track]");
  const thumb = host.querySelector(".ts-thumb");
  const bubble = host.querySelector(".ts-bubble");
  const bubbleText = host.querySelector("[data-ts-bubble]");
  const svg = host.querySelector(".ts-band");
  const lo = svg.querySelector(".ts-lo"), hi = svg.querySelector(".ts-hi");
  const eLo = svg.querySelector(".ts-edge-lo"), eHi = svg.querySelector(".ts-edge-hi");
  const pegL = svg.querySelector(".ts-peg-l"), pegR = svg.querySelector(".ts-peg-r");
  const loopL = svg.querySelector(".ts-loop-l"), loopR = svg.querySelector(".ts-loop-r");
  const numEl = host.querySelector("[data-ts-num]"), priceEl = host.querySelector("[data-ts-price]"), unitEl = host.querySelector("[data-ts-unit]");
  const tensionEl = host.querySelector("[data-ts-tension]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  const min = +track.dataset.min || 0, max = +track.dataset.max || 100, rate = +track.dataset.rate || 0, unit = track.dataset.unit || "";
  let value = clamp(+track.dataset.value || min, min, max);

  let W = 0, H = 0, L = PAD, R = 0, cy = 0;
  const xOf = (v) => L + ((v - min) / (max - min)) * (R - L);
  const vOf = (x) => min + ((x - L) / (R - L)) * (max - min);

  // spring state: thumb position (x, y offset from rail), velocity; span vibrations; bubble follower
  const S = { x: 0, vx: 0, y: 0, vy: 0, tx: 0, ty: 0, bx: 0, by: 0, bvx: 0, bvy: 0, br: 0, w1: 0, v1: 0, w2: 0, v2: 0 };
  let drag = null;

  const layout = () => {
    const r = track.getBoundingClientRect();
    W = r.width; H = r.height;
    if (!W) return;
    L = PAD; R = W - PAD; cy = Math.round(H * 0.56);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    pegL.setAttribute("transform", `translate(${L} ${cy})`);
    pegR.setAttribute("transform", `translate(${R} ${cy})`);
    loopL?.setAttribute("cx", L); loopL?.setAttribute("cy", cy); loopR?.setAttribute("cx", R); loopR?.setAttribute("cy", cy);
    S.tx = xOf(value); S.ty = 0;
    if (!drag) { S.x = S.tx; S.y = 0; S.bx = S.x; S.by = 0; }
    host.querySelectorAll(".ts-scale span").forEach((s) => { s.style.left = `${((+s.textContent - min) / (max - min)) * 100}%`; });
  };

  /* ---------- readouts ---------- */
  let shown = null;
  const fmt = (n) => "$" + n.toLocaleString("en-US");
  const announce = () => {
    const v = Math.round(value);
    if (v === shown) return;
    shown = v;
    numEl.textContent = v; bubbleText.textContent = `${v} ${unit}`;
    if (unitEl) unitEl.textContent = v === 1 ? unit.replace(/s$/, "") : unit;
    if (priceEl && rate) priceEl.textContent = fmt(v * rate);
    thumb.setAttribute("aria-valuenow", String(v));
    thumb.setAttribute("aria-valuetext", `${v} ${v === 1 ? unit.replace(/s$/, "") : unit}${rate ? `, ${fmt(v * rate)} per month` : ""}`);
  };

  /* ---------- band geometry ---------- */
  const REST = () => (R - L) * 0.82; // the band is pre-stretched between the pegs
  let tension = 0;
  const render = () => {
    const x = S.x, y = cy + S.y;
    const l1 = Math.hypot(x - L, y - cy), l2 = Math.hypot(R - x, y - cy);
    const len = l1 + l2;
    tension = Math.max(0, (len - REST()) / REST());
    // volume is conserved, so a stretched band gets thinner
    const thick = clamp(7.5 * Math.sqrt(REST() / len), 2.6, 9);
    const span = (ax, ay, bx, by, w) => {
      const mx = (ax + bx) / 2, my = (ay + by) / 2, dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1;
      return `M${ax.toFixed(1)} ${ay.toFixed(1)}Q${(mx - (dy / d) * w).toFixed(1)} ${(my + (dx / d) * w).toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
    };
    const d1 = span(L, cy, x, y, S.w1), d2 = span(x, y, R, cy, S.w2);
    lo.setAttribute("d", d1); eLo.setAttribute("d", d1); hi.setAttribute("d", d2); eHi.setAttribute("d", d2);
    lo.setAttribute("stroke-width", thick.toFixed(2)); eLo.setAttribute("stroke-width", (thick + 1.6).toFixed(2));
    hi.setAttribute("stroke-width", (thick * 0.62).toFixed(2));
    // where the band hooks round each peg
    loopL?.setAttribute("stroke-width", (thick * 0.7).toFixed(2)); loopR?.setAttribute("stroke-width", (thick * 0.45).toFixed(2));
    thumb.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${drag ? 1.08 : 1})`;
    // the label rides the band, leaning with its local slope
    const a1 = Math.atan2(y - cy, x - L), a2 = Math.atan2(cy - y, R - x);
    const lean = clamp(((a1 + a2) / 2) * 0.6 + S.bvx * 0.0003, -0.3, 0.3);
    bubble.style.transform = `translate(${S.bx.toFixed(2)}px, ${(cy + S.by).toFixed(2)}px) rotate(${lean.toFixed(3)}rad)`;
    if (tensionEl) tensionEl.textContent = `tension ${(tension * 10).toFixed(2)} N`;
  };

  /* ---------- springs ---------- */
  let raf = 0, last = 0;
  const step = (dt) => {
    if (!drag) {
      // thumb: underdamped spring home → overshoot
      const k = 420, c = 13;
      S.vx += (-(S.x - S.tx) * k - S.vx * c) * dt; S.x += S.vx * dt;
      S.vy += (-(S.y - S.ty) * k - S.vy * c) * dt; S.y += S.vy * dt;
    }
    // bubble follows with a little lag
    const bk = 380, bc = 24;
    S.bvx += (-(S.bx - S.x) * bk - S.bvx * bc) * dt; S.bx += S.bvx * dt;
    S.bvy += (-(S.by - S.y) * bk - S.bvy * bc) * dt; S.by += S.bvy * dt;
    // spans twang; stiffer (higher pitch) when stretched
    const kw = 1800 * (0.6 + tension * 6), cw = 7;
    S.v1 += (-S.w1 * kw - S.v1 * cw) * dt; S.w1 += S.v1 * dt;
    S.v2 += (-S.w2 * kw - S.v2 * cw) * dt; S.w2 += S.v2 * dt;
  };
  const settled = () => !drag && Math.abs(S.x - S.tx) < 0.05 && Math.abs(S.vx) < 0.5 && Math.abs(S.y) < 0.05 && Math.abs(S.vy) < 0.5
    && Math.abs(S.bx - S.x) < 0.05 && Math.abs(S.by - S.y) < 0.05 && Math.abs(S.w1) + Math.abs(S.w2) < 0.05 && Math.abs(S.bvx) < 0.5;
  const frame = (now) => {
    raf = 0;
    const dt = Math.min(0.032, (now - last) / 1000 || 0.016); last = now;
    for (let i = 0; i < 4; i++) step(dt / 4);
    render();
    if (settled()) { S.x = S.tx; S.y = 0; S.bx = S.x; S.by = 0; S.w1 = S.w2 = 0; render(); return; }
    if (!document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => {
    if (RM) { S.x = S.tx; S.y = S.ty; S.bx = S.x; S.by = 0; S.w1 = S.w2 = 0; render(); return; }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  };
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });

  const setValue = (v, { pluck = 0 } = {}) => {
    value = clamp(v, min, max);
    S.tx = xOf(Math.round(value));
    announce();
    if (pluck) { S.v1 += pluck * (Math.random() > 0.5 ? 1 : -1) * 60; S.v2 -= pluck * 40; }
    kick();
  };

  /* ---------- pointer ---------- */
  const local = (e) => { const r = track.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  on(track, "pointerdown", (e) => {
    if (e.button > 0) return;
    const p = local(e);
    const onThumb = e.target === thumb;
    drag = { ox: onThumb ? p.x - S.x : 0, sy: onThumb ? p.y - (cy + S.y) : 0, id: e.pointerId, lastX: p.x, lastT: e.timeStamp, v: 0 };
    try { track.setPointerCapture(e.pointerId); } catch {}
    thumb.classList.add("is-drag");
    thumb.focus({ preventScroll: true });
    move(p, e.timeStamp);
    if (!onThumb && !RM) { S.vy += 260; } // tapping the track plucks it
    e.preventDefault();
  });
  const move = (p, ts) => {
    const want = p.x - drag.ox;
    const inside = clamp(want, L, R);
    const over = RM ? 0 : rubber(want - inside, MAX_PULL);
    setValue(vOf(inside));
    const x = inside + over;
    const y = RM ? 0 : rubber(p.y - drag.sy - cy, MAX_LIFT);
    const dt = Math.max(1, ts - drag.lastT) / 1000;
    drag.v = (x - S.x) / dt; drag.lastT = ts;
    S.vx = drag.v; S.vy = (y - S.y) / dt;
    if (RM) { S.x = xOf(Math.round(value)); S.y = 0; } else { S.x = x; S.y = y; }
    kick();
  };
  on(track, "pointermove", (e) => { if (drag && e.pointerId === drag.id) move(local(e), e.timeStamp); });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    try { track.releasePointerCapture(e.pointerId); } catch {}
    drag = null;
    thumb.classList.remove("is-drag");
    // the stored tension becomes the twang
    S.v1 += clamp(-S.vy * 0.25 + tension * 900, -900, 900);
    S.v2 += clamp(S.vy * 0.2 - tension * 700, -700, 700);
    S.vx = clamp(S.vx, -2400, 2400); S.vy = clamp(S.vy, -2400, 2400);
    kick();
  };
  on(track, "pointerup", end);
  on(track, "pointercancel", end);

  /* ---------- keyboard ---------- */
  on(thumb, "keydown", (e) => {
    const big = Math.max(1, Math.round((max - min) / 10));
    const map = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: big, PageDown: -big };
    let next = null;
    if (e.key in map) next = Math.round(value) + map[e.key];
    else if (e.key === "Home") next = min; else if (e.key === "End") next = max;
    if (next === null) return;
    e.preventDefault();
    if (next < min || next > max) {
      // pressing into a limit: the band gives, then shoves back
      if (!RM) { S.vx += (next > max ? 1 : -1) * 520; S.v1 += 40; kick(); }
      return;
    }
    setValue(next, { pluck: Math.min(6, Math.abs(next - value)) * 2.5 });
  });

  /* ---------- init ---------- */
  const ro = new ResizeObserver(() => { layout(); render(); });
  ro.observe(track);
  layout(); announce(); render();
  if (!RM) {
    // entrance: the band is drawn back from the left peg and released
    S.x = L + 4; S.y = 26; S.vx = 0; S.bx = S.x; S.by = S.y;
    S.v1 = 160;
    kick();
  }

  return () => {
    cancelAnimationFrame(raf); raf = 0;
    ro.disconnect();
    offs.forEach((f) => f());
    thumb.style.transform = ""; bubble.style.transform = "";
  };
}
