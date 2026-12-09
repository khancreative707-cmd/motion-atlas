// Rubber Stamp Button — a confirm action you can feel.
// Hold the stamp: the rubber loads with ink (hold time → density). Where you press on it sets the lean
// (a pressure plane across the die), the paper's tooth and a blotchy pad decide which pixels take ink, and
// sliding while pressed leaves a slipped ghost. Release: a sprung rebound, the receipt thunks, the row is
// signed. Impressions dry a shade lighter, accumulate, and slowly fade.
import { reduced, loopWhileVisible, clamp } from "../../js/core.js";

const DIES = {
  approved: { word: "Approved", ring: "MOTION ATLAS ✦ APPROVED ✦ SIGNED OFF ✦ ", cap: "Approve" },
  paid:     { word: "Paid",     ring: "ATLAS & CO ✦ PAID IN FULL ✦ THANK YOU ✦ ", cap: "Mark paid" },
  done:     { word: "Done",     ring: "MOTION ATLAS ✦ DONE ✦ NEXT ✦ DONE ✦ ", cap: "Done" },
};
const FULL_MS = 950;      // hold this long for a fully loaded die
const MAX_MARKS = 9;
const INK = [24, 23, 20];

function hash(x, y, s) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const today = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getFullYear()).slice(2)}`; };
const hhmm = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

/** draw the die (the rubber's raised art) as an alpha mask */
function drawDie(die, S) {
  const c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d");
  const r = S / 2;
  g.fillStyle = g.strokeStyle = "#000";
  g.translate(r, r);
  g.lineWidth = S * 0.032; g.beginPath(); g.arc(0, 0, r * 0.93, 0, Math.PI * 2); g.stroke();
  g.lineWidth = S * 0.011; g.beginPath(); g.arc(0, 0, r * 0.7, 0, Math.PI * 2); g.stroke();
  // ring text, set letter by letter around the circle
  const mono = getComputedStyle(document.documentElement).getPropertyValue("--ma-font-mono") || "monospace";
  g.font = `600 ${Math.round(S * 0.068)}px ${mono}`;
  g.textAlign = "center"; g.textBaseline = "middle";
  const text = DIES[die].ring, step = (Math.PI * 2) / text.length;
  for (let i = 0; i < text.length; i++) {
    g.save(); g.rotate(i * step - Math.PI / 2 + step / 2); g.translate(0, -r * 0.815); g.fillText(text[i], 0, 0); g.restore();
  }
  // central band with the word
  const bandH = S * 0.24;
  g.save(); g.rotate(-0.06);
  g.fillRect(-r * 0.86, -bandH / 2 - S * 0.03, r * 1.72, S * 0.018);
  g.fillRect(-r * 0.86, bandH / 2 + S * 0.012, r * 1.72, S * 0.018);
  const serif = getComputedStyle(document.documentElement).getPropertyValue("--ma-font-serif") || "serif";
  let fs = S * 0.2;
  g.font = `italic 600 ${fs}px ${serif}`;
  const w = g.measureText(DIES[die].word).width; if (w > r * 1.6) { fs *= (r * 1.6) / w; g.font = `italic 600 ${fs}px ${serif}`; }
  g.fillText(DIES[die].word, 0, S * 0.005);
  g.font = `600 ${Math.round(S * 0.062)}px ${mono}`;
  g.fillText(today(), 0, -r * 0.43);
  g.fillText("✦ N° " + String(Math.floor(Math.random() * 900) + 100) + " ✦", 0, r * 0.45);
  g.restore();
  return g.getImageData(0, 0, S, S).data;
}

/** ink an impression: die mask × pressure plane × pad blotch × paper tooth */
function inkImpression(mask, S, density, tilt, seed) {
  const c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d");
  const img = g.createImageData(S, S), d = img.data, r = S / 2;
  const tx = tilt.x, ty = tilt.y, k = 64 / S;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, m = mask[o + 3] / 255;
    if (m < 0.02) continue;
    const nx = (x - r) / r, ny = (y - r) / r;
    const pressure = density * (1 + 0.62 * (nx * tx + ny * ty)) - 0.1 * (nx * nx + ny * ny); // lean + a slightly starved rim
    const blotch = vnoise(x * k * 0.9, y * k * 0.9, seed) * 0.6 + vnoise(x * k * 3, y * k * 3, seed + 7) * 0.4;
    const tooth = hash(x, y, seed + 13);
    const cover = smooth(0.18, 0.5, pressure * 0.95 + (blotch - 0.5) * 0.55 - (tooth - 0.5) * 0.28);
    const a = m * cover * (0.78 + 0.22 * blotch);
    if (a <= 0.01) continue;
    d[o] = INK[0]; d[o + 1] = INK[1]; d[o + 2] = INK[2]; d[o + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

export default function mount(root) {
  const host = root.querySelector(".ma-stamp-press");
  if (!host) return () => {};
  const $ = (s) => host.querySelector(s);
  const receipt = $(".sp-receipt"), cv = $(".sp-ink"), stamp = $("[data-sp-stamp]");
  const rows = [...host.querySelectorAll("[data-sp-row]")];
  const readEl = $("[data-sp-read]"), densEl = $("[data-sp-dens]"), leanEl = $("[data-sp-lean]"), totalEl = $("[data-sp-total]"), wordEl = $("[data-sp-word]");
  const ctx = cv.getContext("2d");
  if (!ctx || !stamp) return () => {};

  let die = host.dataset.die || "approved";
  const masks = {};
  let marks = [];          // { canvas, x, y, rot, size, born, slip }
  let signed = 0, total = 0, pad = 1;
  let press = null;        // { t0, tilt, sx, sy, slipX, slipY, id }
  let dpr = 1, CW = 0, CH = 0, needsDraw = true;
  const anims = new Set();
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  function size() {
    const r = receipt.getBoundingClientRect();
    dpr = Math.min(1.5, devicePixelRatio || 1);
    CW = receipt.offsetWidth; CH = receipt.offsetHeight;
    cv.width = Math.round(CW * dpr); cv.height = Math.round(CH * dpr);
    needsDraw = true;
    return r;
  }
  const stampSize = () => clamp(CW * 0.3, 92, 126);
  const dieMask = (S) => { const key = die + S; return masks[key] || (masks[key] = drawDie(die, S)); };

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    let live = false;
    for (const m of marks) {
      const age = (now - m.born) / 1000;
      // contact flash → dries a shade lighter → slowly fades toward a ghost
      const dry = reduced() ? 1 : smooth(0, 1.6, age);
      let a = 1 - 0.14 * dry - 0.5 * smooth(8, 40, age);
      if (!reduced() && age < 0.09) a *= age / 0.09;
      if (age < 40) live = true;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(m.x, m.y); ctx.rotate(m.rot);
      if (m.slip) { ctx.globalAlpha = a * 0.32; ctx.drawImage(m.canvas, -m.size / 2 + m.slip.x, -m.size / 2 + m.slip.y, m.size, m.size); ctx.globalAlpha = a; }
      ctx.drawImage(m.canvas, -m.size / 2, -m.size / 2, m.size, m.size);
      ctx.restore();
    }
    return live;
  }

  function readout() {
    if (readEl) readEl.textContent = `pad ${Math.round(pad * 100)}% · ${total} stamped`;
    if (totalEl) totalEl.textContent = `${signed} / ${rows.length}`;
    rows.forEach((r, i) => r.classList.toggle("is-next", i === signed));
  }

  // ---------- press ----------
  const densityAt = (t) => { const k = clamp(t / FULL_MS, 0, 1); return (0.22 + 0.78 * (1 - (1 - k) ** 2.2)) * (0.55 + 0.45 * pad); };
  function begin(tilt, x, y, id) {
    if (press) return;
    press = { t0: performance.now(), tilt, sx: x, sy: y, slipX: 0, slipY: 0, id };
    host.classList.add("is-pressing");
    const deg = Math.round((Math.atan2(tilt.y, tilt.x) * 180) / Math.PI);
    if (leanEl) leanEl.textContent = Math.hypot(tilt.x, tilt.y) < 0.15 ? "lean · square" : `lean ${String(Math.round(Math.hypot(tilt.x, tilt.y) * 100)).padStart(2, "0")}% @ ${deg}°`;
  }
  function release(commit) {
    if (!press) return;
    const held = performance.now() - press.t0, p = press; press = null;
    host.classList.remove("is-pressing");
    host.style.setProperty("--sp-press", "0");
    if (!reduced()) { // sprung rebound of the rubber
      const a = stamp.querySelector(".sp-body").animate(
        [{ transform: "translateY(7px) scale(.965)" }, { transform: "translateY(-4px) scale(1.01)", offset: 0.35 }, { transform: "translateY(1px) scale(.998)", offset: 0.7 }, { transform: "translateY(0) scale(1)" }],
        { duration: 520, easing: "cubic-bezier(.2,.8,.3,1)" });
      anims.add(a); a.onfinish = () => anims.delete(a);
    }
    if (!commit) { if (densEl) densEl.textContent = "—"; return; }
    impress(densityAt(held), p.tilt, Math.hypot(p.slipX, p.slipY) > 3 ? { x: clamp(p.slipX, -12, 12), y: clamp(p.slipY, -12, 12) } : null);
  }

  function impress(density, tilt, slip) {
    const S = stampSize();
    const px = Math.round(S * dpr);
    const canvas = inkImpression(dieMask(px), px, density, tilt, (Math.random() * 1000) | 0);
    // land on the next unsigned row (or anywhere on the slip once everything's signed)
    const rr = receipt.getBoundingClientRect();
    const target = rows[signed];
    let x, y;
    if (target) {
      const t = target.getBoundingClientRect();
      x = clamp(CW * (signed % 2 ? 0.8 : 0.6) + (Math.random() - 0.5) * 24, S * 0.4, CW - S * 0.32); // staggered, like a real hand
      y = t.top - rr.top + t.height / 2 + (Math.random() - 0.5) * 14;
      target.classList.add("is-signed");
      const st = target.querySelector(".sp-state"); if (st) st.textContent = `✓ ${hhmm()}`;
      signed++;
    } else {
      x = S * 0.45 + Math.random() * (CW - S * 0.9); y = S * 0.5 + Math.random() * (CH - S);
    }
    marks.push({ canvas, x, y, rot: (Math.random() - 0.5) * 0.42 - 0.08, size: S, born: performance.now(), slip });
    lastMark = performance.now(); liveMarks = true;
    if (marks.length > MAX_MARKS) marks.shift();
    total++;
    pad = Math.max(0.35, pad - 0.045 * density); // the pad runs dry, slowly
    if (densEl) densEl.textContent = `${Math.round(density * 100)}%`;
    if (!reduced()) { receipt.classList.remove("is-thunk"); void receipt.offsetWidth; receipt.classList.add("is-thunk"); }
    needsDraw = true; readout();
  }

  function tearOff() {
    const reset = () => {
      marks = []; signed = 0; pad = 1;
      rows.forEach((r) => { r.classList.remove("is-signed"); const s = r.querySelector(".sp-state"); if (s) s.textContent = "pending"; });
      if (densEl) densEl.textContent = "—";
      needsDraw = true; readout();
    };
    if (reduced()) return reset();
    receipt.classList.remove("is-torn"); void receipt.offsetWidth; receipt.classList.add("is-torn");
    later(reset, 240); later(() => receipt.classList.remove("is-torn"), 640);
  }

  // ---------- loop: meter + drying ----------
  let frame = 0, liveMarks = false, lastMark = 0;
  const tick = (_, now) => {
    if (press) {
      const k = densityAt(now - press.t0);
      host.style.setProperty("--sp-press", reduced() ? "1" : String(clamp((now - press.t0) / FULL_MS, 0, 1).toFixed(3)));
      if (densEl) densEl.textContent = `${Math.round(k * 100)}%`;
    }
    // fresh marks redraw every frame while they dry; older ones only every 6th frame as they fade
    frame++;
    if (needsDraw || (liveMarks && (now - lastMark < 2000 || frame % 6 === 0))) { liveMarks = draw(now); needsDraw = false; }
  };
  const stopLoop = loopWhileVisible(host, tick);

  // ---------- input ----------
  const tiltFrom = (e) => {
    const r = stamp.getBoundingClientRect();
    const x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1), y = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
    return { x, y };
  };
  const onDown = (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    try { stamp.setPointerCapture(e.pointerId); } catch (_) {}
    begin(tiltFrom(e), e.clientX, e.clientY, e.pointerId);
  };
  const onMove = (e) => { if (!press || press.id !== e.pointerId) return; press.slipX = e.clientX - press.sx; press.slipY = e.clientY - press.sy; };
  const onUp = (e) => { if (press && press.id === e.pointerId) release(true); };
  const onCancel = (e) => { if (press && press.id === e.pointerId) release(false); };
  const onKeyDown = (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); begin({ x: (Math.random() - 0.5) * 0.3, y: (Math.random() - 0.5) * 0.3 }, 0, 0, "key"); } };
  const onKeyUp = (e) => { if ((e.key === " " || e.key === "Enter") && press && press.id === "key") { e.preventDefault(); release(true); } };
  const onBlur = () => release(false);
  const onClick = (e) => {
    const b = e.target.closest("button"); if (!b || !host.contains(b) || b === stamp) return;
    if (b.dataset.die && DIES[b.dataset.die]) {
      die = host.dataset.die = b.dataset.die;
      host.querySelectorAll(".sp-seg [data-die]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if (wordEl) wordEl.textContent = DIES[die].cap;
      stamp.setAttribute("aria-label", `Stamp: ${DIES[die].cap.toLowerCase()} the next item. Hold longer for a darker impression.`);
    } else if ("spTear" in b.dataset) tearOff();
  };
  stamp.addEventListener("pointerdown", onDown);
  stamp.addEventListener("pointermove", onMove);
  stamp.addEventListener("pointerup", onUp);
  stamp.addEventListener("pointercancel", onCancel);
  stamp.addEventListener("keydown", onKeyDown);
  stamp.addEventListener("keyup", onKeyUp);
  stamp.addEventListener("blur", onBlur);
  const onCtx = (e) => e.preventDefault();
  stamp.addEventListener("contextmenu", onCtx);
  host.addEventListener("click", onClick);

  // the receipt resizes → keep the marks where they were, just re-rasterise the overlay
  const ro = new ResizeObserver(() => { size(); draw(performance.now()); });
  ro.observe(receipt);
  size(); readout();

  // a first, pre-signed line so the receipt never looks blank
  const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  let dead = false;
  fontsReady.then(() => { if (!dead && !total) { impress(0.82, { x: 0.35, y: -0.2 }, null); marks[0].born -= 4000; if (densEl) densEl.textContent = "—"; } });

  return () => {
    dead = true; stopLoop(); ro.disconnect();
    timers.forEach(clearTimeout); timers.clear();
    anims.forEach((a) => a.cancel()); anims.clear();
    stamp.removeEventListener("pointerdown", onDown);
    stamp.removeEventListener("pointermove", onMove);
    stamp.removeEventListener("pointerup", onUp);
    stamp.removeEventListener("pointercancel", onCancel);
    stamp.removeEventListener("keydown", onKeyDown);
    stamp.removeEventListener("keyup", onKeyUp);
    stamp.removeEventListener("blur", onBlur);
    stamp.removeEventListener("contextmenu", onCtx);
    host.removeEventListener("click", onClick);
    host.classList.remove("is-pressing");
    host.style.removeProperty("--sp-press");
  };
}
