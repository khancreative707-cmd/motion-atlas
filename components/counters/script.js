import { spring, reduced } from "../../js/core.js";

const fmt = (v, card) => {
  const dec = +(card.dataset.decimals || 0);
  const n = v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  if (card.dataset.format === "currency") return "$" + n;
  if (card.dataset.format === "percent") return n + "%";
  return n + (card.dataset.suffix || "");
};

/** Catmull-Rom -> cubic bezier for a soft sparkline */
function smoothPath(pts) {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(2)},${c1[1].toFixed(2)} ${c2[0].toFixed(2)},${c2[1].toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`;
  }
  return d;
}

let uid = 0;
function buildSpark(el) {
  const vals = el.dataset.points.split(",").map(Number);
  const min = Math.min(...vals), max = Math.max(...vals);
  const W = Math.max(60, Math.round(el.clientWidth || 200)), H = 40;
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * W, 36 - ((v - min) / (max - min || 1)) * 32]);
  const line = smoothPath(pts);
  const id = el.dataset.gid || (el.dataset.gid = `ma-ct-g${++uid}`);
  if (el.dataset.hue) el.style.setProperty("--hue", el.dataset.hue);
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" style="stop-color:oklch(0.75 0.16 var(--hue));stop-opacity:.32"/><stop offset="1" style="stop-color:oklch(0.75 0.16 var(--hue));stop-opacity:0"/>
    </linearGradient></defs>
    <path class="ct-area" d="${line} L${W},${H} L0,${H} Z" fill="url(#${id})"/>
    <path class="ct-line" d="${line}" pathLength="1"/>
  </svg><span class="ct-dot"></span>`;
  const last = pts[pts.length - 1];
  const dot = el.querySelector(".ct-dot");
  dot.style.left = (last[0] / W) * 100 + "%";
  dot.style.top = (last[1] / H) * 100 + "%";
  el.dataset.w = W;
}

function odometer(el) {
  let str = "";
  const set = (value, { instant = false } = {}) => {
    const next = Math.round(value).toLocaleString("en-US");
    if (next.length !== str.length) {
      el.innerHTML = [...next].map((ch, k) => /\d/.test(ch)
        ? `<span class="ct-dg"><span class="ct-reel" style="--k:${k}">${"0123456789".split("").map((d) => `<span>${d}</span>`).join("")}</span></span>`
        : `<span class="ct-sep">${ch}</span>`).join("");
      // start every reel at 0 so the first render rolls
      el.querySelectorAll(".ct-reel").forEach((r) => r.style.setProperty("--d", 0));
      void el.offsetWidth;
    }
    const reels = el.querySelectorAll(".ct-reel");
    let ri = 0;
    [...next].forEach((ch) => {
      if (!/\d/.test(ch)) return;
      const r = reels[ri++];
      if (instant) r.style.transition = "none";
      r.style.setProperty("--d", ch);
      if (instant) { void r.offsetWidth; r.style.transition = ""; }
    });
    str = next;
  };
  return { set };
}

export default function mount(stage) {
  const root = stage.querySelector(".ma-counters") || stage;
  const cards = [...root.querySelectorAll(".ct-card")];
  const timers = [];
  const springsList = [];
  let visible = false, played = false, liveTimer = 0;

  const sparks = cards.map((c) => c.querySelector(".ct-spark")).filter(Boolean);
  sparks.forEach(buildSpark);
  const ro = new ResizeObserver(() => sparks.forEach((s) => { if (Math.abs(s.clientWidth - +s.dataset.w) > 4) buildSpark(s); }));
  sparks.forEach((s) => ro.observe(s));

  const springCards = cards.filter((c) => c.dataset.kind === "spring").map((card) => {
    const num = card.querySelector(".ct-num");
    const from = +(card.dataset.from || 0), to = +card.dataset.to;
    const sp = spring(0, { stiffness: 70, damping: 15, mass: 1, precision: 0.0005, onUpdate: (p) => { num.textContent = fmt(from + (to - from) * p, card); } });
    springsList.push(sp);
    return { card, sp, from, to };
  });

  const odoCard = cards.find((c) => c.dataset.kind === "odometer");
  const odo = odoCard && odometer(odoCard.querySelector(".ct-odo"));
  const odoSr = odoCard?.querySelector(".ct-odo-sr");
  let users = +(odoCard?.dataset.to || 0);

  const tick = () => {
    if (visible && odo) {
      users += 1 + Math.floor(Math.random() * 14);
      odo.set(users);
      odoSr.textContent = users.toLocaleString("en-US");
    }
    liveTimer = setTimeout(tick, 2600);
  };

  const play = () => {
    played = true;
    root.classList.add("is-in");
    springCards.forEach(({ sp }, i) => {
      sp.jump(0);
      timers.push(setTimeout(() => sp.set(1), reduced() ? 0 : i * 90 + 120));
    });
    if (odo) { odo.set(0, { instant: true }); timers.push(setTimeout(() => odo.set(users), reduced() ? 0 : 160)); }
    clearTimeout(liveTimer);
    liveTimer = setTimeout(tick, 3200);
  };

  const replay = () => {
    timers.splice(0).forEach(clearTimeout);
    root.classList.remove("is-in");
    void root.offsetWidth;
    requestAnimationFrame(play);
  };

  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !played) play();
  }, { threshold: 0.3 });
  io.observe(root);

  const btn = root.querySelector(".ct-replay");
  btn.addEventListener("click", replay);

  return () => {
    io.disconnect();
    ro.disconnect();
    btn.removeEventListener("click", replay);
    timers.forEach(clearTimeout);
    clearTimeout(liveTimer);
    springsList.forEach((s) => s.stop());
  };
}
