import { clamp, reduced } from "../../js/core.js";

// Slot Reel Brake — a decision picker built like a one-reel slot machine with a real friction brake.
// The lever is a spring: how far you pull it sets the launch speed. The reel (a cylinder, items projected with
// y = R·sin θ, scaleY = cos θ) free-wheels on bearing drag, then a brake shoe clamps the drum. The shoe's
// Coulomb friction is constant deceleration, so the stopping distance is known (d = v²/2a): at the moment the
// brake bites we solve a = v² / 2(T − x) for the stop T that lands on the pick, plus a small overrun. When the
// brake lets go, the detent pawl pulls the reel back into the notch on an underdamped spring, so it bounces.
// The pick is deterministic: FNV-1a of (date, spin number) → index, so the same evening gives the same sequence,
// and the drama is pure mechanism. A pawl clicks over every item as it passes the payline.

const SPOTS = [
  { n: "Bao & Brine", c: "taiwanese · 0.6 km" }, { n: "Tandoor Tide", c: "north indian · 1.2 km" }, { n: "Osteria Nove", c: "italian · 2.1 km" },
  { n: "Little Seoul", c: "korean bbq · 1.8 km" }, { n: "Masa Madre", c: "tacos · 0.9 km" }, { n: "Ramen Ichi", c: "ramen · 2.6 km" },
  { n: "The Green Plate", c: "salads · 0.4 km" }, { n: "Kebab Kanteen", c: "turkish · 1.5 km" }, { n: "Udupi Express", c: "south indian · 0.7 km" },
  { n: "Pho Real", c: "vietnamese · 2.9 km" },
];
const N = SPOTS.length, DA = (Math.PI * 2) / N;
const A_NOM = 11;                                  // nominal brake deceleration (items/s²)
const OVER = 0.22;                                  // the shoe lets the drum run this far past the notch
const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const mod = (a, n) => ((a % n) + n) % n;

export default function mount(root) {
  const host = root.querySelector(".ma-slot-reel-brake");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const reelEl = q("[data-sr-reel]"), win = q("[data-sr-window]"), pawl = q("[data-sr-pawl]"), shoe = q("[data-sr-shoe]");
  const lever = q("[data-sr-lever]"), arm = q("[data-sr-arm]");
  const spinBtn = q("[data-sr-spin]"), brakeBtn = q("[data-sr-brake]"), bookBtn = q("[data-sr-book]");
  const pickEl = q("[data-sr-pick]"), subEl = q("[data-sr-sub]"), kickerEl = q("[data-sr-kicker]"), metaEl = q("[data-sr-meta]"), live = q("[data-sr-live]");
  const resultEl = q("[data-sr-result]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  const items = SPOTS.map((s) => {
    const el = document.createElement("div"); el.className = "sr-item";
    el.innerHTML = `<b></b><small></small>`; el.firstChild.textContent = s.n; el.lastChild.textContent = s.c;
    reelEl.append(el); return el;
  });

  /* ---------- state ---------- */
  const day = new Date().toISOString().slice(0, 10);
  let spins = 0, x = 0, v = 0, phase = "rest", brakeA = 0, T = 0, target = 0, freeT = 0, shoeP = 0, shoeHeat = 0;
  let pull = 0, pv = 0, leverDrag = null, raf = 0, last = 0, visible = true, R = 130, lastBlur = -1, liveT = 0, autoBrakeAt = 0;

  const measure = () => { R = Math.max(80, win.clientHeight / 2 - 6); };

  const render = () => {
    for (let i = 0; i < N; i++) {
      let th = (i - x) * DA; th = Math.atan2(Math.sin(th), Math.cos(th));
      const el = items[i];
      if (Math.abs(th) > Math.PI / 2 + 0.05) { if (el.style.visibility !== "hidden") el.style.visibility = "hidden"; continue; }
      el.style.visibility = "";
      const c = Math.cos(th);
      el.style.transform = `translate3d(0,${(-R * Math.sin(th)).toFixed(2)}px,0) scaleY(${Math.max(0.02, c).toFixed(4)})`;
      el.style.opacity = (0.15 + 0.85 * Math.pow(Math.max(0, c), 1.4)).toFixed(3);
    }
    const b = RM ? 0 : Math.min(3, Math.floor(Math.abs(v) / 6));       // quantised speed blur: restyle only on change
    if (b !== lastBlur) { lastBlur = b; reelEl.style.filter = b ? `blur(${b * 0.8}px)` : ""; }
    const f = x - Math.floor(x + 0.5);                                  // pawl rides each item edge as it passes
    pawl.style.transform = `translateX(${(-Math.max(0, 0.5 - Math.abs(f) * 2.2) * 5).toFixed(2)}px) rotate(${(f * 18).toFixed(2)}deg)`;
    shoe.style.transform = `translateX(${(-shoeP * 10).toFixed(2)}px)`;
    shoe.style.setProperty("--heat", shoeHeat.toFixed(3));
    arm.style.transform = `translateY(${(pull * 100).toFixed(2)}%)`;
    lever.style.setProperty("--pull", pull.toFixed(3));
  };

  /* ---------- the spin ---------- */
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { if (live) live.textContent = t; }, 100); };
  const setMeta = (t) => { if (metaEl) metaEl.textContent = t; };
  const launch = (power) => {
    if (phase === "spin" || phase === "brake") return;
    spins++;
    target = fnv(`${day}|${spins}`) % N;
    host.classList.remove("is-picked"); host.classList.add("is-spinning");
    kickerEl.textContent = "spinning…"; pickEl.textContent = "—"; subEl.textContent = "hand on the brake when you like";
    bookBtn.disabled = true; brakeBtn.disabled = false; spinBtn.disabled = true;
    say("Spinning.");
    if (RM) { x = target; v = 0; settle(); return; }
    v = 12 + 22 * clamp(power, 0, 1); phase = "spin"; freeT = 0;
    autoBrakeAt = 0.9 + 0.7 * clamp(power, 0, 1);
    setMeta("reel · free-wheeling");
    kick();
  };
  const brake = () => {
    if (phase !== "spin") return;
    phase = "brake";
    // the drum must stop OVER past a notch that shows the pick, at a distance it can reach at ≈ A_NOM
    const need = (v * v) / (2 * A_NOM);
    let t = Math.ceil(x + need - OVER); t += mod(target - t, N);
    T = t + OVER;
    brakeA = (v * v) / (2 * (T - x));
    brakeBtn.disabled = true;
    setMeta("brake · shoe on the drum");
    host.classList.add("is-braking");
  };
  const settle = () => {
    phase = "rest"; v = 0; x = Math.round(x);
    host.classList.remove("is-spinning", "is-braking"); host.classList.add("is-picked");
    const s = SPOTS[mod(Math.round(x), N)];
    kickerEl.textContent = `tonight · spin ${String(spins).padStart(2, "0")}`;
    pickEl.textContent = s.n; subEl.textContent = s.c;
    if (!RM) { resultEl.classList.remove("is-in"); void resultEl.offsetWidth; resultEl.classList.add("is-in"); }
    bookBtn.disabled = false; spinBtn.disabled = false; brakeBtn.disabled = true;
    setMeta("reel · locked");
    say(`Tonight: ${s.n}, ${s.c.replace(" · ", ", ")}.`);
    host.dispatchEvent(new CustomEvent("sr:pick", { bubbles: true, detail: { index: mod(Math.round(x), N), name: s.n, spin: spins } }));
    render();
  };

  /* ---------- simulation ---------- */
  const step = (h) => {
    if (phase === "spin") {
      freeT += h;
      v -= (0.06 * v + 0.2) * h;                       // bearing drag
      x += v * h;
      if (freeT > autoBrakeAt) brake();
    } else if (phase === "brake") {
      shoeP = Math.min(1, shoeP + h * 9);
      // the shoe travels in for ~0.1 s, then its friction is the deceleration that stops the drum at T
      if (shoeP > 0.35) brakeA = (v * v) / (2 * Math.max(0.03, T - x));
      const a = shoeP > 0.35 ? brakeA : 0.3;
      v = Math.max(0, v - a * h); x += v * h;
      shoeHeat = Math.min(1, shoeHeat + v * a * h * 0.012);
      if (v <= 0.02 || x >= T) { x = Math.min(x, T); v = 0; phase = "detent"; setMeta("detent · pawl in the notch"); }
    } else if (phase === "detent") {
      shoeP = Math.max(0, shoeP - h * 6);
      const goal = Math.floor(T - OVER + 0.5);
      v += (-240 * (x - goal) - 7 * v) * h; x += v * h;
      if (Math.abs(x - goal) < 0.002 && Math.abs(v) < 0.02) { x = goal; settle(); }
    }
    if (phase !== "brake") shoeP = Math.max(0, shoeP - h * 6);
    shoeHeat = Math.max(0, shoeHeat - h * 0.9);
    // lever spring
    if (!leverDrag) { pv += (-180 * pull - 9 * pv) * h; pull += pv * h; if (pull < -0.06) { pull = -0.06; pv = -pv * 0.3; } }
  };
  const restful = () => phase === "rest" && !leverDrag && Math.abs(pull) < 0.002 && Math.abs(pv) < 0.01 && shoeP <= 0 && shoeHeat <= 0.002;
  const tick = (t) => {
    raf = 0;
    let dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    while (dt > 1e-6) { const h = Math.min(dt, 1 / 240); step(h); dt -= h; }
    render();
    if (restful()) { pull = 0; pv = 0; shoeHeat = 0; render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (raf || !visible || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(tick);
  };

  /* ---------- lever + buttons ---------- */
  const fullPull = () => {
    if (phase === "spin" || phase === "brake") { brake(); return; }
    if (RM) { launch(1); return; }
    pull = 0.95; pv = 0; launch(0.85); kick();
  };
  on(spinBtn, "click", fullPull);
  on(brakeBtn, "click", () => { brake(); kick(); });
  on(bookBtn, "click", () => {
    const s = SPOTS[mod(Math.round(x), N)];
    bookBtn.textContent = "Requested ✓"; host.classList.add("is-booked");
    say(`Table requested at ${s.n} for 8 pm.`);
    host.dispatchEvent(new CustomEvent("sr:book", { bubbles: true, detail: { name: s.n } }));
  });
  on(spinBtn, "click", () => { bookBtn.textContent = "Book a table"; host.classList.remove("is-booked"); }, true);
  on(lever, "keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); fullPull(); } });
  on(lever, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    if (phase === "spin" || phase === "brake") { brake(); kick(); return; }
    try { lever.setPointerCapture(e.pointerId); } catch {}
    lever.focus({ preventScroll: true });
    leverDrag = { id: e.pointerId, y0: e.clientY, p0: pull, max: 0 };
    host.classList.add("is-drag"); kick();
  });
  on(lever, "pointermove", (e) => {
    if (!leverDrag || e.pointerId !== leverDrag.id) return;
    const travel = lever.clientHeight * 0.62;
    pull = clamp(leverDrag.p0 + (e.clientY - leverDrag.y0) / travel, 0, 1);
    leverDrag.max = Math.max(leverDrag.max, pull);
    if (RM) render(); else kick();
  });
  const leverUp = (e) => {
    if (!leverDrag || (e && e.pointerId !== leverDrag.id)) return;
    const d = leverDrag; leverDrag = null; host.classList.remove("is-drag");
    try { lever.releasePointerCapture(d.id); } catch {}
    if (d.max < 0.08) { fullPull(); return; }          // a tap pulls it all the way
    if (d.max > 0.25) launch((d.max - 0.25) / 0.75); else say("Pull the lever further to spin.");
    if (RM) { pull = 0; render(); } else kick();
  };
  on(lever, "pointerup", leverUp); on(lever, "pointercancel", leverUp); on(lever, "lostpointercapture", leverUp);

  /* ---------- lifecycle ---------- */
  const ro = new ResizeObserver(() => { measure(); render(); });
  ro.observe(win);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  x = 2; measure(); render();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    reelEl.replaceChildren(); reelEl.style.filter = "";
    host.classList.remove("is-drag", "is-spinning", "is-braking", "is-picked", "is-booked");
    leverDrag = null;
  };
}
