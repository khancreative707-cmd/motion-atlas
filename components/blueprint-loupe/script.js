// Spec Loupe — a magnifier that shows the drawing under the UI.
// Every number inside the glass is measured from the live DOM (getBoundingClientRect + getComputedStyle) and matched
// back to the design tokens resolved from the page's own custom properties, so the redlines can never drift from the code.
// The glass rides a 2D damped spring (it has mass: lags, overshoots a hair, can be thrown).
import { clamp, reduced, loopWhileVisible, finePointer } from "../../js/core.js";

const NS = "http://www.w3.org/2000/svg";
const ZOOM = 1.45;
const SPACE = ["0-5", "1", "2", "3", "4", "5", "6", "8", "10", "12", "16", "20"];
const RADIUS = ["xs", "sm", "md", "lg", "xl", "2xl", "pill"];
const TEXT = ["xs", "sm", "base", "lead", "h6", "h5", "h4", "h3", "h2", "h1", "display"];
const COLORS = ["fg", "fg-muted", "fg-subtle", "signal", "ink", "canvas", "surface", "elevated", "brand"];
const FONTS = { "--ma-font-serif": "serif", "--ma-font-sans": "sans", "--ma-font-mono": "mono" };

const r1 = (n) => Math.round(n * 10) / 10;
const fmt = (n) => (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : r1(n).toFixed(1));
const firstFamily = (f) => (f || "").split(",")[0].replace(/["']/g, "").trim();

/** Resolve the token tables from the live stylesheet (so a theme or token change is picked up). */
function resolveTokens(host) {
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;width:0;height:0;overflow:hidden";
  host.append(probe);
  const measure = (prop, value) => { probe.style[prop] = value; return getComputedStyle(probe)[prop]; };
  const px = (v) => parseFloat(v) || 0;
  const space = SPACE.map((k) => ({ name: `--ma-space-${k}`, px: px(measure("paddingLeft", `var(--ma-space-${k})`)) }));
  const radius = RADIUS.map((k) => ({ name: `--ma-radius-${k}`, px: px(measure("borderTopLeftRadius", `var(--ma-radius-${k})`)) }));
  const text = TEXT.map((k) => ({ name: `--ma-text-${k}`, px: px(measure("fontSize", `var(--ma-text-${k})`)) }));
  const colors = COLORS.map((k) => ({ name: `--ma-${k}`, rgb: measure("color", `var(--ma-${k})`) }));
  const fonts = Object.keys(FONTS).map((name) => ({ name, first: firstFamily(measure("fontFamily", `var(${name})`)) }));
  probe.remove();
  const near = (list, v, tol = 0.6) => { let best = null; for (const t of list) if (Math.abs(t.px - v) <= tol && (!best || Math.abs(t.px - v) < Math.abs(best.px - v))) best = t; return best && best.name; };
  return {
    space: (v) => (v < 0.5 ? null : near(space, v)),
    radius: (v) => (v > 400 ? "--ma-radius-pill" : v < 0.5 ? null : near(radius, v)),
    text: (v) => near(text, v, 0.35),
    color: (rgb) => (colors.find((c) => c.rgb === rgb) || {}).name || null,
    font: (fam) => (fonts.find((f) => f.first === firstFamily(fam)) || {}).name || null,
  };
}

const el = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent && parent.append(n); return n; };
function label(parent, x, y, text, cls = "", anchor = "middle") {
  const g = el("g", { class: "bl-rl-lbl " + cls }, parent);
  const w = text.length * 4.75 + 8, h = 11;
  const x0 = anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2;
  el("rect", { x: x0, y: y - h / 2, width: w, height: h, rx: 2.5 }, g);
  const t = el("text", { x: x0 + w / 2, y: y + 2.6, "text-anchor": "middle" }, g);
  t.textContent = text;
  return g;
}
function vdim(parent, x, y1, y2, text, side = 1) {
  if (y2 - y1 < 2) return;
  el("path", { class: "bl-rl-dim", d: `M${x - 3} ${y1}H${x + 3}M${x} ${y1}V${y2}M${x - 3} ${y2}H${x + 3}` }, parent);
  label(parent, x + side * 6, (y1 + y2) / 2, text, "", side > 0 ? "start" : "end");
}
function hdim(parent, y, x1, x2, text) {
  el("path", { class: "bl-rl-dim", d: `M${x1} ${y - 3}V${y + 3}M${x1} ${y}H${x2}M${x2} ${y - 3}V${y + 3}` }, parent);
  label(parent, (x1 + x2) / 2, y, text);
}
const tok = (n) => (n ? n.replace("--ma-", "") : "");

export default function mount(root) {
  const host = root.querySelector(".ma-blueprint-loupe");
  if (!host) return () => {};
  const field = host.querySelector(".bl-field"), card = host.querySelector(".bl-card"), view = host.querySelector(".bl-lensview"), world = host.querySelector(".bl-world");
  const lens = host.querySelector(".bl-lens"), tagOut = host.querySelector("[data-bl-tag]"), zoomOut = host.querySelector("[data-bl-zoom]");
  const out = {}; host.querySelectorAll("[data-bl]").forEach((d) => (out[d.dataset.bl] = d));
  if (zoomOut) zoomOut.textContent = "×" + ZOOM;
  const calm = reduced();
  const hatchId = "bl-hatch-" + Math.random().toString(36).slice(2, 8);
  let T = resolveTokens(host);
  let specs = [], svg = null, focusRect = null, current = null, W = 0, H = 0;

  // ---- measure the real card and draw its blueprint ------------------------------------------
  const measure = () => {
    const fr = field.getBoundingClientRect();
    W = fr.width; H = fr.height;
    const rel = (r) => ({ x: r.left - fr.left, y: r.top - fr.top, w: r.width, h: r.height });
    world.textContent = "";
    // ghost: the same markup and CSS, rendered as wireframe
    const ghost = card.cloneNode(true);
    ghost.classList.add("bl-ghost");
    ghost.removeAttribute("aria-label");
    ghost.inert = true;
    ghost.querySelectorAll("img").forEach((i) => i.removeAttribute("src"));
    const c = rel(card.getBoundingClientRect());
    Object.assign(ghost.style, { left: c.x + "px", top: c.y + "px", width: c.w + "px" });
    world.append(ghost);

    svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}` });
    const defs = el("defs", {}, svg);
    const pat = el("pattern", { id: hatchId, width: 4, height: 4, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    el("rect", { width: 4, height: 4, fill: "oklch(0.84 0.08 215 / .08)" }, pat);
    el("line", { x1: 0, y1: 0, x2: 0, y2: 4, stroke: "oklch(0.84 0.08 215 / .55)", "stroke-width": 1 }, pat);
    world.append(svg);

    specs = [...card.querySelectorAll("[data-spec]")].map((n) => ({ n, name: n.dataset.spec, r: rel(n.getBoundingClientRect()), cs: getComputedStyle(n) }));
    specs.unshift({ n: card, name: "card", r: c, cs: getComputedStyle(card) });
    const S = Object.fromEntries(specs.map((s) => [s.name, s]));

    // padding of the card + of the body, hatched in ice
    const pads = (s) => {
      const p = ["Top", "Right", "Bottom", "Left"].map((k) => parseFloat(s.cs["padding" + k]) || 0);
      const { x, y, w, h } = s.r, b = 1 * (s.name === "card");
      if (p[0]) el("rect", { class: "bl-rl-pad", fill: `url(#${hatchId})`, x: x + b, y: y + b, width: w - 2 * b, height: p[0] }, svg);
      if (p[2]) el("rect", { class: "bl-rl-pad", fill: `url(#${hatchId})`, x: x + b, y: y + h - p[2] - b, width: w - 2 * b, height: p[2] }, svg);
      if (p[3]) el("rect", { class: "bl-rl-pad", fill: `url(#${hatchId})`, x: x + b, y: y + p[0] + b, width: p[3], height: h - p[0] - p[2] - 2 * b }, svg);
      if (p[1]) el("rect", { class: "bl-rl-pad", fill: `url(#${hatchId})`, x: x + w - p[1] - b, y: y + p[0] + b, width: p[1], height: h - p[0] - p[2] - 2 * b }, svg);
      return p;
    };
    const cp = pads(S.card);
    const bp = pads(S.body);
    label(svg, S.card.r.x + cp[3] / 2 + 1, S.media.r.y + S.media.r.h * 0.62, fmt(cp[3]), "ice");
    if (bp[0]) label(svg, S.body.r.x + S.body.r.w * 0.78, S.body.r.y + bp[0] / 2, `${fmt(bp[0])} · ${tok(T.space(bp[0])) || "—"}`, "ice");
    // overall width
    hdim(svg, c.y - 16, c.x, c.x + c.w, `w ${fmt(c.w)}`);
    // card radius
    const rad = parseFloat(S.card.cs.borderTopLeftRadius) || 0;
    el("path", { class: "bl-rl-dim", d: `M${c.x} ${c.y + rad} A${rad} ${rad} 0 0 1 ${c.x + rad} ${c.y}` }, svg);
    label(svg, c.x - 6, c.y + 6, `r ${fmt(rad)} · ${tok(T.radius(rad)) || "—"}`, "", "end");
    // media height + radius
    const m = S.media.r;
    vdim(svg, m.x + m.w - 14, m.y, m.y + m.h, `h ${fmt(m.h)}`, -1);
    const mr = parseFloat(S.media.cs.borderTopLeftRadius) || 0;
    label(svg, m.x + m.w - 8, m.y + 9, `r ${fmt(mr)}`, "paper", "end");
    // vertical rhythm inside the body: every gap, measured
    const kids = [...S.body.n.children].map((k) => specs.find((s) => s.n === k)).filter(Boolean);
    for (let i = 1; i < kids.length; i++) {
      const a = kids[i - 1].r, b = kids[i].r, gap = b.y - (a.y + a.h);
      if (gap > 1.5) vdim(svg, c.x + c.w - 22, a.y + a.h, b.y, `${fmt(gap)} · ${tok(T.space(gap)) || "—"}`, -1);
    }
    // gap between media and body
    const mg = S.body.r.y - (m.y + m.h);
    if (mg > 1) vdim(svg, c.x + 26, m.y + m.h, S.body.r.y, `${fmt(mg)}`, 1);
    // type specs pinned to each text block: beside the first line when there's room, else in the gap above
    for (const name of ["eyebrow", "title", "text"]) {
      const s = S[name]; if (!s) continue;
      const fs = parseFloat(s.cs.fontSize), lh = parseFloat(s.cs.lineHeight) || fs * 1.2;
      const fam = firstFamily(s.cs.fontFamily).replace(" Variable", "");
      const t = T.text(fs);
      const range = document.createRange(); range.selectNodeContents(s.n);
      const line = [...range.getClientRects()][0];
      const lineEnd = line ? line.right - fr.left : s.r.x + s.r.w;
      const l1 = `${fam} ${s.cs.fontWeight}`, l2 = `${fmt(fs)}/${fmt(lh)}${t ? " · " + tok(t) : ""}`;
      const room = s.r.x + s.r.w - lineEnd;
      el("path", { class: "bl-rl-dim", d: `M${s.r.x} ${s.r.y + Math.min(lh, s.r.h) - 0.5}H${Math.min(lineEnd, s.r.x + 60)}`, "stroke-dasharray": "2 2" }, svg);
      if (room > Math.max(l1.length, l2.length) * 4.75 + 18) {
        const cy = s.r.y + Math.min(lh, s.r.h) / 2;
        label(svg, lineEnd + 10, cy - (name === "title" ? 7 : 0), name === "title" ? l1 : `${l1} · ${fmt(fs)}`, "paper", "start");
        if (name === "title") label(svg, lineEnd + 10, cy + 7, l2, "paper", "start");
      } else label(svg, s.r.x, s.r.y - 6.5, `${l1} · ${l2}`, "paper", "start");
    }
    // CTA height + radius
    const cta = S.cta;
    if (cta) { vdim(svg, cta.r.x + 18, cta.r.y, cta.r.y + cta.r.h, `h ${fmt(cta.r.h)}`, 1); label(svg, cta.r.x + cta.r.w - 10, cta.r.y + cta.r.h / 2, "r pill", "", "end"); }
    // the live focus box
    focusRect = el("rect", { class: "bl-rl-focus", x: 0, y: 0, width: 0, height: 0, rx: 2 }, svg);
    current = null;
    pick(true);
  };

  // ---- which element is under the crosshair? -----------------------------------------------
  const describe = (s) => {
    const cs = s.cs, n = s.n;
    const fs = parseFloat(cs.fontSize), lh = parseFloat(cs.lineHeight);
    const pad = ["Top", "Right", "Bottom", "Left"].map((k) => parseFloat(cs["padding" + k]) || 0);
    const uniq = [...new Set(pad.map(fmt))];
    const padTok = [...new Set(pad.map((p) => tok(T.space(p))).filter(Boolean))];
    const rad = parseFloat(cs.borderTopLeftRadius) || 0;
    const bg = cs.backgroundColor !== "rgba(0, 0, 0, 0)" ? T.color(cs.backgroundColor) : null;
    const fg = T.color(cs.color);
    const famTok = T.font(cs.fontFamily);
    return {
      el: `${n.tagName.toLowerCase()}.${n.classList[0]}`,
      font: `${firstFamily(cs.fontFamily).replace(" Variable", "")} · ${cs.fontWeight}${cs.fontStyle === "italic" ? " italic" : ""}${famTok ? ` <i>${tok(famTok)}</i>` : ""}`,
      size: `${fmt(fs)} / ${isNaN(lh) ? "normal" : fmt(lh)} · ${cs.letterSpacing === "normal" ? "0" : fmt(parseFloat(cs.letterSpacing))}px${T.text(fs) ? ` <i>${tok(T.text(fs))}</i>` : ""}`,
      box: `${fmt(s.r.w)} × ${fmt(s.r.h)}`,
      pad: `${uniq.length === 1 ? uniq[0] : pad.map(fmt).join(" ")}${padTok.length ? ` <i>${padTok.join(" ")}</i>` : ""}`,
      radius: rad > 400 ? `pill <i>radius-pill</i>` : `${fmt(rad)}${T.radius(rad) ? ` <i>${tok(T.radius(rad))}</i>` : ""}`,
      color: `${bg ? `<i>${tok(bg)}</i> on · ` : ""}${fg ? `<i>${tok(fg)}</i>` : cs.color.replace(/\s/g, "")}`,
    };
  };
  const pick = (force) => {
    let hit = null;
    for (const s of specs) { const r = s.r; if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) hit = s; }
    if (!hit) hit = specs[0];
    if (!force && hit === current) return;
    current = hit;
    if (focusRect) { focusRect.setAttribute("x", hit.r.x - 2); focusRect.setAttribute("y", hit.r.y - 2); focusRect.setAttribute("width", hit.r.w + 4); focusRect.setAttribute("height", hit.r.h + 4); }
    const d = describe(hit);
    for (const k in out) {
      if (out[k].innerHTML === d[k]) continue;
      out[k].innerHTML = d[k];
      if (!calm) { out[k].classList.remove("is-fresh"); void out[k].offsetWidth; out[k].classList.add("is-fresh"); }
    }
    if (tagOut) tagOut.textContent = hit.name;
    lens.setAttribute("aria-valuetext", `${hit.name}: ${d.el}`);
  };

  // ---- the glass: a 2D spring with mass --------------------------------------------------------
  let lx = 0, ly = 0, vx = 0, vy = 0, tx = 0, ty = 0, R = 96, dirty = true, drag = null, touched = false;
  const place = () => {
    lens.style.transform = `translate3d(${(lx - R).toFixed(1)}px,${(ly - R).toFixed(1)}px,0)`;
    view.style.clipPath = `circle(${R - 1}px at ${lx.toFixed(1)}px ${ly.toFixed(1)}px)`;
    world.style.transform = `translate3d(${(lx * (1 - ZOOM)).toFixed(2)}px,${(ly * (1 - ZOOM)).toFixed(2)}px,0) scale(${ZOOM})`;
  };
  const home = () => {
    const t = specs.find((s) => s.name === "title");
    return t ? { x: t.r.x + Math.min(t.r.w, 120) * 0.55, y: t.r.y + t.r.h * 0.4 } : { x: W / 2, y: H / 2 };
  };
  const setTarget = (x, y) => { tx = clamp(x, 0, W); ty = clamp(y, 0, H); dirty = true; if (calm) { lx = tx; ly = ty; vx = vy = 0; } };

  const localXY = (e) => { const r = field.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const onDown = (e) => {
    if (e.button !== undefined && e.button > 0) return;
    if (e.target.closest(".bl-cta")) return; // let the real button be a button
    touched = true;
    const p = localXY(e);
    const onLens = Math.hypot(p.x - lx, p.y - ly) <= R;
    drag = { id: e.pointerId, ox: onLens ? lx - p.x : 0, oy: onLens ? ly - p.y : 0, hx: [] };
    setTarget(p.x + drag.ox, p.y + drag.oy);
    host.classList.add("is-dragging");
    try { field.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  };
  const onMove = (e) => {
    const p = localXY(e);
    if (drag && e.pointerId === drag.id) {
      setTarget(p.x + drag.ox, p.y + drag.oy);
      drag.hx.push({ x: p.x, y: p.y, t: performance.now() }); if (drag.hx.length > 5) drag.hx.shift();
    } else if (!drag && e.pointerType === "mouse" && finePointer() && p.x >= 0 && p.y >= 0 && p.x <= W && p.y <= H) {
      touched = true;
      setTarget(p.x, p.y);
    }
  };
  const onUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const h = drag.hx; drag = null;
    host.classList.remove("is-dragging");
    if (!calm && h.length > 1) { // throw: carry the release velocity into the target
      const a = h[0], b = h[h.length - 1], dt = Math.max(16, b.t - a.t) / 1000;
      setTarget(tx + ((b.x - a.x) / dt) * 0.12, ty + ((b.y - a.y) / dt) * 0.12);
    }
  };
  const onKey = (e) => {
    const step = e.shiftKey ? 40 : 12;
    const k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (k) { e.preventDefault(); touched = true; setTarget(tx + k[0], ty + k[1]); }
    if (e.key === "Home") { e.preventDefault(); const p = home(); setTarget(p.x, p.y); }
  };
  const onDensity = (e) => {
    const b = e.target.closest("[data-bl-density]"); if (!b) return;
    host.dataset.density = b.dataset.blDensity;
    host.querySelectorAll("[data-bl-density]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    requestAnimationFrame(() => { measure(); dirty = true; });
  };

  field.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  lens.addEventListener("keydown", onKey);
  host.addEventListener("click", onDensity);

  const init = () => {
    R = parseFloat(getComputedStyle(host).getPropertyValue("--bl-r")) || 96;
    measure();
    const p = home(); lx = tx = p.x; ly = ty = p.y; place(); pick(true);
  };
  init();

  const ro = new ResizeObserver(() => {
    const fr = field.getBoundingClientRect();
    if (Math.abs(fr.width - W) < 1 && Math.abs(fr.height - H) < 1) return;
    const fx = lx / (W || 1), fy = ly / (H || 1);
    R = parseFloat(getComputedStyle(host).getPropertyValue("--bl-r")) || 96;
    measure(); lx = tx = fx * W; ly = ty = fy * H; dirty = true;
  });
  ro.observe(field);
  // fonts change metrics: re-measure once they land
  let alive = true;
  document.fonts?.ready.then(() => { if (alive) { T = resolveTokens(host); measure(); dirty = true; } });

  // a guided first pass over the card, so the glass explains itself
  const timers = [];
  const io = new IntersectionObserver(([en]) => {
    if (!en.isIntersecting) return;
    io.disconnect();
    if (calm) return;
    const pts = () => { const by = (n) => specs.find((s) => s.name === n); const m = by("media"), c = by("cta"), t = home();
      return [m && { x: m.r.x + m.r.w * 0.25, y: m.r.y + 24 }, c && { x: c.r.x + c.r.w * 0.3, y: c.r.y + c.r.h / 2 }, t].filter(Boolean); };
    pts().forEach((p, i) => timers.push(setTimeout(() => { if (!touched) { const q = pts()[i]; setTarget(q.x, q.y); } }, 500 + i * 900)));
  });
  io.observe(host);

  const stopLoop = loopWhileVisible(host, (_, t) => {
    if (!dirty) return;
    if (!calm) {
      const dt = 1 / 60;
      for (let i = 0; i < 2; i++) {
        const ax = -160 * (lx - tx) - 19 * vx, ay = -160 * (ly - ty) - 19 * vy;
        vx += ax * dt / 2; vy += ay * dt / 2; lx += vx * dt / 2; ly += vy * dt / 2;
      }
      if (Math.abs(lx - tx) < 0.05 && Math.abs(ly - ty) < 0.05 && Math.hypot(vx, vy) < 0.05 && !drag) { lx = tx; ly = ty; vx = vy = 0; dirty = false; }
    } else dirty = false;
    place();
    pick(false);
  });

  return () => {
    alive = false; stopLoop(); io.disconnect(); ro.disconnect(); timers.forEach(clearTimeout);
    field.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    lens.removeEventListener("keydown", onKey);
    host.removeEventListener("click", onDensity);
    world.textContent = "";
  };
}
