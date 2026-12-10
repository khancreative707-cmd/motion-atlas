// Magic Lantern — three coupled bits of a projector, integrated only while something is moving:
//   carrier  x'' = −k(x − i) − c·x'          (weighted push-pull slide carrier, slightly under-damped)
//   focus    f'' = −kf·f − 2ζ√kf·f'           (operator's focus pull: kicked to +1 on every change, ζ = data-hunt,
//                                              so it hunts through sharp and back; blur = |f|·MAX_BLUR, breathing 1 + 0.012f)
//   lamp     L  = 1 − a(t)·|OU noise| − gutters, a(t) decays to 0 over ~3 s after each change (then the loop sleeps)
import { clamp, reduced } from "../../js/core.js";

const STEP = 1.14, MAX_BLUR = 14;
const SRC = (n) => new URL(`../../assets/img/${n}.webp`, import.meta.url).href;

export default function mount(root) {
  const host = root.querySelector(".ma-magic-lantern");
  if (!host) return () => {};
  const screen = host.querySelector(".ml-screen"), gate = host.querySelector(".ml-gate"), strip = host.querySelector(".ml-strip"), slides = [...host.querySelectorAll(".ml-slide")];
  const info = host.querySelector(".ml-info"), knob = host.querySelector("[data-ml-focus]");
  const out = { num: host.querySelector("[data-ml-num]"), title: host.querySelector("[data-ml-title]"), note: host.querySelector("[data-ml-note]"), live: host.querySelector("[data-ml-live]"), hint: host.querySelector("[data-ml-hint]") };
  const calm = reduced(), zeta = clamp(parseFloat(host.dataset.hunt) || 0.42, 0.15, 1);
  const listeners = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); listeners.push(() => el.removeEventListener(ev, fn, o)); };
  slides.forEach((s, i) => { const im = s.querySelector("img"); if (im && !im.getAttribute("src")) { im.loading = i < 2 ? "eager" : "lazy"; im.src = SRC(s.dataset.img); } });
  const N = slides.length, pad = (n) => String(n).padStart(3, "0");

  let index = 0, maxBlur = MAX_BLUR;
  const car = { x: 0, v: 0 }, foc = { f: calm ? 0 : 0.9, v: 0, held: false }, lamp = { n: 0, amp: calm ? 0 : 1, gut: 0 };
  let liveT = 0, swapT = 0;
  const say = (m) => { clearTimeout(liveT); liveT = setTimeout(() => { out.live.textContent = m; }, 300); };

  const apply = () => {
    strip.style.transform = `translate3d(${-car.x * STEP * 100}%, 0, 0)`;
    const b = Math.abs(foc.f) * maxBlur;
    host.style.setProperty("--ml-blur", `${b.toFixed(2)}px`);
    host.style.setProperty("--ml-breathe", (1 + 0.012 * foc.f).toFixed(4));
    const L = clamp(1 - lamp.amp * (0.07 * Math.abs(lamp.n) + lamp.gut), 0.55, 1);
    host.style.setProperty("--ml-lum", L.toFixed(3));
    knob.style.setProperty("--ml-kx", `${(foc.f * 34).toFixed(1)}px`);
    const fv = Math.round(foc.f * 100);
    knob.setAttribute("aria-valuenow", String(fv)); knob.setAttribute("aria-valuetext", Math.abs(fv) < 6 ? "sharp" : fv > 0 ? "soft, focus too near" : "soft, focus too far");
  };

  const go = (i, user = true) => {
    const n = (i + N) % N; if (n === index && user) return;
    index = n;
    slides.forEach((s, k) => { if (k === n) s.removeAttribute("aria-hidden"); else s.setAttribute("aria-hidden", "true"); });
    clearTimeout(swapT); info.classList.add("swap");
    swapT = setTimeout(() => {
      out.num.textContent = `${pad(n + 1)} / ${pad(N)}`; out.title.textContent = slides[n].dataset.title; out.note.textContent = slides[n].dataset.note; info.classList.remove("swap");
    }, calm ? 0 : 260);
    host.dispatchEvent(new CustomEvent("ml:change", { detail: { index: n } }));
    say(`Slide ${n + 1} of ${N}: ${slides[n].dataset.title}. ${slides[n].dataset.note}`);
    if (calm) { car.x = n; apply(); return; }
    foc.f = Math.max(foc.f, 0.55) + 0.35; foc.v = 0;          // the new glass is never quite in focus
    lamp.amp = 1;
    kick();
  };

  // ---- loop
  let raf = 0, last = 0, visible = false, settle = 0;
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.04, (t - (last || t)) / 1000) || 1 / 60; last = t;
    // carrier
    const k = 70, c = 2 * Math.sqrt(k) * 0.78;
    car.v += (-k * (car.x - index) - c * car.v) * dt; car.x += car.v * dt;
    const carMoving = Math.abs(car.x - index) > 0.0005 || Math.abs(car.v) > 0.002;
    if (!carMoving) { car.x = index; car.v = 0; }
    // focus (starts pulling once the carrier is mostly home)
    if (!foc.held && Math.abs(car.x - index) < 0.25) {
      const kf = 26; foc.v += (-kf * foc.f - 2 * zeta * Math.sqrt(kf) * foc.v) * dt; foc.f += foc.v * dt;
    }
    const focMoving = !foc.held && (Math.abs(foc.f) > 0.003 || Math.abs(foc.v) > 0.01);
    if (!focMoving && !foc.held) { foc.f = 0; foc.v = 0; }
    // lamp: OU flame noise, rare gutters, amplitude decaying after each event
    lamp.n += (-lamp.n / 0.12) * dt + Math.sqrt(2 * dt / 0.12) * (Math.random() * 2 - 1) * 1.7;
    if (Math.random() < dt * 0.9 * lamp.amp) lamp.gut = 0.12 + Math.random() * 0.12;
    lamp.gut *= Math.exp(-dt / 0.07);
    lamp.amp = Math.max(0, lamp.amp - dt / 3.2);
    apply();
    settle = carMoving || focMoving || foc.held || lamp.amp > 0 ? 0 : settle + 1;
    if (settle < 2) kick();
  };
  const kick = () => { if (!raf && visible && !document.hidden) { if (performance.now() - last > 100) last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // ---- input
  on(host.querySelector("[data-ml-prev]"), "click", () => go(index - 1));
  on(host.querySelector("[data-ml-next]"), "click", () => go(index + 1));
  on(screen, "keydown", (e) => {
    if (e.key === "ArrowRight") { go(index + 1); e.preventDefault(); }
    else if (e.key === "ArrowLeft") { go(index - 1); e.preventDefault(); }
  });
  // swipe / drag the carrier by hand: it follows, then snaps to the nearer slide
  let sw = null;
  on(screen, "pointerdown", (e) => { if (e.button > 0) return; sw = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: car.x, w: gate.getBoundingClientRect().width * STEP, on: false }; });
  on(screen, "pointermove", (e) => {
    if (!sw || e.pointerId !== sw.id) return;
    const dx = e.clientX - sw.x;
    if (!sw.on) { if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(e.clientY - sw.y)) { sw.on = true; screen.setPointerCapture(e.pointerId); } else return; }
    if (calm) return;
    car.x = clamp(sw.x0 - dx / sw.w, -0.3, N - 0.7); car.v = 0; apply();
  });
  const swEnd = (e) => {
    if (!sw || (e && e.pointerId !== sw.id)) return;
    const dx = e.clientX - sw.x, was = sw.on; sw = null;
    if (!was) return;
    if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1)); else kick();
  };
  on(screen, "pointerup", swEnd); on(screen, "pointercancel", () => { sw = null; kick(); });

  // focus ring: drag sideways or use keys; letting go leaves the focus where you put it
  let fk = null;
  on(knob, "pointerdown", (e) => { if (e.button > 0) return; fk = { id: e.pointerId, x: e.clientX, f0: foc.f }; foc.held = true; foc.v = 0; knob.setPointerCapture(e.pointerId); e.preventDefault(); kick(); });
  on(knob, "pointermove", (e) => { if (!fk || e.pointerId !== fk.id) return; foc.f = clamp(fk.f0 + (e.clientX - fk.x) / 90, -1, 1); apply(); });
  const fkEnd = (e) => {
    if (!fk || (e && e.pointerId !== fk.id)) return; fk = null;
    // a near-miss snaps sharp (the ring has a soft detent at focus); a big rack stays put
    foc.held = Math.abs(foc.f) > 0.12; if (!foc.held) foc.v = 0;
    say(Math.abs(foc.f) < 0.12 ? "Sharp." : "Out of focus."); kick();
  };
  on(knob, "pointerup", fkEnd); on(knob, "pointercancel", fkEnd);
  on(knob, "keydown", (e) => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home"].includes(e.key)) return;
    e.preventDefault();
    if (e.key === "Home") { foc.f = 0; foc.held = false; }
    else { foc.f = clamp(foc.f + (e.key === "ArrowUp" || e.key === "ArrowRight" ? 0.1 : -0.1), -1, 1); foc.held = Math.abs(foc.f) > 0.04; if (!foc.held) foc.f = 0; }
    foc.v = 0; apply(); kick();
  });
  if (!matchMedia("(pointer: fine)").matches) out.hint.textContent = "Swipe the screen";

  const fit = () => { const w = gate.getBoundingClientRect().width; maxBlur = clamp(w / 50, 6, MAX_BLUR); };
  const ro = new ResizeObserver(fit); ro.observe(gate);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? kick() : stop(); });
  io.observe(host);
  const onVis = () => (document.hidden ? stop() : kick());
  document.addEventListener("visibilitychange", onVis);
  fit(); apply();

  return () => {
    stop(); clearTimeout(liveT); clearTimeout(swapT); io.disconnect(); ro.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    listeners.forEach((u) => u());
  };
}
