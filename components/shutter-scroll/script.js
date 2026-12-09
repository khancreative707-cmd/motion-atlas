// Shutter Speed — the inner scroller's velocity is treated as a camera's exposure time.
// Smear length ∝ velocity × exposure (√-compressed so medium scrolls stay legible), applied as a
// Y-only Gaussian blur plus two faint trailing ghost exposures in one SVG filter. When the scroll stops,
// a short focus-pull (a brief isotropic softness that resolves) brings the frame back to sharp.
import { clamp, reduced } from "../../js/core.js";

const STOPS = [1000, 500, 250, 125, 60, 30, 15, 8];

export default function mount(root) {
  const host = root.querySelector(".ma-shutter-scroll");
  if (!host) return () => {};
  const vp = host.querySelector(".ss-viewport");
  const items = [...host.querySelectorAll(".ss-item")];
  const filter = host.querySelector("filter");
  const [blurEl] = filter.getElementsByTagName("feGaussianBlur");
  const [o1, o2] = filter.getElementsByTagName("feOffset");
  const uid = `ss-shutter-${Math.random().toString(36).slice(2, 8)}`;
  filter.id = uid;
  const lis = [...host.querySelectorAll(".ss-ladder li")];
  const out = { speed: host.querySelector("[data-ss-speed]"), v: host.querySelector("[data-ss-v]"), blur: host.querySelector("[data-ss-blur]") };
  const flingBtn = host.querySelector("[data-ss-fling]"), flingLabel = host.querySelector("[data-ss-flinglabel]");
  const calm = reduced();
  const traceLine = host.querySelector(".ss-trace-line"), traceFill = host.querySelector(".ss-trace-fill");
  const TN = 90, trace = new Float32Array(TN); let traceAcc = 0;
  const drawTrace = () => {
    let pts = "";
    for (let i = 0; i < TN; i++) pts += `${((i / (TN - 1)) * 180).toFixed(1)},${(63 - Math.min(1, trace[i]) * 58).toFixed(1)} `;
    traceLine.setAttribute("points", pts);
    traceFill.setAttribute("d", `M0 64 L${pts.trim().split(" ").join(" L")} L180 64Z`);
  };
  const pushTrace = (speed, dt) => {
    traceAcc += dt;
    if (traceAcc < 3 / TN) return;
    traceAcc = 0; trace.copyWithin(0, 1); trace[TN - 1] = Math.log2(1 + speed / 90) / 7; drawTrace();
  };

  // only frames in view carry the filter (cheap on a slow phone)
  const live = new Set();
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    e.target.classList.toggle("ss-live", e.isIntersecting);
    if (e.isIntersecting) live.add(e.target); else live.delete(e.target);
  }), { root: vp, rootMargin: "60px 0px" });
  items.forEach((i) => io.observe(i));

  let raf = 0, last = 0, lastTop = vp.scrollTop, v = 0, dir = 1, pull = 0, wasMoving = false, flingV = 0, applied = "";
  let shownIdx = -1, hidden = document.hidden;

  function setFilter(sy, sx, gy) {
    const key = `${sx.toFixed(2)}|${sy.toFixed(1)}|${gy.toFixed(1)}`;
    if (key === applied) return;
    applied = key;
    if (sy < 0.15 && sx < 0.05) { host.style.setProperty("--ss-filter", "none"); return; }
    blurEl.setAttribute("stdDeviation", `${sx.toFixed(2)} ${sy.toFixed(1)}`);
    o1.setAttribute("dy", (gy * 0.9).toFixed(1));
    o2.setAttribute("dy", (gy * 1.9).toFixed(1));
    host.style.setProperty("--ss-filter", `url(#${uid})`);
  }

  function readout(speed) {
    // continuous exposure index: one stop per doubling of velocity above ~90px/s
    const idx = clamp(Math.log2(1 + speed / 90), 0, 7);
    const exposure = 1 / (1000 / Math.pow(2, idx));           // seconds
    const smear = speed * exposure;                             // px the frame travels while the shutter is open
    const sigma = Math.min(15, Math.sqrt(smear) * 0.8);
    const n = Math.round(idx);
    if (n !== shownIdx) {
      shownIdx = n;
      out.speed.textContent = `1/${STOPS[n]}`;
      lis.forEach((l, i) => l.classList.toggle("on", i === n));
    }
    host.style.setProperty("--ss-idx", idx.toFixed(3));
    out.v.textContent = Math.round(speed).toLocaleString("en");
    out.blur.textContent = (sigma * 2).toFixed(1);
    return sigma;
  }

  const frame = (t) => {
    const dt = Math.min(0.05, (t - (last || t)) / 1000) || 1 / 60; last = t;
    if (flingV) {
      const max = vp.scrollHeight - vp.clientHeight;
      vp.scrollTop = clamp(vp.scrollTop + flingV * dt, 0, max);
      flingV *= Math.exp(-dt * 1.9);
      if (Math.abs(flingV) < 40 || vp.scrollTop <= 0 || vp.scrollTop >= max) flingV = 0;
    }
    const top = vp.scrollTop, inst = (top - lastTop) / dt; lastTop = top;
    if (Math.abs(inst) > 1) dir = Math.sign(inst);
    // the meter needle is lagged like a real exposure meter: fast attack, slower release
    const k = Math.abs(inst) > Math.abs(v) ? 1 - Math.exp(-dt / 0.035) : 1 - Math.exp(-dt / 0.13);
    v += (inst - v) * k;
    const speed = Math.abs(v);
    const sigma = readout(speed);
    pushTrace(speed, dt);
    const moving = speed > 30;
    if (wasMoving && !moving && !calm) pull = 1;               // stopped: start the focus pull
    wasMoving = moving;
    pull = Math.max(0, pull - dt / 0.42);
    const p = Math.sin(pull * Math.PI) * 0.9;                   // soft → sharp, eased in and out
    if (!calm) setFilter(sigma + p, p, dir * sigma * 1.6);
    if (speed > 2 || pull > 0 || flingV || trace.some((x) => x > 0.002)) raf = requestAnimationFrame(frame);
    else { raf = 0; last = 0; v = 0; readout(0); setFilter(0, 0, 0); }
  };
  const kick = () => { if (!raf && !hidden) { lastTop = lastTop ?? vp.scrollTop; raf = requestAnimationFrame(frame); } };
  const onScroll = () => kick();
  vp.addEventListener("scroll", onScroll, { passive: true });

  const updateFlingLabel = () => {
    const nearEnd = vp.scrollTop > (vp.scrollHeight - vp.clientHeight) * 0.6;
    flingLabel.textContent = nearEnd ? "Fling back" : "Fling it";
    if (nearEnd) flingBtn.dataset.up = ""; else delete flingBtn.dataset.up;
  };
  const onScrollEnd = () => updateFlingLabel();
  vp.addEventListener("scroll", onScrollEnd, { passive: true });
  const onFling = () => {
    const up = "up" in flingBtn.dataset;
    if (calm) { vp.scrollTop = up ? 0 : vp.scrollTop + vp.clientHeight; updateFlingLabel(); return; }
    flingV = (up ? -1 : 1) * 4200; lastTop = vp.scrollTop; kick();
  };
  flingBtn.addEventListener("click", onFling);
  const stopFling = () => { flingV = 0; };
  vp.addEventListener("pointerdown", stopFling);
  vp.addEventListener("wheel", stopFling, { passive: true });
  const onVis = () => { hidden = document.hidden; if (hidden) { cancelAnimationFrame(raf); raf = 0; last = 0; flingV = 0; setFilter(0, 0, 0); } };
  document.addEventListener("visibilitychange", onVis);
  readout(0);

  return () => {
    cancelAnimationFrame(raf); io.disconnect();
    vp.removeEventListener("scroll", onScroll); vp.removeEventListener("scroll", onScrollEnd);
    vp.removeEventListener("pointerdown", stopFling); vp.removeEventListener("wheel", stopFling);
    flingBtn.removeEventListener("click", onFling);
    document.removeEventListener("visibilitychange", onVis);
    host.style.removeProperty("--ss-filter");
  };
}
