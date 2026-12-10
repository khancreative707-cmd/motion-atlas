import { clamp, reduced } from "../../js/core.js";

// Typewriter Carriage: a real <textarea> whose value is typed onto a sheet riding a moving carriage.
// The strike point never moves; the carriage does. Each keystroke swings a typebar from its slot in the basket,
// lifts the ribbon and leaves a glyph with its own baseline error, tilt and ink density; then the escapement lets the
// carriage step one character left (a stiff, slightly underdamped spring). Near the right margin the bell rings.
// Enter (or the lever) throws a carriage return: the carriage glides home on a softer spring with a thunk and the
// platen ratchets the paper up a line. Backspace backs the carriage up and x-strikes the letter before it lifts off.
// The textarea stays the single source of truth, so forms, autofill, IME and screen readers all keep working.

const STEP = 1 / 240;
const PAD_X = 64;            // paper inset inside the carriage (room for the knob and lever)
const BELL_BEFORE = 7;       // the margin bell rings this many characters before the margin
const MAX_GHOSTS = 14;

const SPRINGS = {
  step: { k: 1500, z: 0.42 },     // escapement: snappy, a hair of overshoot
  glide: { k: 230, z: 0.68 },     // carriage return: heavy, lands with a small bump
  feed: { k: 520, z: 0.8 },       // platen line feed
  lever: { k: 260, z: 0.38 },
  jolt: { k: 900, z: 0.3 },
};

/* ---------- opt-in Web Audio (no AudioContext until the switch is turned on) ---------- */
function createSynth() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  let ctx;
  try { ctx = new AC(); } catch { return null; }
  const master = ctx.createGain(); master.gain.value = 0.5;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5;
  master.connect(comp); comp.connect(ctx.destination);
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
  const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const noise = (t, dur, type, freq, q, peak) => {
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 0.3); s.stop(t + dur + 0.02);
  };
  const tone = (t, type, f0, f1, dur, peak) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  };
  const sounds = {
    key(t, s = 1) { noise(t, 0.035, "bandpass", 2300 + Math.random() * 900, 0.9, 0.55 * s); tone(t, "sine", 150, 70, 0.06, 0.3 * s); tone(t + 0.001, "triangle", 3100, 2900, 0.025, 0.04 * s); },
    space(t) { tone(t, "sine", 120, 60, 0.07, 0.28); noise(t, 0.03, "lowpass", 900, 0.7, 0.25); },
    back(t) { noise(t, 0.03, "bandpass", 1600, 1.2, 0.4); tone(t, "sine", 210, 120, 0.04, 0.16); },
    bell(t) { [[2093, 0.22, 1.4], [2093 * 2.76, 0.06, 0.6], [2093 * 5.4, 0.025, 0.3]].forEach(([f, p, dur]) => tone(t, "sine", f, f, dur, p)); },
    ret(t) { for (let i = 0; i < 7; i++) noise(t + i * 0.034, 0.012, "highpass", 3200, 0.7, 0.18); noise(t + 0.3, 0.09, "lowpass", 700, 0.8, 0.5); tone(t + 0.3, "sine", 95, 55, 0.12, 0.4); },
  };
  return {
    play(name, arg) { if (ctx.state !== "running") return; const f = sounds[name]; if (f) f(ctx.currentTime + 0.004, arg); },
    resume() { return ctx.resume ? ctx.resume() : Promise.resolve(); },
    suspend() { return ctx.suspend ? ctx.suspend() : Promise.resolve(); },
    close() { try { return ctx.close(); } catch { return Promise.resolve(); } },
  };
}

const esc = (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : c);
const pad3 = (n) => String(n).padStart(3, "0");
const pad2 = (n) => String(n).padStart(2, "0");

export default function mount(root) {
  const host = root.querySelector(".ma-typewriter-carriage");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const form = q("[data-tc-form]"), win = q("[data-tc-window]"), carriage = q("[data-tc-carriage]"), paper = q("[data-tc-paper]");
  const linesEl = q("[data-tc-lines]"), ghostsEl = q("[data-tc-ghosts]"), hint = q(".tc-hint"), platen = q(".tc-platen"), lever = q("[data-tc-lever]");
  const bar = q(".tc-bar"), ribbon = q(".tc-ribbon"), guide = q(".tc-guide"), bell = q(".tc-bell"), input = q(".tc-input"), fanG = q("[data-tc-fan]");
  const soundBtn = q("[data-tc-sound]"), soundLabel = q("[data-tc-sound-label]"), returnBtn = q("[data-tc-return]");
  const countEl = q("[data-tc-count]"), metaEl = q("[data-tc-meta]"), live = q("[data-tc-live]");
  if (!win || !input || !linesEl) return () => {};

  const RM = reduced();
  const COLS = clamp(parseInt(host.dataset.cols, 10) || 42, 12, 90);
  const MAX = input.maxLength > 0 ? input.maxLength : 600;
  const offs = [], timers = new Set(), anims = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  const animate = (el, kf, o) => { if (RM || !el || !el.animate) return; const a = el.animate(kf, o); anims.add(a); a.onfinish = a.oncancel = () => anims.delete(a); };

  /* ---------- typebar basket (one bar per slot, like a real segment) ---------- */
  const SLOTS = 40, SPREAD = 64;
  const slotAngle = (i) => -SPREAD + (i * 2 * SPREAD) / (SLOTS - 1);
  if (fanG) {
    const ns = "http://www.w3.org/2000/svg";
    for (let i = 0; i < SLOTS; i++) {
      const a = (slotAngle(i) * Math.PI) / 180, l = document.createElementNS(ns, "line");
      l.setAttribute("x1", (Math.sin(a) * 34).toFixed(2)); l.setAttribute("y1", (-Math.cos(a) * 34).toFixed(2));
      l.setAttribute("x2", (Math.sin(a) * 96).toFixed(2)); l.setAttribute("y2", (-Math.cos(a) * 96).toFixed(2));
      fanG.append(l);
    }
  }
  const fanLines = fanG ? [...fanG.children] : [];
  const KEYS = "qwertyuiopasdfghjklzxcvbnm1234567890.,;'-?";
  const slotFor = (c) => { const i = KEYS.indexOf(c.toLowerCase()); return i >= 0 ? Math.round((i / (KEYS.length - 1)) * (SLOTS - 1)) : (c.charCodeAt(0) * 7) % SLOTS; };

  /* ---------- model: the string, one material record per glyph, and its layout ---------- */
  let text = "";
  let styles = [];   // per index: { dy, r, o, g, cls }
  let pos = [];      // per index: { line, col }
  let lineList = [[]];
  let endPos = { line: 0, col: 0 };

  const rnd = Math.random;
  const material = (c) => {
    if (c === " " || c === "\n") return { dy: 0, r: 0, o: 1, g: 90, cls: "sp" };
    const x = rnd();
    return {
      dy: +(((rnd() - 0.5) * 1.1) + (rnd() < 0.07 ? (rnd() - 0.5) * 1.8 : 0)).toFixed(2), // baseline error: mostly small, sometimes a worn slug
      r: +((rnd() - 0.5) * 2.4).toFixed(2),
      o: +(0.7 + rnd() * 0.3).toFixed(2),                                                 // ink density follows how hard the key was hit
      g: [0, 90, 180, 270][(rnd() * 4) | 0],
      cls: x < 0.24 ? "is-uneven" : x > 0.93 ? "is-heavy" : "",
    };
  };

  const layout = () => {
    pos = new Array(text.length);
    lineList = [[]];
    let cur = lineList[0];
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === "\n") { pos[i] = { line: lineList.length - 1, col: cur.length }; cur = []; lineList.push(cur); continue; }
      if (cur.length >= COLS) {
        if (c === " ") { pos[i] = { line: lineList.length - 1, col: cur.length }; cur = []; lineList.push(cur); continue; }
        let k = -1;
        for (let j = cur.length - 1; j >= 0; j--) if (text[cur[j]] === " ") { k = j; break; }
        const carry = k >= 0 ? cur.splice(k + 1) : [];
        cur = carry; lineList.push(cur);
        const ln = lineList.length - 1;
        carry.forEach((idx, n) => { pos[idx] = { line: ln, col: n }; });
      }
      pos[i] = { line: lineList.length - 1, col: cur.length };
      cur.push(i);
    }
    endPos = { line: lineList.length - 1, col: Math.min(cur.length, COLS) };
  };

  const caretPos = () => {
    const k = document.activeElement === input ? clamp(input.selectionEnd ?? text.length, 0, text.length) : text.length;
    return k >= text.length ? endPos : pos[k];
  };

  const paint = (fresh = -1) => {
    let h = "";
    for (const ln of lineList) {
      h += '<div class="tc-line">';
      for (const i of ln) {
        const s = styles[i], c = text[i];
        h += `<span class="${s.cls}${i === fresh ? " is-fresh" : ""}" style="--dy:${s.dy}px;--r:${s.r}deg;--o:${s.o};--g:${s.g}deg">${esc(c)}</span>`;
      }
      h += "</div>";
    }
    linesEl.innerHTML = h;
    paper.style.minHeight = Math.max(900, mt + (lineList.length + 8) * LH) + "px";
    hint.hidden = text.length > 0 || focused;
  };

  /* ---------- metrics ---------- */
  let chW = 9.6, LH = 27, ml = 36, mt = 24, strikeX = 300, strikeY = 128;
  const measure = () => {
    const probe = document.createElement("span");
    probe.textContent = "M".repeat(20);
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre;font:inherit";
    linesEl.append(probe);
    chW = probe.getBoundingClientRect().width / 20 || 9.6;
    probe.remove();
    LH = parseFloat(getComputedStyle(linesEl).lineHeight) || 27;
    ml = linesEl.offsetLeft; mt = linesEl.offsetTop;
    strikeX = win.clientWidth / 2;
    strikeY = guide.offsetTop - 2;
    const pw = Math.round(COLS * chW + ml * 2);
    paper.style.width = pw + "px";
    carriage.style.width = pw + PAD_X * 2 + "px";
    paper.style.left = PAD_X + "px";
  };

  /* ---------- physics: carriage x, paper feed y, lever angle, a vertical jolt ---------- */
  const S = {
    x: { v: 0, x: 0, t: 0, p: SPRINGS.step },
    y: { v: 0, x: 0, t: 0, p: SPRINGS.feed },
    lev: { v: 0, x: 0, t: 0, p: SPRINGS.lever },
    jolt: { v: 0, x: 0, t: 0, p: SPRINGS.jolt },
  };
  const targetsFor = (p) => ({ x: strikeX - (PAD_X + ml + p.col * chW + chW / 2), y: strikeY - (mt + p.line * LH + LH / 2) });
  let caret = { line: 0, col: 0 };

  const render = () => {
    carriage.style.transform = `translate3d(${S.x.x.toFixed(2)}px, ${S.jolt.x.toFixed(2)}px, 0)`;
    paper.style.transform = `translate3d(0, ${S.y.x.toFixed(2)}px, 0)`;
    platen.style.backgroundPosition = `0 ${(S.y.x * 0.9).toFixed(1)}px, 0 0`;
    lever.style.transform = `rotate(${S.lev.x.toFixed(2)}deg)`;
  };

  let raf = 0, last = 0, acc = 0, visible = true;
  const settled = () => Object.values(S).every((s) => Math.abs(s.t - s.x) < 0.05 && Math.abs(s.v) < 0.5);
  const step = (h) => {
    for (const s of Object.values(S)) {
      const { k, z } = s.p;
      s.v += (k * (s.t - s.x) - 2 * z * Math.sqrt(k) * s.v) * h;
      s.x += s.v * h;
    }
  };
  const snap = () => { for (const s of Object.values(S)) { s.x = s.t; s.v = 0; } render(); };
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    if (settled()) { snap(); return; }
    render();
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (RM) { snap(); return; }
    if (raf || !visible || document.hidden) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  };

  let escapement = 0;
  const moveTo = (p, { glide = false, now = false } = {}) => {
    caret = p;
    const tg = targetsFor(p);
    const go = () => {
      S.x.p = glide || Math.abs(tg.x - S.x.t) > chW * 2.5 ? SPRINGS.glide : SPRINGS.step;
      S.x.t = tg.x; S.y.t = tg.y;
      kick();
    };
    clearTimeout(escapement); timers.delete(escapement);
    if (now || RM) go(); else escapement = later(go, 42); // the escapement releases as the typebar falls back
    updateMeta();
  };

  /* ---------- effects ---------- */
  let synth = null, soundOn = false;
  const sfx = (name, arg) => { if (soundOn && synth) synth.play(name, arg); };
  const say = (msg) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = msg; }, 30); };

  const strike = (c) => {
    if (c === " ") { sfx("space"); S.jolt.v += 18; return; }
    const slot = slotFor(c), a = slotAngle(slot);
    fanLines.forEach((l, i) => l.classList.toggle("is-hot", i === slot));
    animate(bar, [
      { opacity: 1, transform: `rotate(${a}deg)` },
      { opacity: 1, transform: "rotate(0deg)", offset: 0.38 },
      { opacity: 1, transform: `rotate(${a * 0.35}deg)`, offset: 0.7 },
      { opacity: 0, transform: `rotate(${a}deg)` },
    ], { duration: 170, easing: "cubic-bezier(.3,.6,.4,1)" });
    animate(ribbon, [{ transform: "translateY(0)" }, { transform: "translateY(-11px)", offset: 0.35 }, { transform: "translateY(0)" }], { duration: 150, easing: "ease-out" });
    later(() => fanLines[slot] && fanLines[slot].classList.remove("is-hot"), 200);
    S.jolt.v += 26 + rnd() * 14;
    sfx("key", 0.75 + rnd() * 0.25);
  };

  const ringBell = (left) => {
    bell.classList.remove("is-ring"); void bell.offsetWidth; bell.classList.add("is-ring");
    later(() => bell.classList.remove("is-ring"), 800);
    sfx("bell");
    say(`Margin bell: ${left} characters left on this line.`);
  };

  const throwLever = () => {
    if (!RM) { S.lev.v -= 520; S.jolt.v += 60; }
    sfx("ret");
  };

  const ghosts = (oldPos, oldText, from, to) => {
    const n = Math.min(to - from, MAX_GHOSTS);
    for (let i = to - n; i < to; i++) {
      const c = oldText[i], p = oldPos[i];
      if (!p || c === " " || c === "\n") continue;
      const g = document.createElement("span");
      g.className = "tc-ghost"; g.textContent = c;
      g.style.left = p.col * chW + "px"; g.style.top = p.line * LH + "px";
      ghostsEl.append(g);
      later(() => g.remove(), RM ? 260 : 1300);
    }
  };

  /* ---------- the input is the truth: diff it ---------- */
  const updateMeta = () => {
    if (metaEl) metaEl.textContent = `col ${pad2(caret.col)} · line ${pad2(caret.line + 1)}`;
    if (countEl && !countEl.classList.contains("is-sent")) countEl.textContent = `${pad3(text.length)} / ${MAX} characters`;
  };

  const sync = (fromUser) => {
    const next = input.value, prev = text;
    if (next === prev) { moveTo(caretPos(), { now: true }); return; }
    let p = 0; const pl = prev.length, nl = next.length;
    while (p < pl && p < nl && prev[p] === next[p]) p++;
    let s = 0;
    while (s < pl - p && s < nl - p && prev[pl - 1 - s] === next[nl - 1 - s]) s++;
    const removedTo = pl - s, inserted = next.slice(p, nl - s);
    const oldPos = pos, oldCaret = caret;
    styles = styles.slice(0, p).concat([...inserted].map(material), styles.slice(removedTo));
    text = next;
    layout();
    if (removedTo > p) ghosts(oldPos, prev, p, removedTo);
    const single = inserted.length === 1 && removedTo === p;
    paint(single && inserted !== "\n" ? p : -1);
    const np = caretPos();
    const newLine = np.line > oldCaret.line;
    if (single) {
      if (inserted === "\n") { throwLever(); moveTo(np, { glide: true }); }
      else {
        strike(inserted);
        if (newLine) { throwLever(); moveTo(np, { glide: true }); }   // word wrap: the machine returns for you
        else moveTo(np);
        const T = COLS - BELL_BEFORE;
        if (np.line === oldCaret.line && oldCaret.col < T && np.col >= T) ringBell(COLS - np.col);
      }
    } else if (!inserted && removedTo > p) {
      sfx("back"); S.jolt.v += 14;
      moveTo(np, { now: true });
    } else {
      sfx("ret");
      moveTo(np, { glide: true, now: true });
    }
    if (fromUser !== false) host.dispatchEvent(new CustomEvent("tc:input", { bubbles: true, detail: { value: text } }));
  };

  /* ---------- auto-typed salutation (a real prefill; set data-intro="" to skip) ---------- */
  let introTimer = 0, introLeft = "";
  const stopIntro = () => { clearTimeout(introTimer); timers.delete(introTimer); introLeft = ""; };
  const typeIntro = () => {
    if (!introLeft) return;
    if (!visible || document.hidden) { introTimer = later(typeIntro, 300); return; }
    const c = introLeft[0]; introLeft = introLeft.slice(1);
    input.value += c;
    sync(false);
    if (introLeft) introTimer = later(typeIntro, c === " " ? 150 : 70 + rnd() * 90);
  };

  /* ---------- events ---------- */
  let focused = false;
  on(input, "input", () => { stopIntro(); sync(true); });
  on(input, "focus", () => { focused = true; stopIntro(); win.classList.add("is-focus"); hint.hidden = true; moveTo(caretPos(), { now: true }); });
  on(input, "blur", () => { focused = false; win.classList.remove("is-focus"); hint.hidden = text.length > 0; });
  on(document, "selectionchange", () => {
    if (document.activeElement !== input) return;
    const p = caretPos();
    if (p && (p.line !== caret.line || p.col !== caret.col)) moveTo(p, { now: true, glide: Math.abs(p.col - caret.col) > 2 || p.line !== caret.line });
  });
  on(win, "click", () => { input.focus({ preventScroll: true }); });

  const carriageReturn = () => {
    if (input.value.length >= MAX) { win.classList.remove("is-shake"); void win.offsetWidth; win.classList.add("is-shake"); return; }
    stopIntro();
    const k = document.activeElement === input ? input.selectionEnd : input.value.length;
    input.value = input.value.slice(0, k) + "\n" + input.value.slice(k);
    input.focus({ preventScroll: true });
    input.setSelectionRange(k + 1, k + 1);
    sync(true);
  };
  on(lever, "pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); carriageReturn(); });
  on(lever, "click", (e) => e.stopPropagation());
  on(returnBtn, "click", carriageReturn);

  on(soundBtn, "click", () => {
    soundOn = !soundOn;
    if (soundOn) {
      if (!synth) synth = createSynth();     // created inside the click: a user gesture
      if (!synth) { soundOn = false; soundLabel.textContent = "No audio"; return; }
      synth.resume().then(() => { if (soundOn) synth.play("bell"); }).catch(() => {});
    } else if (synth) synth.suspend().catch(() => {});
    soundBtn.setAttribute("aria-checked", String(soundOn));
    soundLabel.textContent = soundOn ? "Sound on" : "Sound off";
  });

  let sentTimer = 0;
  on(form, "submit", (e) => {
    e.preventDefault();
    stopIntro();
    const value = input.value;
    if (!value.trim()) {
      win.classList.remove("is-shake"); void win.offsetWidth; win.classList.add("is-shake");
      say("Nothing on the page yet.");
      return;
    }
    host.dispatchEvent(new CustomEvent("tc:submit", { bubbles: true, detail: { value } }));
    const words = value.trim().split(/\s+/).length;
    countEl.classList.add("is-sent");
    countEl.textContent = `sent · ${value.length} chars · ${words} words`;
    say(`Sent. ${value.length} characters, ${words} words.`);
    sfx("ret");
    // eject the sheet, then feed a fresh one
    S.y.p = SPRINGS.glide; S.y.t = S.y.x - (mt + lineList.length * LH + win.clientHeight); kick();
    later(() => {
      input.value = ""; text = ""; styles = []; layout(); paint();
      S.y.p = SPRINGS.feed;
      const tg = targetsFor(endPos);
      S.y.x = tg.y + 200; S.y.v = 0; S.y.t = tg.y;
      S.x.p = SPRINGS.glide; S.x.t = tg.x; caret = endPos;
      updateMeta(); kick();
    }, RM ? 0 : 620);
    clearTimeout(sentTimer); timers.delete(sentTimer);
    sentTimer = later(() => { countEl.classList.remove("is-sent"); updateMeta(); }, 2600);
  });

  /* ---------- lifecycle ---------- */
  const relayout = () => { measure(); const tg = targetsFor(caret); S.x.t = tg.x; S.y.t = tg.y; S.x.x = tg.x; S.y.x = tg.y; S.x.v = S.y.v = 0; render(); };
  const ro = new ResizeObserver(relayout);
  ro.observe(win);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !settled()) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden && !settled()) kick(); });

  measure();
  text = input.value; styles = [...text].map(material); layout(); paint();
  caret = endPos; relayout(); updateMeta();
  const intro = host.dataset.intro || "";
  if (intro && !text) {
    if (RM) { input.value = intro; sync(false); snap(); }
    else { introLeft = intro; introTimer = later(typeIntro, 650); }
  }

  return () => {
    offs.forEach((f) => f());
    timers.forEach(clearTimeout); timers.clear();
    anims.forEach((a) => a.cancel()); anims.clear();
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    if (synth) { synth.close(); synth = null; }
    fanG && fanG.replaceChildren();
    linesEl.replaceChildren(); ghostsEl.replaceChildren();
    win.classList.remove("is-focus", "is-shake");
  };
}
