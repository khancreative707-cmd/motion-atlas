// Morse Lamp Copy — a louvre-shutter signal lamp keyed by a schedule (or by hand) and read back by a receiver.
// Trigger bar b ∈ {0 closed, 1 open}. Slat k follows the bar through linkage play: target_k = b delayed by k·6 ms;
// its angle φ_k (0 = closed, π/2 = edge-on/open) is a damped spring with hard stops at 0 and π/2 (restitution 0.3).
// Slat looks like scaleY = |cos φ| and passes light 1 − |cos φ|; lamp transmission T = mean over slats.
// The receiver thresholds T (0.5) with timestamps: on > 2u = dah else dit; off ≥ 2.5u ends a letter, ≥ 6u a word.
import { clamp, reduced } from "../../js/core.js";

const CODE = { A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
  0: "-----", 1: ".----", 2: "..---", 3: "...--", 4: "....-", 5: ".....", 6: "-....", 7: "--...", 8: "---..", 9: "----." };
const DECODE = Object.fromEntries(Object.entries(CODE).map(([k, v]) => [v, k]));
const HALF = Math.PI / 2;

export default function mount(root) {
  const host = root.querySelector(".ma-morse-lamp-copy");
  if (!host) return () => {};
  const lamp = host.querySelector("[data-mc-lamp]"), slatEls = [...host.querySelectorAll(".mc-slats i")], copyBtn = host.querySelector("[data-mc-copy]"), copyT = host.querySelector("[data-mc-copy-t]");
  const out = { tape: host.querySelector("[data-mc-tape]"), text: host.querySelector("[data-mc-text]"), wpm: host.querySelector("[data-mc-wpm]"), live: host.querySelector("[data-mc-live]"), hint: host.querySelector("[data-mc-hint]"), val: host.querySelector("[data-mc-val]") };
  const calm = reduced(), U = clamp(parseInt(host.dataset.unit, 10) || 130, 90, 300) / 1000;
  const msg = (host.dataset.msg || "OK").toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 8) || "OK";
  const value = host.dataset.value || "";
  const listeners = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); listeners.push(() => el.removeEventListener(ev, fn, o)); };
  if (value && out.val) out.val.textContent = value.length > 18 ? `${value.slice(0, 12)}…${value.slice(-4)}` : value;

  // ---- shutter
  const slats = slatEls.map((el, k) => ({ el, phi: 0, v: 0, lag: k * 0.006, shown: -1 }));
  let bar = 0, hist = [];            // bar history for the linkage delay: [t, b]
  let clock = 0;
  const barAt = (t) => { for (let i = hist.length - 1; i >= 0; i--) if (hist[i][0] <= t) return hist[i][1]; return 0; };
  const setBar = (b) => { if (b === bar) return; bar = b; hist.push([clock, b]); if (hist.length > 40) hist.shift(); kick(); };

  // ---- sender schedule
  let sched = [], sIdx = 0, sendT = 0, sending = false;
  const build = (text) => {
    const s = []; let t = 0.15;
    [...text].forEach((ch, ci) => {
      if (ch === " ") { t += 4 * U; return; }
      const code = CODE[ch]; if (!code) return;
      [...code].forEach((sym, i) => { s.push([t, 1]); t += (sym === "." ? 1 : 3) * U; s.push([t, 0]); t += U; });
      t += 2 * U; void ci;
    });
    return s;
  };

  // ---- receiver (reads the light)
  let rxOn = false, rxEdge = 0, sym = "", word = "", lastOff = 0, rxText = "", dits = [], expectAck = false, idleRx = true;
  const tapeAdd = (cls) => {
    const el = document.createElement(cls === "sep" ? "s" : "b"); if (cls !== "sep") el.className = cls; out.tape.append(el);
    while (out.tape.scrollWidth > out.tape.clientWidth && out.tape.firstChild) out.tape.firstChild.remove();
  };
  const showText = () => {
    out.text.textContent = rxText + (sym ? "·" : "");
    if (expectAck && rxText.trim() === msg && !sending) { const ok = document.createElement("span"); ok.className = "ok"; ok.textContent = "ack"; out.text.append(ok); }
  };
  const endLetter = () => {
    if (!sym) return; const ch = DECODE[sym] || "?"; rxText += ch; sym = ""; tapeAdd("sep"); showText();
  };
  const rx = (T) => {
    const lit = rxOn ? T > 0.42 : T > 0.58;               // a little hysteresis so a ringing slat doesn't double-count
    if (lit && !rxOn) {
      rxOn = true; const gap = clock - rxEdge;
      if (!idleRx && gap >= 6 * U) { endLetter(); rxText += " "; } else if (!idleRx && gap >= 2.4 * U) endLetter();
      if (idleRx) { rxText = ""; out.tape.textContent = ""; idleRx = false; }
      rxEdge = clock;
    } else if (!lit && rxOn) {
      rxOn = false; const d = clock - rxEdge; rxEdge = clock; lastOff = clock;
      const s = d > 2 * U ? "-" : "."; sym += s; tapeAdd(s === "." ? "dit" : "dah"); dits.push(d); showText();
      if (dits.length > 1) { const dit = Math.min(...dits.slice(-8)); out.wpm.textContent = `${Math.round(1.2 / Math.max(0.04, Math.min(dit, d > 2 * U ? d / 3 : d)))} wpm`; }
    }
    if (!rxOn && !idleRx && sym && clock - lastOff > 2.6 * U) endLetter();
    if (!rxOn && !idleRx && !sym && clock - lastOff > 7 * U && !sending && !keying) {
      idleRx = true; const t = rxText.trim();
      if (t) { host.dispatchEvent(new CustomEvent("mc:received", { detail: { text: t } })); say(expectAck ? `Copied. The lamp signalled ${t.split("").join(" ")}.` : `Received ${t.split("").join(" ")}.`); }
      showText(); dits = [];
    }
  };

  // ---- loop
  let raf = 0, last = 0, visible = false;
  const tick = (now) => {
    raf = 0;
    const dt = Math.min(0.1, (now - (last || now)) / 1000) || 1 / 60; last = now;   // real time (substepped below): slow phones must not slow the Morse
    let busy = false;
    // advance in small substeps so dits stay crisp at low frame rates
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    for (let s = 0; s < n; s++) {
      clock += h;
      if (sending) {
        sendT += h;
        while (sIdx < sched.length && sched[sIdx][0] <= sendT) { setBar(sched[sIdx][1]); sIdx++; }
        if (sIdx >= sched.length) sending = false;
      }
      let T = 0;
      for (const sl of slats) {
        const tgt = barAt(clock - sl.lag) ? HALF : 0, k = 2600, c = 2 * Math.sqrt(k) * 0.5;
        if (calm) { sl.phi = tgt; sl.v = 0; }
        else {
          sl.v += (-k * (sl.phi - tgt) - c * sl.v) * h; sl.phi += sl.v * h;
          if (sl.phi < 0) { sl.phi = 0; sl.v = -sl.v * 0.3; }
          if (sl.phi > HALF) { sl.phi = HALF; sl.v = -sl.v * 0.3; }
        }
        T += 1 - Math.abs(Math.cos(sl.phi));
        if (Math.abs(sl.phi - tgt) > 0.002 || Math.abs(sl.v) > 0.05) busy = true;
      }
      T /= slats.length;
      rx(T);
      if (s === n - 1) {
        for (const sl of slats) { const sc = Math.round(Math.max(0.04, Math.abs(Math.cos(sl.phi))) * 1000) / 1000; if (sc !== sl.shown) { sl.shown = sc; sl.el.style.setProperty("--s", sc); } }
        host.style.setProperty("--mc-t", T.toFixed(3));
      }
    }
    if (busy || sending || keying || !idleRx) kick();
  };
  const kick = () => { if (!raf && visible && !document.hidden) { if (performance.now() - last > 100) last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  // ---- copy
  let liveT = 0, resetT = 0, alive = true;
  const say = (m) => { clearTimeout(liveT); liveT = setTimeout(() => { out.live.textContent = m; }, 200); };
  const signal = (text) => {
    expectAck = true;
    if (calm) {          // no flashing: write the tape and the message straight away, glow once
      out.tape.textContent = ""; [...text].forEach((ch) => { [...(CODE[ch] || "")].forEach((s) => tapeAdd(s === "." ? "dit" : "dah")); tapeAdd("sep"); });
      rxText = text; idleRx = true; showText(); host.style.setProperty("--mc-t", "0.6");
      clearTimeout(resetT); resetT = setTimeout(() => { if (alive) host.style.setProperty("--mc-t", "0"); }, 900);
      host.dispatchEvent(new CustomEvent("mc:received", { detail: { text } })); say(`Copied. Signal ${text}.`); return;
    }
    sched = build(text); sIdx = 0; sendT = 0; sending = true; setBar(0); kick();
  };
  on(copyBtn, "click", async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(value); ok = true; } catch (e) {
      // older/locked-down browsers: the textarea + execCommand fallback (kept inside the component, removed at once)
      const ta = document.createElement("textarea"); ta.value = value; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0;left:-9999px";
      host.append(ta); ta.select(); try { ok = document.execCommand("copy"); } catch (e2) { ok = false; } ta.remove();
    }
    copyT.textContent = ok ? "Copied" : "Copy failed";
    if (!ok) { say("Could not copy. Select the key and copy it manually."); return; }
    host.dispatchEvent(new CustomEvent("mc:copied", { detail: { value } }));
    signal(msg);
    clearTimeout(resetT); resetT = setTimeout(() => { if (alive) copyT.textContent = "Copy"; }, 2600);
  });

  // ---- hand keying
  let keying = false;
  const keyDown = () => { if (calm) return; if (sending) sending = false; expectAck = false; keying = true; lamp.classList.add("keying"); setBar(1); kick(); };
  const keyUp = () => { if (!keying) return; keying = false; lamp.classList.remove("keying"); setBar(0); kick(); };
  on(lamp, "pointerdown", (e) => { if (e.button > 0) return; lamp.setPointerCapture(e.pointerId); e.preventDefault(); keyDown(); });
  on(lamp, "pointerup", keyUp); on(lamp, "pointercancel", keyUp); on(lamp, "lostpointercapture", keyUp);
  on(lamp, "keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { keyDown(); e.preventDefault(); } else if (e.key === " " || e.key === "Enter") e.preventDefault(); });
  on(lamp, "keyup", (e) => { if (e.key === " " || e.key === "Enter") { keyUp(); e.preventDefault(); } });
  on(lamp, "blur", keyUp);
  if (calm) out.hint.textContent = "Copy the key";

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? kick() : stop(); });
  io.observe(host);
  const onVis = () => (document.hidden ? (keyUp(), stop()) : kick());
  document.addEventListener("visibilitychange", onVis);

  return () => {
    alive = false; stop(); clearTimeout(liveT); clearTimeout(resetT); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    listeners.forEach((u) => u());
  };
}
