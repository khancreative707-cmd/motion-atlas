import { clamp, reduced } from "../../js/core.js";

// Claw Machine Picker — a template picker in a claw machine.
// Gantry: damped spring to the steering target. The claw hangs on a cable of changing length L: a pendulum driven by the
// gantry's acceleration, θ'' = −(g/L)·sin θ − (a_g/L)·cos θ − (2L'/L)·θ' − cθ'. Grabbing attaches the nearest card at the
// offset where the prongs closed; a held card hangs on a stiff angular spring whose rest tilt follows the offset (heavy side
// down). Grip = machine payout − offset penalty; the load is 1 + |a|/g + swing, and when grip < SLIP·load the card slips
// and becomes a free rigid card (gravity, floor restitution, a settling torque). Over the chute, a drop counts as a win.

const W = 340, H = 440, TOP = 34, FLOOR = 412, CHUTE = 78, G = 900, SUB = 1 / 240, CW = 60, CH = 78, SLIP = 0.5;
const IMG = (n) => new URL(`../../assets/img/${n}-sm.webp`, import.meta.url).href;
const PRIZES = [
  { id: "night", label: "Night portfolio", img: "night" }, { id: "dunes", label: "Dune journal", img: "dunes" },
  { id: "chrome", label: "Chrome shop", img: "chrome" }, { id: "forest", label: "Forest blog", img: "forest" },
  { id: "concrete", label: "Studio site", img: "concrete" }, { id: "ocean", label: "Surf club", img: "ocean" },
];

export default function mount(root) {
  const host = root.querySelector(".ma-claw-machine-picker");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const cv = q("[data-cm-canvas]"), listEl = q("[data-cm-list]"), dropBtn = q("[data-cm-drop]"), useBtn = q("[data-cm-use]"), wonEl = q("[data-cm-won]"), kicker = q("[data-cm-kicker]"), pickEl = q("[data-cm-pick]");
  const triesEl = q("[data-cm-tries]"), metaEl = q("[data-cm-meta]"), live = q("[data-cm-live]");
  const g = cv.getContext("2d");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const say = (t) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = t; }, 30); };

  /* ---------- prizes ---------- */
  const imgs = {};
  const cards = PRIZES.map((p, i) => {
    const im = new Image(); im.decoding = "async"; im.src = IMG(p.img); im.onload = () => draw(); imgs[p.id] = im;
    return { ...p, i, x: 106 + i * 36 + (i % 2) * 6, y: FLOOR - CH / 2 + 2 - (i % 2) * 14, a: (i % 2 ? -1 : 1) * (0.08 + (i % 3) * 0.06), vx: 0, vy: 0, va: 0, state: "pile", z: i % 2 };
  });
  cards.sort((a, b) => a.z - b.z);
  const rows = PRIZES.map((p, i) => {
    const li = document.createElement("li"); const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-pressed", "false");
    const im = document.createElement("img"); im.alt = ""; im.width = 26; im.height = 26; im.loading = "lazy"; im.src = IMG(p.img);
    const t = document.createElement("span"); t.textContent = p.label; b.append(im, t); li.append(b); listEl.append(li);
    on(b, "click", () => win(cards.find((c) => c.id === p.id), "list"));
    return b;
  });

  /* ---------- state ---------- */
  let gx = 200, gv = 0, ga = 0, tx = 200, L = 34, Lv = 0, th = 0, thv = 0, prong = 1, prongT = 1;
  let mode = "idle", held = null, off = 0, grip = 0, psi = 0, psiv = 0, aSm = 0, lastVx = 0, lastVy = 0, modeT = 0, tries = 0, keyDir = 0;
  let raf = 0, last = 0, acc = 0, visible = true, quiet = 0;
  const tip = () => ({ x: gx + Math.sin(th) * (L + 14), y: TOP + Math.cos(th) * (L + 14) + 8 });

  /* ---------- canvas ---------- */
  let scale = 1, dpr = 1, fg = "#f2f1ea";
  const resize = () => {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    dpr = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.width * (H / W) * dpr); scale = cv.width / W;
    fg = getComputedStyle(host).color || fg; draw();
  };
  const ro = new ResizeObserver(resize); ro.observe(cv);
  const drawCard = (c) => {
    g.save(); g.translate(c.x, c.y); g.rotate(c.a);
    g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(-CW / 2 + 3, -CH / 2 + 4, CW, CH);
    g.fillStyle = "#f6f4ef"; g.beginPath(); g.roundRect(-CW / 2, -CH / 2, CW, CH, 7); g.fill();
    const im = imgs[c.id];
    if (im && im.complete && im.naturalWidth) { g.save(); g.beginPath(); g.roundRect(-CW / 2 + 4, -CH / 2 + 4, CW - 8, CH - 26, 4); g.clip(); const s = Math.max((CW - 8) / im.naturalWidth, (CH - 26) / im.naturalHeight); g.drawImage(im, -im.naturalWidth * s / 2, -CH / 2 + 4 + (CH - 26) / 2 - im.naturalHeight * s / 2, im.naturalWidth * s, im.naturalHeight * s); g.restore(); }
    else { g.fillStyle = "#c9c6ba"; g.fillRect(-CW / 2 + 4, -CH / 2 + 4, CW - 8, CH - 26); }
    g.fillStyle = "#171714"; g.font = "600 6.4px ui-monospace, Menlo, monospace"; g.textAlign = "center"; g.fillText(c.label.toUpperCase(), 0, CH / 2 - 9);
    if (c === held) { g.strokeStyle = "#d0ff41"; g.lineWidth = 2; g.beginPath(); g.roundRect(-CW / 2, -CH / 2, CW, CH, 7); g.stroke(); }
    g.restore();
  };
  const draw = () => {
    if (!cv.width) return;
    g.setTransform(scale, 0, 0, scale, 0, 0); g.clearRect(0, 0, W, H);
    // cabinet: back wall grid, chute, rail
    g.strokeStyle = fg; g.globalAlpha = 0.05; g.lineWidth = 1;
    for (let y = 60; y < FLOOR; y += 22) { g.beginPath(); g.moveTo(CHUTE, y); g.lineTo(W, y); g.stroke(); }
    g.globalAlpha = 1; g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(8, 250, CHUTE - 12, FLOOR - 250);
    g.strokeStyle = fg; g.globalAlpha = 0.55; g.lineWidth = 2; g.beginPath(); g.moveTo(CHUTE, 250); g.lineTo(CHUTE, FLOOR + 20); g.stroke();
    g.beginPath(); g.moveTo(8, FLOOR + 1); g.lineTo(W - 8, FLOOR + 1); g.stroke();
    g.globalAlpha = 0.7; g.fillStyle = fg; g.font = "500 8.5px ui-monospace, Menlo, monospace"; g.textAlign = "center"; g.fillText("CHUTE", (8 + CHUTE) / 2, 242);
    g.fillStyle = "#d0ff41"; g.globalAlpha = 1; g.fillRect(16, 252, CHUTE - 28, 3);
    g.globalAlpha = 0.5; g.strokeStyle = fg; g.beginPath(); g.moveTo(10, TOP - 8); g.lineTo(W - 10, TOP - 8); g.stroke(); g.globalAlpha = 1;
    // pile (drawn in z order), falling cards on top
    for (const c of cards) if (c.state === "pile") drawCard(c);
    for (const c of cards) if (c.state === "fall") drawCard(c);
    // cable + claw
    const t = tip(), hx = gx + Math.sin(th) * L, hy = TOP + Math.cos(th) * L;
    g.fillStyle = "#2b2b26"; g.fillRect(gx - 18, TOP - 14, 36, 12); g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = 1; g.strokeRect(gx - 18, TOP - 14, 36, 12); g.globalAlpha = 1;
    g.strokeStyle = fg; g.globalAlpha = 0.6; g.lineWidth = 1; g.beginPath(); g.moveTo(gx, TOP - 2); g.lineTo(hx, hy); g.stroke(); g.globalAlpha = 1;
    if (held) drawCard(held);
    g.save(); g.translate(hx, hy); g.rotate(-th); g.scale(1.3, 1.3);
    g.fillStyle = "#d0ff41"; g.beginPath(); g.roundRect(-11, -2, 22, 12, 4); g.fill(); g.strokeStyle = "#171714"; g.lineWidth = 1.2; g.stroke();
    g.strokeStyle = "#d9d6cb"; g.lineWidth = 3; g.lineCap = "round";
    const open = 0.15 + prong * 0.75;
    for (const sgn of [-1, 1]) {
      g.beginPath(); g.moveTo(sgn * 7, 9);
      const ex = sgn * (7 + Math.sin(open) * 16), ey = 9 + Math.cos(open) * 16;
      g.quadraticCurveTo(sgn * (10 + Math.sin(open) * 14), 14, ex, ey); g.lineTo(ex - sgn * 5 * Math.cos(open), ey + 4); g.stroke();
    }
    g.beginPath(); g.moveTo(0, 10); g.lineTo(0, 24 - prong * 4); g.stroke();
    g.restore();
    // aim line while idle
    if (mode === "idle") { g.strokeStyle = "#d0ff41"; g.globalAlpha = 0.35; g.setLineDash([3, 5]); g.beginPath(); g.moveTo(t.x, t.y + 6); g.lineTo(t.x, FLOOR); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
  };

  /* ---------- helpers ---------- */
  const target = () => {
    const t = tip(); let best = null, bd = 34;
    for (const c of cards) { if (c.state !== "pile") continue; const d = Math.abs(c.x - t.x); if (d < bd || (best && d < bd + 6 && c.z > best.z)) { bd = d; best = c; } }
    return best;
  };
  const setMode = (m) => { mode = m; modeT = 0; dropBtn.disabled = m !== "idle"; };
  const restock = (c) => { c.state = "fall"; c.x = 110 + Math.random() * 200; c.y = -CH; c.vx = (Math.random() - 0.5) * 40; c.vy = 0; c.a = (Math.random() - 0.5); c.va = (Math.random() - 0.5) * 6; };
  const win = (c, how) => {
    if (!c) return;
    rows.forEach((r, i) => r.setAttribute("aria-pressed", String(PRIZES[i].id === c.id)));
    pickEl.replaceChildren(); const sp = document.createElement("span"); sp.textContent = c.label; pickEl.append(sp);
    kicker.textContent = how === "list" ? "picked by hand" : `won on try ${tries}`;
    useBtn.setAttribute("aria-disabled", "false"); useBtn.setAttribute("href", `#use-${c.id}`); useBtn.textContent = `Use ${c.label.split(" ")[0]}`;
    if (!RM) { wonEl.classList.remove("is-in"); void wonEl.offsetWidth; wonEl.classList.add("is-in"); }
    say(how === "list" ? `Selected ${c.label}.` : `Won ${c.label}! It's in the chute.`);
    metaEl.textContent = `won · ${c.label.toLowerCase()}`;
    host.dispatchEvent(new CustomEvent("cm:pick", { bubbles: true, detail: { id: c.id, label: c.label, how } }));
  };

  /* ---------- physics ---------- */
  const settleCard = (c, h) => {
    c.vy += G * h; c.x += c.vx * h; c.y += c.vy * h; c.a += c.va * h;
    const ext = Math.abs((CW / 2) * Math.sin(c.a)) + Math.abs((CH / 2) * Math.cos(c.a));
    const floorY = c.x < CHUTE ? H + 200 : FLOOR;
    if (c.y + ext > floorY) {
      c.y = floorY - ext; if (c.vy > 0) c.vy = -c.vy * 0.25; c.vx *= 1 - 8 * h;
      const rest = Math.round(c.a / (Math.PI / 2)) * (Math.PI / 2) + (c.i % 2 ? -0.1 : 0.1) * 0.6;
      c.va += (-(c.a - rest) * 40 - c.va * 7) * h;
    } else c.va *= 1 - 0.4 * h;
    if (c.x > W - 12 - CW / 2) { c.x = W - 12 - CW / 2; c.vx = -Math.abs(c.vx) * 0.3; }
    if (c.x < CHUTE + CW / 2 && c.y + ext > 252 && c.x > CHUTE) { c.x = CHUTE + CW / 2; c.vx = Math.abs(c.vx) * 0.3; }
    if (c.y > H + 60) { c.state = "won"; win(c, "claw"); later(() => { restock(c); kick(); }, 1600); }
    else if (Math.abs(c.vx) + Math.abs(c.vy) < 6 && Math.abs(c.va) < 0.05 && c.y + ext >= floorY - 0.5 && c.x > CHUTE) { c.state = "pile"; c.vx = c.vy = c.va = 0; c.z = Math.max(...cards.map((o) => o.z)) + 1; cards.sort((a, b) => a.z - b.z); }
  };
  const step = (h) => {
    modeT += h;
    tx = clamp(tx + keyDir * 150 * h, 30, W - 34);
    if (mode === "carry") tx = Math.max(CHUTE / 2 + 4, tx - 110 * h);   // the machine carries at its own steady pace
    const k = 70; const prevV = gv; gv += (k * (tx - gx) - 2 * 0.95 * Math.sqrt(k) * gv) * h; gx += gv * h; ga = (gv - prevV) / h;
    // cable
    let Lt = L;
    let Lw = Lv;
    if (mode === "drop") { Lw = 240; const c = target(), t = tip(); const stopY = c ? c.y - CH / 2 + 10 : FLOOR - 6; if (t.y >= stopY) { Lw = 0; Lv = 0; setMode("grab"); prongT = 0; } }
    else if (mode === "lift" || mode === "carry" || mode === "release" || mode === "return" || mode === "idle" || mode === "grab") Lw = mode === "grab" ? 0 : -Math.min(190, (L - 34) * 5);
    Lv += clamp(Lw - Lv, -500 * h, 500 * h);   // winch motor: finite acceleration
    L = Math.max(34, L + Lv * h); if (L <= 34 && Lv < 0) Lv = 0;
    void Lt;
    const Le = L + 14;
    thv += (-(G / Le) * Math.sin(th) - (ga / Le) * Math.cos(th) - (2 * Lv / Le) * thv - 1.5 * thv) * h; th += thv * h;
    prong += (prongT - prong) * Math.min(1, h * 9);
    const t = tip();
    if (mode === "grab" && modeT > 0.35) {
      const c = target();
      if (c && Math.abs(c.x - t.x) < CW * 0.55) {
        held = c; c.state = "held"; off = c.x - t.x; psi = c.a; psiv = 0; aSm = 0; lastVx = NaN;
        grip = (0.7 + Math.random() * 0.3) - (Math.abs(off) / CW) * 0.6;
        metaEl.textContent = "got one…"; say(`Grabbed ${c.label}…`);
      } else { metaEl.textContent = "nothing there"; say("Missed. Nothing under the claw."); }
      setMode("lift");
    }
    if (held) {
      const vx = gv + Math.cos(th) * thv * Le, vy = -Math.sin(th) * thv * Le + Lv; if (Number.isNaN(lastVx)) { lastVx = vx; lastVy = vy; } const a = Math.hypot(vx - lastVx, vy - lastVy) / h; lastVx = vx; lastVy = vy;
      aSm += (a - aSm) * Math.min(1, h * 8);
      const rest = th * 0.6 + clamp(off / CW, -0.5, 0.5) * 0.7;
      psiv += (-60 * (psi - rest) - 5 * psiv) * h; psi += psiv * h;
      const ca = Math.cos(psi), sa = Math.sin(psi), dx = off * 0.4, dy = CH / 2 - 8;
      held.x = t.x + dx * ca - dy * sa; held.y = t.y + dx * sa + dy * ca; held.a = psi;
      const load = 1 + (0.6 * aSm) / G + Math.abs(thv) * 0.35;
      if (mode !== "release" && grip < SLIP * load && modeT > 0.05) {
        const c = held; held = null; c.state = "fall"; c.vx = vx; c.vy = vy; c.va = psiv;
        prongT = 0.5; metaEl.textContent = "slipped"; say(`${c.label} slipped!`);
        if (mode !== "release") setMode("return");
      }
    }
    if (mode === "lift" && L <= 35.5) { if (held) { setMode("carry"); } else setMode("return"); }
    if (mode === "carry" && tx <= CHUTE / 2 + 4.01 && Math.abs(gx - tx) < 3 && Math.abs(gv) < 20) { setMode("release"); prongT = 1; }
    if (mode === "release" && modeT > 0.15 && held) { const c = held; held = null; c.state = "fall"; c.vx = gv; c.vy = 0; c.va = psiv; }
    if (mode === "release" && modeT > 0.6) setMode("return");
    if (mode === "return") { prongT = 1; if (L <= 35.5 && modeT > 0.3) { if (tx < CHUTE) tx = 200; setMode("idle"); if (!metaEl.textContent.startsWith("won")) metaEl.textContent = "ready · free play"; } }
    for (const c of cards) if (c.state === "fall") settleCard(c, h);
  };
  const busy = () => mode !== "idle" || keyDir || drag || Math.abs(gx - tx) > 0.3 || Math.abs(gv) > 1 || Math.abs(th) > 0.002 || Math.abs(thv) > 0.01 || cards.some((c) => c.state === "fall") || Math.abs(prong - prongT) > 0.01;
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.034, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt; while (acc >= SUB) { step(SUB); acc -= SUB; }
    draw();
    quiet = busy() ? 0 : quiet + 1;
    if (quiet > 6) return;
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(tick); };

  /* ---------- actions ---------- */
  const drop = () => {
    if (mode !== "idle") return;
    tries++; triesEl.textContent = `${tries} ${tries === 1 ? "try" : "tries"}`;
    if (RM) {
      const c = target();
      if (!c) { say("Missed. Nothing under the claw."); return; }
      const gr = (0.7 + Math.random() * 0.3) - (Math.abs(c.x - gx) / CW) * 0.6;
      if (gr < SLIP * 1.15) { say(`Grabbed ${c.label}… it slipped.`); metaEl.textContent = "slipped"; return; }
      win(c, "claw"); return;
    }
    keyDir = 0; prongT = 1; setMode("drop"); metaEl.textContent = "dropping"; kick();
  };
  on(dropBtn, "click", drop);
  let drag = null;
  const toX = (e) => { const r = cv.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * W; };
  on(cv, "pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch {} drag = { id: e.pointerId, x0: toX(e), moved: 0 }; });
  on(cv, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const x = toX(e); drag.moved = Math.max(drag.moved, Math.abs(x - drag.x0));
    if (mode === "idle" && drag.moved > 4) { tx = clamp(x, 30, W - 34); if (RM) { gx = tx; draw(); } else kick(); }
  });
  const up = (e) => { if (!drag || (e && e.pointerId !== drag.id)) return; const d = drag; drag = null; if (d.moved <= 4) drop(); else kick(); };
  on(cv, "pointerup", up); on(cv, "pointercancel", up);
  on(cv, "keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault(); if (mode !== "idle") return;
      if (RM) { tx = gx = clamp(gx + (e.key === "ArrowLeft" ? -20 : 20), 30, W - 34); draw(); return; }
      keyDir = e.key === "ArrowLeft" ? -1 : 1; kick();
    } else if (e.key === " " || e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); if (!e.repeat) drop(); }
  });
  on(cv, "keyup", (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { keyDir = 0; kick(); } });
  on(cv, "blur", () => { keyDir = 0; });
  host.__cm = { move: (x) => { tx = clamp(x, 30, W - 34); if (RM) gx = tx; kick(); draw(); }, drop, state: () => ({ mode, gx, th, held: held && held.id, grip }) };

  /* ---------- lifecycle ---------- */
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { resize(); kick(); } });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); else keyDir = 0; });
  resize();

  return () => {
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    listEl.replaceChildren();
    cards.forEach((c) => { const im = imgs[c.id]; if (im) im.onload = null; });
    delete host.__cm;
  };
}
