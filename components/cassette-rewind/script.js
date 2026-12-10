import { clamp, reduced } from "../../js/core.js";

// Cassette Rewind Timeline — conserved tape. Position p (0..1) moves tape from the left reel to the right one;
// pack area is conserved: rL = sqrt(R0² + K(1-p)), rR = sqrt(R0² + K p). Tape speed is shared, so each reel's angular
// speed is v / r (the small one whirs). The transport has a motor: wind speed chases its target with inertia.

const DUR = 214, FF = 16, MARKS = [0, 52, 101, 158], NAMES = ["Intro, ish", "The plan", "The doubts", "Fine, go"];
const HUB = 14, RMAX = 38, CX_L = 150, CX_R = 250, CY = 141;
const fmt = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const words = (s) => { s = Math.round(s); const m = Math.floor(s / 60), r = s % 60; return (m ? m + (m === 1 ? " minute " : " minutes ") : "") + r + " seconds"; };

export default function mount(root) {
  const host = root.querySelector(".ma-cassette-rewind");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const tape = q("[data-cr-tape]"), packL = q("[data-cr-packL]"), packR = q("[data-cr-packR]"), hubL = q("[data-cr-hubL]"), hubR = q("[data-cr-hubR]");
  const run = q("[data-cr-run]"), timeEl = q("[data-cr-time]"), chEl = q("[data-cr-chapter]"), readout = q("[data-cr-readout]"), live = q("[data-cr-live]");
  const counter = q("[data-cr-counter]"), marksEl = q("[data-cr-marks]");
  const bRew = q("[data-cr-rew]"), bPlay = q("[data-cr-play]"), bFF = q("[data-cr-ff]"), bStop = q("[data-cr-stop]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  // odometer: 3 digit wheels that roll (vertical strip of 0-9 + 0)
  const wheels = [];
  for (let i = 0; i < 3; i++) {
    const w = document.createElement("span"); w.className = "cr-wheel";
    const s = document.createElement("span"); s.className = "cr-strip";
    s.innerHTML = Array.from({ length: 11 }, (_, k) => `<i>${k % 10}</i>`).join("");
    w.appendChild(s); counter.appendChild(w); wheels.push(s);
  }
  const R0 = 15.5, K = (RMAX * RMAX - R0 * R0) / 1;   // all tape on one reel -> RMAX
  MARKS.forEach((m, i) => { if (!i) return; const t = document.createElement("i"); t.style.left = (m / DUR) * 100 + "%"; marksEl.appendChild(t); });

  let pos = 0, mode = "stop", vel = 0, angL = 0, angR = 0, raf = 0, last = 0, visible = true, drag = null, lastCh = -1, flutter = 0;
  const target = () => (mode === "play" ? 1 : mode === "ff" ? FF : mode === "rew" ? -FF : 0);

  const chapter = (s) => { let c = 0; MARKS.forEach((m, i) => { if (s >= m) c = i; }); return c; };
  const setMode = (m, say = true) => {
    mode = m;
    [[bRew, "rew"], [bPlay, "play"], [bFF, "ff"]].forEach(([b, k]) => b.setAttribute("aria-pressed", String(m === k)));
    host.dataset.mode = m;
    if (RM && (m === "ff" || m === "rew")) { const c = chapter(pos); pos = m === "ff" ? (MARKS[c + 1] ?? DUR) : (pos - MARKS[c] > 2 ? MARKS[c] : MARKS[Math.max(0, c - 1)]); mode = "stop"; [bRew, bPlay, bFF].forEach((b) => b.setAttribute("aria-pressed", "false")); render(); announce(); return; }
    if (say) live.textContent = { play: "Playing", ff: "Fast forward", rew: "Rewinding", stop: "Stopped at " + fmt(pos) }[m];
    kick();
  };
  const announce = () => { live.textContent = `${NAMES[chapter(pos)]}, ${fmt(pos)}`; };

  const render = () => {
    const p = pos / DUR;
    const rL = Math.sqrt(R0 * R0 + K * (1 - p)) , rR = Math.sqrt(R0 * R0 + K * p);
    const rl = Math.min(RMAX, Math.max(HUB, rL)), rr = Math.min(RMAX, Math.max(HUB, rR));
    packL.setAttribute("r", rl.toFixed(2)); packR.setAttribute("r", rr.toFixed(2));
    hubL.setAttribute("transform", `translate(${CX_L} ${CY}) rotate(${(angL % 360).toFixed(1)})`);
    hubR.setAttribute("transform", `translate(${CX_R} ${CY}) rotate(${(angR % 360).toFixed(1)})`);
    run.setAttribute("d", `M${CX_L} ${CY + rl} L${CX_R} ${CY + rr}`);
    const s = Math.round(pos);
    timeEl.textContent = fmt(pos); readout.textContent = `${fmt(pos)} / ${fmt(DUR)}`;
    const c = chapter(pos); chEl.textContent = NAMES[c];
    if (c !== lastCh) { lastCh = c; host.classList.remove("is-tick"); void host.offsetWidth; host.classList.add("is-tick"); }
    const od = pos / DUR * 999 + 0; // counter reads like a tape deck: 000..999
    const d = [Math.floor(od / 100) % 10, Math.floor(od / 10) % 10, od % 10];
    wheels.forEach((w, i) => { w.style.transform = `translateY(${-(d[i]) * (100 / 11)}%)`; });
    tape.setAttribute("aria-valuenow", String(s)); tape.setAttribute("aria-valuetext", `${words(s)} of ${fmt(DUR)}`);
    host.style.setProperty("--cr-fl", flutter.toFixed(2));
  };

  const tick = (now) => {
    raf = 0;
    if (!visible) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (!drag) {
      const tg = target();
      // motor inertia: heavy to wind up, quicker to brake
      const rate = Math.abs(tg) > Math.abs(vel) ? 3.2 : 6.5;
      vel += (tg - vel) * (1 - Math.exp(-dt * rate));
      if (Math.abs(vel - tg) < 0.01) vel = tg;
    }
    const dpos = vel * dt;
    pos = clamp(pos + dpos, 0, DUR);
    if ((pos <= 0 && vel < 0) || (pos >= DUR && vel > 0)) { vel = 0; if (mode !== "stop") { const m = mode; setMode("stop", false); live.textContent = m === "play" || m === "ff" ? "End of tape" : "Start of tape"; } }
    const p = pos / DUR, rL = Math.max(HUB, Math.sqrt(R0 * R0 + K * (1 - p))), rR = Math.max(HUB, Math.sqrt(R0 * R0 + K * p));
    // linear tape speed (px of tape/s) = v * 3.2 ; angular deg/s = speed / r
    const sp = vel * 52;
    angL += (sp / rL) * dt * 57.3 * 0.55; angR += (sp / rR) * dt * 57.3 * 0.55;
    flutter += ((Math.min(1, Math.abs(vel) / 8) ) - flutter) * (1 - Math.exp(-dt * 8));
    render();
    if (!raf && (Math.abs(vel) > 0.005 || mode !== "stop" || drag || flutter > 0.01)) raf = requestAnimationFrame(tick);
  };
  const kick = () => { if (!raf && visible && !RM) { last = 0; raf = requestAnimationFrame(tick); } };
  if (RM) { /* still: transport jumps, no loop */ }

  /* ---------- input ---------- */
  const seek = (s, say = true) => { pos = clamp(s, 0, DUR); render(); if (say) announce(); kick(); };
  on(bRew, "click", () => setMode(mode === "rew" ? "stop" : "rew"));
  on(bFF, "click", () => setMode(mode === "ff" ? "stop" : "ff"));
  on(bPlay, "click", () => setMode(mode === "play" ? "stop" : "play"));
  on(bStop, "click", () => setMode("stop"));
  on(tape, "keydown", (e) => {
    const d = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 30, PageDown: -30 }[e.key];
    if (d !== undefined) { e.preventDefault(); seek(pos + d); }
    else if (e.key === "Home") { e.preventDefault(); seek(0); } else if (e.key === "End") { e.preventDefault(); seek(DUR); }
    else if (e.key === " ") { e.preventDefault(); setMode(mode === "play" ? "stop" : "play"); }
  });
  // drag: grabbing the cassette hauls the tape; release flings it at the hand's velocity
  on(tape, "pointerdown", (e) => {
    tape.setPointerCapture?.(e.pointerId); drag = { x: e.clientX, t: performance.now(), v: 0 }; kick();
    mode = "stop"; [bRew, bPlay, bFF].forEach((b) => b.setAttribute("aria-pressed", "false"));
  });
  on(tape, "pointermove", (e) => {
    if (!drag) return;
    const w = tape.getBoundingClientRect().width, now = performance.now();
    const ds = ((e.clientX - drag.x) / w) * DUR * 0.9; const dtm = Math.max(1, now - drag.t) / 1000;
    drag.v = drag.v * 0.6 + (ds / dtm) * 0.4; drag.x = e.clientX; drag.t = now;
    pos = clamp(pos + ds, 0, DUR); vel = clamp(drag.v, -FF * 3, FF * 3);
    if (RM) render();
  });
  const end = () => { if (!drag) return; drag = null; vel = clamp(vel, -FF, FF); if (RM) { vel = 0; announce(); } else { live.textContent = ""; } kick(); };
  on(tape, "pointerup", end); on(tape, "pointercancel", end);

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  render();
  return () => { offs.forEach((f) => f()); io.disconnect(); cancelAnimationFrame(raf); raf = 0; drag = null; mode = "stop"; };
}
