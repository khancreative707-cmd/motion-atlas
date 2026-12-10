import { clamp, reduced } from "../../js/core.js";

// Cassette Label Writer — a name input on an embossing label maker.
// Wheel: flywheel θ with detent torque −DETENT·sin(n·θ) (n = 40 characters). Seeking a letter adds a spring
// WHEEL_K·(θ* − θ) − 2ζ√K·ω (ζ 0.5: it rocks past and the detents catch it); dragged it follows the hand and coasts
// on friction into the nearest detent. Trigger: spring to 1 and back; the letter is stamped when it passes 0.85.
// Tape: each stamp feeds the strip one cell (x: cell → 0 on an under-damped spring) and the new letter pops from
// 1.35× as the plastic stress-whitens. Stick it on: FLIP flight of the strip onto the cassette label on a spring.

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -.&".split("");
const NCH = CHARS.length, STEPA = (Math.PI * 2) / NCH;
const WHEEL_K = 260, ZETA = 0.5, DETENT = 38, STEP = 1 / 240;
const norm = (s) => s.toUpperCase().split("").filter((c) => CHARS.includes(c)).join("");

export default function mount(root) {
  const host = root.querySelector(".ma-cassette-label-writer");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const input = q("[data-cw-input]"), wrap = q("[data-cw-wrap]"), slot = q("[data-cw-slot]"), wheelG = q("[data-cw-wheel]"), wheelBox = q("[data-cw-wheelbox]");
  const trigger = q("[data-cw-trigger]"), stickBtn = q("[data-cw-stick]"), clearBtn = q("[data-cw-clear]"), metaEl = q("[data-cw-meta]"), live = q("[data-cw-live]");
  const reels = [...host.querySelectorAll("[data-cw-reel]")];
  let strip = q("[data-cw-strip]");
  const RM = reduced();
  const MAX = clamp(parseInt(host.dataset.max, 10) || 18, 4, 30);
  input.maxLength = MAX;
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  /* ---------- wheel art ---------- */
  const NS = "http://www.w3.org/2000/svg";
  { const d = document.createElementNS(NS, "circle"); d.setAttribute("r", "92"); d.setAttribute("class", "cw-wheel-disc"); wheelG.append(d); }
  CHARS.forEach((ch, i) => {
    const a = i * STEPA, t = document.createElementNS(NS, "text");
    t.setAttribute("x", String(Math.sin(a) * 80)); t.setAttribute("y", String(-Math.cos(a) * 80 + 4)); t.setAttribute("text-anchor", "middle");
    t.setAttribute("transform", `rotate(${(a * 180) / Math.PI} ${Math.sin(a) * 80} ${-Math.cos(a) * 80})`);
    t.textContent = ch === " " ? "␣" : ch; wheelG.append(t);
  });

  /* ---------- state ---------- */
  let th = 0, w = 0, thT = null, held = false, trig = 0, trigV = 0, trigT = 0, firing = false, fireChar = null, stamped = "", queue = [];
  let feed = 0, feedV = 0, fresh = null, freshS = 1, freshV = 0;
  const timers = new Set();
  let fly = null, reelR = 0, raf = 0, last = 0, acc = 0, visible = true, alive = true, sayT = 0;
  const say = (m) => { clearTimeout(sayT); sayT = setTimeout(() => { if (alive) live.textContent = m; }, 220); };
  const selIdx = () => ((Math.round(-th / STEPA) % NCH) + NCH) % NCH;
  const targetFor = (i) => { let t = -i * STEPA; while (t - th > Math.PI) t -= Math.PI * 2; while (th - t > Math.PI) t += Math.PI * 2; return t; };

  /* ---------- strip ---------- */
  function addCell(ch, animate) {
    const c = document.createElement("span"); c.className = "cw-cell" + (ch === " " ? " is-space" : ""); c.textContent = ch === " " ? "\u00a0" : ch;
    strip.append(c);
    if (animate && !RM) { if (fresh) fresh.classList.remove("is-fresh"); fresh = c; c.classList.add("is-fresh"); freshS = 1.35; freshV = 0; feed += c.offsetWidth || 17; }
  }
  function snip() {
    const cells = [...strip.querySelectorAll(".cw-cell:not(.is-drop)")]; const c = cells[cells.length - 1]; if (!c) return;
    if (RM) { c.remove(); return; }
    c.classList.add("is-drop"); const tm = setTimeout(() => { c.remove(); timers.delete(tm); }, 620); timers.add(tm);
  }
  function rebuild(text) { strip.textContent = ""; [...text].forEach((ch) => addCell(ch, false)); stamped = text; fresh = null; }
  function meta() { metaEl.textContent = `${Math.min(MAX, (stamped + queue.join("")).length)} / ${MAX}`; }

  /* ---------- input → queue ---------- */
  function onInput() {
    const v = norm(input.value).slice(0, MAX);
    const planned = stamped + queue.join("");
    if (v === planned) return;
    if (v.startsWith(planned)) { queue.push(...v.slice(planned.length)); }
    else if (planned.startsWith(v)) {
      let cut = planned.length - v.length;
      while (cut > 0 && queue.length) { queue.pop(); cut--; }
      while (cut > 0 && stamped.length) { stamped = stamped.slice(0, -1); snip(); cut--; }
      say(v.length ? `Snipped. ${v.split("").join(" ")}` : "Strip empty.");
    } else { queue = []; rebuild(v); }
    if (RM) { while (queue.length) { const ch = queue.shift(); addCell(ch, false); stamped += ch; } say(`Label reads ${stamped || "nothing"}.`); }
    meta(); emitChange(); kick();
  }
  const emitChange = () => host.dispatchEvent(new CustomEvent("clw:change", { detail: { text: stamped + queue.join("") } }));
  on(input, "input", onInput);
  on(input, "keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); stick(); } });

  /* ---------- physics ---------- */
  function stamp(ch) {
    addCell(ch, true); stamped += ch;
    say(ch === " " ? "space" : ch);
    if (input.value.toUpperCase().replace(/[^A-Z0-9 \-.&]/g, "") !== stamped + queue.join("")) { /* keyboard-on-wheel stamp: mirror into input */ input.value = stamped + queue.join(""); emitChange(); }
    meta();
  }
  function step(dt) {
    // pick the next job
    if (!firing && thT === null && !held && queue.length) { const ch = queue[0]; thT = targetFor(CHARS.indexOf(ch)); fireChar = ch; }
    let tq = -DETENT * Math.sin(NCH * th) / NCH * 6;
    if (held) { /* angle set by the hand */ }
    else {
      if (thT !== null) {
        const k = WHEEL_K * (queue.length > 3 ? 1.8 : 1);
        tq += k * (thT - th) - 2 * ZETA * Math.sqrt(k) * w; tq *= 1;
        if (Math.abs(thT - th) < 0.012 && Math.abs(w) < 0.6) {
          th = thT; w = 0;
          if (fireChar !== null) { firing = true; trigT = 1; } thT = null;
        }
      } else tq -= 12 * w;
      w += tq * dt; th += w * dt;
    }
    // trigger
    trigV += (900 * (trigT - trig) - 2 * 0.6 * 30 * trigV) * dt; trig += trigV * dt;
    if (firing && trigT === 1 && trig > 0.85) {
      const ch = fireChar !== null ? fireChar : CHARS[selIdx()];
      if (fireChar !== null && queue[0] === fireChar) queue.shift();
      fireChar = null; trigT = 0; firing = false; stamp(ch);
    }
    // tape feed + fresh letter pop
    feedV += (-520 * feed - 2 * 0.45 * Math.sqrt(520) * feedV) * dt; feed += feedV * dt;
    freshV += (-700 * (freshS - 1) - 2 * 0.4 * Math.sqrt(700) * freshV) * dt; freshS += freshV * dt;
    // label flight
    if (fly) {
      fly.v += (-170 * fly.u - 2 * 0.62 * Math.sqrt(170) * fly.v) * dt; fly.u += fly.v * dt; reelR += dt * 260 * Math.abs(fly.u);
      if (Math.abs(fly.u) < 0.0015 && Math.abs(fly.v) < 0.01) { fly.u = 0; fly.done = true; }
    }
  }
  function render() {
    wheelG.setAttribute("transform", `rotate(${((th * 180) / Math.PI).toFixed(2)})`);
    trigger.style.setProperty("--t", clamp(trig, -0.1, 1.1).toFixed(3));
    strip.style.transform = `translateX(${feed.toFixed(2)}px)`;
    if (fresh) fresh.style.setProperty("--e", freshS.toFixed(3));
    if (fly) {
      const { el, dx, dy, r, s, u } = fly;
      el.style.transform = `translate(calc(-50% + ${(dx * u).toFixed(1)}px), ${(dy * u).toFixed(1)}px) rotate(${(r * (1 - u) + u * -8).toFixed(2)}deg) scale(${(s + (1 - s) * Math.max(0, u)).toFixed(3)})`;
      reels.forEach((rl) => rl.style.setProperty("--r", `${reelR.toFixed(1)}deg`));
      if (fly.done) fly = null;
    }
    const i = selIdx();
    if (wheelBox.getAttribute("aria-valuenow") !== String(i)) { wheelBox.setAttribute("aria-valuenow", String(i)); wheelBox.setAttribute("aria-valuetext", CHARS[i] === " " ? "space" : CHARS[i]); }
  }
  const busy = () => held || queue.length || firing || thT !== null || Math.abs(w) > 0.01 || Math.abs(Math.sin(NCH * th)) > 0.004 || Math.abs(trig) > 0.002 || Math.abs(trigV) > 0.01
    || Math.abs(feed) > 0.05 || Math.abs(feedV) > 0.1 || Math.abs(freshS - 1) > 0.002 || !!fly;
  function tick(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
    acc += dt; while (acc >= STEP) { step(STEP); acc -= STEP; }
    render();
    if (busy()) kick(); else { last = 0; if (fresh) { fresh.classList.remove("is-fresh"); fresh.style.removeProperty("--e"); fresh = null; } }
  }
  function kick() { if (RM && !fly) { render(); return; } if (!raf && visible && !document.hidden && alive) raf = requestAnimationFrame(tick); }
  const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };

  /* ---------- stick it on ---------- */
  function stick() {
    if (queue.length) { queue.forEach((ch) => { addCell(ch, false); stamped += ch; }); queue = []; firing = false; fireChar = null; thT = null; }
    const text = stamped.trim();
    if (!text) { say("Stamp a few letters first."); input.focus(); return; }
    slot.querySelectorAll(".cw-strip").forEach((s) => s.remove());
    const from = strip.getBoundingClientRect();
    const el = strip; el.removeAttribute("data-cw-strip"); el.style.transform = "";
    slot.append(el);
    const to = el.getBoundingClientRect(), sr = slot.getBoundingClientRect();
    const s = Math.min(1, (sr.width * 0.88) / Math.max(1, to.width));
    const r = (Math.random() * 2 - 1) * 2.6;
    if (RM) { el.style.transform = `translate(-50%, 0) rotate(${r.toFixed(2)}deg) scale(${s.toFixed(3)})`; }
    else { fly = { el, dx: from.left + from.width / 2 - (to.left + to.width / 2), dy: from.top + from.height / 2 - (to.top + to.height / 2), r, s, u: 1, v: 0, done: false }; }
    // fresh strip in the machine
    strip = document.createElement("div"); strip.className = "cw-strip"; strip.setAttribute("data-cw-strip", ""); wrap.append(strip);
    stamped = ""; fresh = null; input.value = ""; meta();
    say(`Label stuck on: ${text}.`);
    host.dispatchEvent(new CustomEvent("clw:stick", { detail: { text } }));
    kick();
  }
  on(stickBtn, "click", stick);
  on(clearBtn, "click", () => { queue = []; thT = null; firing = false; fireChar = null; rebuild(""); input.value = ""; meta(); say("New strip loaded."); emitChange(); input.focus(); kick(); });

  /* ---------- wheel: drag + keys ---------- */
  let pid = null, lastA = 0, lastT = 0;
  const angAt = (e) => { const r = wheelBox.getBoundingClientRect(); return Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))); };
  on(wheelBox, "pointerdown", (e) => { if (e.button > 0 || pid !== null) return; pid = e.pointerId; wheelBox.setPointerCapture(pid); e.preventDefault(); wheelBox.focus({ preventScroll: true }); held = true; thT = null; w = 0; lastA = angAt(e); lastT = performance.now(); kick(); });
  on(wheelBox, "pointermove", (e) => {
    if (e.pointerId !== pid) return;
    const a = angAt(e); let d = a - lastA; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
    const now = performance.now(), dt = Math.max(0.008, (now - lastT) / 1000);
    th += d; w = w * 0.5 + (d / dt) * 0.5; lastA = a; lastT = now;
    if (RM) { th = Math.round(th / STEPA) * STEPA; render(); }
    kick();
  });
  const up = (e) => { if (e.pointerId !== pid) return; pid = null; held = false; if (performance.now() - lastT > 80) w = 0; if (RM) { th = Math.round(th / STEPA) * STEPA; w = 0; render(); } kick(); };
  on(wheelBox, "pointerup", up); on(wheelBox, "pointercancel", up);
  on(wheelBox, "keydown", (e) => {
    const i = selIdx();
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); if (RM) { th = -((i + 1) % NCH) * STEPA; render(); } else { thT = targetFor((i + 1) % NCH); fireChar = null; kick(); } }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); if (RM) { th = -((i + NCH - 1) % NCH) * STEPA; render(); } else { thT = targetFor((i + NCH - 1) % NCH); fireChar = null; kick(); } }
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault(); if (stamped.length + queue.length >= MAX) { say("The strip is full."); return; }
      if (RM) { stamp(CHARS[i]); return; }
      if (!firing) { firing = true; fireChar = null; trigT = 1; kick(); }
    }
  });

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(host);
  const onVis = () => { if (document.hidden) stop(); else kick(); };
  document.addEventListener("visibilitychange", onVis);
  render(); meta();

  host.__clw = { set: (t) => { input.value = norm(t).slice(0, MAX); onInput(); }, stick, get text() { return stamped + queue.join(""); } };
  return () => {
    alive = false; stop(); clearTimeout(sayT); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    offs.forEach((u) => u()); timers.forEach(clearTimeout); wheelG.textContent = "";
    slot.querySelectorAll(".cw-strip").forEach((x) => x.remove()); wrap.textContent = ""; const fresh0 = document.createElement("div"); fresh0.className = "cw-strip"; fresh0.setAttribute("data-cw-strip", ""); wrap.append(fresh0); delete host.__clw;
  };
}
