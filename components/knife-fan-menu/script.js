import { clamp, reduced } from "../../js/core.js";

// Knife Fan Menu — a photo-edit menu folded into a pocket knife. Every tool turns on the pivot and is loaded by the
// knife's backspring, which pushes on a cam: τ = −K·sin 2θ, so a tool is stable folded (0) and fully open (π) with a
// hill at 90°. Fanning the knife is your thumb: each tool is held on a soft spring at its fan angle. Pick one and the
// thumb lets go with a push: it climbs past 90°, the backspring snaps it open and it clacks on its stop; the others
// are released toward the handle and the spring snaps them shut, each a little later (they sit on different
// layers). Drag any tool yourself: let go before 90° and it folds, after and it opens. The open tool is the edit.

const NS = "http://www.w3.org/2000/svg";
const PX = 250, PY = 280;                              // pivot
const K = 38, DAMP = 5, HAND = 110, HAND_D = 16;
const TOOLS = [
  { id: "trim", t: "Trim", d: "letterbox to 2.4:1", fan: 152, fx: "trim" },
  { id: "crop", t: "Crop", d: "square, centred", fan: 124, fx: "crop" },
  { id: "adjust", t: "Adjust", d: "contrast + warmth", fan: 96, fx: "adjust" },
  { id: "raw", t: "Uncork RAW", d: "flat, ungraded", fan: 68, fx: "raw" },
  { id: "smooth", t: "Smooth", d: "file down the noise", fan: 40, fx: "smooth" },
];
const SHAPES = {
  trim: `M0 -8 L150 -8 Q192 -8 206 5 L150 9 L0 9 Z`,
  crop: `M0 -6 L118 -6 L182 -2 L184 0 L118 3 L0 4 Z M60 2 L176 6 L120 10 L60 8 Z`,
  adjust: `M0 -6 L150 -6 L176 -3.5 L184 -3.5 L184 3.5 L176 3.5 L150 6 L0 6 Z`,
  raw: `M0 -5 L58 -5 L58 5 L0 5 Z`,
  smooth: `M0 -7 L160 -7 L188 -2 Q194 0 188 4 L176 3 L160 7 L0 7 Z`,
};

export default function mount(root) {
  const host = root.querySelector(".ma-knife-fan-menu");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-kf-stage]"), world = q("[data-kf-world]"), svg = q("[data-kf-svg]");
  const menu = q("[data-kf-menu]"), openBtn = q("[data-kf-open]"), img = q("[data-kf-img]");
  const stateEl = q("[data-kf-state]"), metaEl = q("[data-kf-meta]"), live = q("[data-kf-live]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };
  if (img) img.src = new URL("../../assets/img/dunes-sm.webp", import.meta.url).href;
  const uid = "kf" + Math.random().toString(36).slice(2, 8);
  menu.id = uid + "-menu"; openBtn.setAttribute("aria-controls", menu.id);

  /* ---------- drawing ---------- */
  const shadow = mk("ellipse", { cx: PX + 100, cy: PY + 44, rx: 170, ry: 10, class: "kf-shadow" }, svg);
  // the protractor behind the knife: where each tool sits in the fan
  const guide = mk("g", { class: "kf-guide" }, svg);
  const GR = 222;
  mk("path", { d: `M${PX - GR} ${PY} A${GR} ${GR} 0 0 1 ${PX + GR} ${PY}`, class: "kf-arc" }, guide);
  for (let d = 0; d <= 180; d += 6) { const a = (d * Math.PI) / 180, r2 = GR - (d % 30 === 0 ? 9 : 5); mk("line", { x1: PX + Math.cos(a) * GR, y1: PY - Math.sin(a) * GR, x2: PX + Math.cos(a) * r2, y2: PY - Math.sin(a) * r2 }, guide); }
  const marks = TOOLS.map((t, i) => { const a = (t.fan * Math.PI) / 180, p = [PX + Math.cos(a) * (GR + 14), PY - Math.sin(a) * (GR + 14)]; const tx = mk("text", { x: p[0].toFixed(1), y: p[1].toFixed(1), class: "kf-mark" }, guide); tx.textContent = String(i + 1).padStart(2, "0"); return tx; });
  const hillT = mk("text", { x: PX, y: PY - GR - 34, class: "kf-mark is-hill" }, guide); hillT.textContent = "90° · the hill";
  const toolsG = mk("g", {}, svg);
  const tools = TOOLS.map((t, i) => {
    const g = mk("g", { class: "kf-tool", "data-i": i }, toolsG);
    const body = mk("g", {}, g);
    mk("path", { d: SHAPES[t.fx], class: "kf-steel", "fill-rule": "evenodd" }, body);
    if (t.fx === "raw") {                                // corkscrew: a helix seen side-on
      let d = "M58 0"; for (let x = 0; x <= 110; x += 2) d += ` L${58 + x} ${(Math.sin(x / 7) * 7 * (1 - x / 160)).toFixed(2)}`;
      mk("path", { d, class: "kf-helix" }, body);
    }
    if (t.fx === "smooth") for (let x = 30; x < 150; x += 7) mk("line", { x1: x, y1: -6, x2: x + 5, y2: 6, class: "kf-cut" }, body);
    if (t.fx === "trim") mk("path", { d: "M26 -2 a6 6 0 0 1 12 0", class: "kf-nick" }, body);
    if (t.fx === "crop") mk("circle", { cx: 60, cy: 2, r: 3, class: "kf-screw" }, body);
    mk("line", { x1: 12, y1: -3, x2: 140, y2: -3, class: "kf-gleam" }, body);
    mk("circle", { r: 11, class: "kf-eye" }, body);
    const tag = mk("g", { class: "kf-tag" }, g);
    const tagR = mk("rect", { x: 0, y: -11, height: 22, rx: 11, class: "kf-tag-bg" }, tag);
    const tagT = mk("text", { x: 12, y: 0, class: "kf-tag-t" }, tag); tagT.textContent = t.t.toLowerCase();
    return { ...t, push: null, g, tag, tagR, tagT, th: 0, w: 0, held: false, hold: 0, len: t.fx === "raw" ? 168 : t.fx === "crop" ? 184 : t.fx === "trim" ? 206 : t.fx === "smooth" ? 194 : 184, delay: 0 };
  });
  // handle (drawn over the tools: they live between its scales)
  const handle = mk("g", { class: "kf-handle" }, svg);
  mk("rect", { x: PX - 34, y: PY - 26, width: 262, height: 52, rx: 26, class: "kf-scale" }, handle);
  mk("rect", { x: PX - 26, y: PY - 18, width: 246, height: 36, rx: 18, class: "kf-inlay" }, handle);
  mk("circle", { cx: PX, cy: PY, r: 6, class: "kf-rivet" }, handle);
  mk("circle", { cx: PX + 196, cy: PY, r: 6, class: "kf-rivet" }, handle);
  mk("circle", { cx: PX + 110, cy: PY, r: 7, class: "kf-badge" }, handle);
  const flash = mk("circle", { cx: PX, cy: PY, r: 16, class: "kf-flash" }, svg);

  /* ---------- menu twin ---------- */
  const items = tools.map((t, i) => {
    const li = document.createElement("li"); li.setAttribute("role", "none");
    const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "menuitemradio"); b.setAttribute("aria-checked", "false"); b.tabIndex = -1;
    b.innerHTML = `<span class="kf-n">${String(i + 1).padStart(2, "0")}</span><b></b><small></small>`;
    b.children[1].textContent = t.t; b.children[2].textContent = t.d;
    li.append(b); menu.append(li); return b;
  });

  /* ---------- state ---------- */
  let fanned = false, chosen = -1, drag = null, raf = 0, last = 0, visible = true, k = 1, flashT = 0, liveT = 0, rattle = 0;
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { if (live) live.textContent = t; }, 80); };

  const render = () => {
    const sh = rattle > 0 ? Math.sin(performance.now() / 16) * rattle * 1.2 : 0;
    handle.setAttribute("transform", sh ? `translate(0 ${sh.toFixed(2)})` : "");
    tools.forEach((t) => {
      t.g.setAttribute("transform", `translate(${PX} ${PY + sh}) rotate(${((-t.th * 180) / Math.PI).toFixed(3)})`);
      // the tag sits past the tip and stays upright
      const vis = clamp((t.th - 0.35) / 0.4, 0, 1) * clamp((2.95 - t.th) / 0.35, 0, 1);
      t.tag.setAttribute("transform", `translate(${t.len + 10} 0) rotate(${((t.th * 180) / Math.PI).toFixed(3)})`);
      t.tag.setAttribute("opacity", vis.toFixed(3));
      t.g.classList.toggle("is-open", t.th > 3.0);
    });
    marks.forEach((m, i) => m.classList.toggle("is-on", i === chosen));
    flash.setAttribute("opacity", flashT > 0 ? (flashT * 0.8).toFixed(3) : "0");
    shadow.setAttribute("rx", (170 + Math.max(...tools.map((t) => Math.sin(t.th))) * 60).toFixed(1));
  };
  // tags need width once fonts are in
  const sizeTags = () => tools.forEach((t) => { let w = 60; try { w = t.tagT.getComputedTextLength() + 24; } catch {} t.tagR.setAttribute("width", w.toFixed(1)); });

  const applyFx = () => {
    host.dataset.fx = chosen >= 0 ? tools[chosen].fx : "";
    stateEl.textContent = chosen >= 0 ? `${tools[chosen].t.toLowerCase()} · ${tools[chosen].d}` : "original";
    items.forEach((b, i) => b.setAttribute("aria-checked", String(i === chosen)));
    if (metaEl) metaEl.textContent = chosen >= 0 ? `${tools[chosen].t.toLowerCase()} · open` : fanned ? "5 tools · fanned" : "5 tools · folded";
  };

  /* ---------- simulation ---------- */
  const step = (h) => {
    for (const t of tools) {
      if (drag && drag.t === t) continue;
      if (t.delay > 0) { t.delay -= h; continue; }
      let a = -K * Math.sin(2 * t.th) - DAMP * t.w;              // backspring on the cam
      if (t.held) a += HAND * (t.hold - t.th) + K * Math.sin(2 * t.hold) - HAND_D * t.w;   // your thumb holding the fan (and leaning against the spring)
      if (t.push === 0) { a += 90 * (0 - t.th) - 8 * t.w; if (t.th < 0.95) t.push = null; }          // thumb folds it past the hill
      else if (t.push === 1) { a += 90 * (Math.PI - t.th) - 8 * t.w; if (t.th > 2.2) t.push = null; }  // …or flicks it open past it
      t.w += a * h; t.th += t.w * h;
      if (t.th < 0) { t.th = 0; if (t.w < -2) { rattle = Math.max(rattle, Math.min(1, -t.w / 14)); } t.w = -t.w * 0.22; }
      if (t.th > Math.PI) { t.th = Math.PI; if (t.w > 2) { flashT = 1; rattle = Math.max(rattle, Math.min(1, t.w / 14)); } t.w = -t.w * 0.22; }
    }
    flashT = Math.max(0, flashT - h * 3); rattle = Math.max(0, rattle - h * 4);
  };
  const settledTool = (t) => t.push == null && Math.abs(t.w) < 0.01 && t.delay <= 0 && (t.held ? Math.abs(t.th - t.hold) < 0.002 : t.th < 0.002 || t.th > Math.PI - 0.002);
  const restful = () => !drag && flashT <= 0 && rattle <= 0 && tools.every(settledTool);
  const tick = (tm) => {
    raf = 0;
    let dt = Math.min(0.05, (tm - last) / 1000 || 1 / 60); last = tm;
    while (dt > 1e-6) { const hh = Math.min(dt, 1 / 240); step(hh); dt -= hh; }
    checkChosen();
    render();
    if (restful()) { tools.forEach((t) => { t.w = 0; if (!t.held) t.th = t.th > 1.5 ? Math.PI : 0; else t.th = t.hold; }); render(); return; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const snapAll = () => { tools.forEach((t) => { t.push = null; t.delay = 0; t.w = 0; t.th = t.held ? t.hold : (tools.indexOf(t) === chosen ? Math.PI : 0); }); checkChosen(); render(); };
  const kick = () => {
    if (RM && !drag) { snapAll(); return; }
    if (raf || !visible || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(tick);
  };
  // whichever tool rests open is the edit (so a hand-dragged open also counts)
  const checkChosen = () => {
    const open = tools.findIndex((t) => !t.held && t.push == null && t.delay <= 0 && t.th > Math.PI * 0.75 && !(drag && drag.t === t));
    if (open >= 0 && open !== chosen) select(open, true);
    else if (open < 0 && chosen >= 0 && tools[chosen].th < Math.PI * 0.5 && !tools[chosen].held && !(drag && drag.t === tools[chosen])) { chosen = -1; applyFx(); say("Folded. Back to the original."); }
  };

  /* ---------- actions ---------- */
  const fan = (f) => {
    fanned = f;
    openBtn.setAttribute("aria-expanded", String(f)); openBtn.textContent = f ? "Fold the tools" : "Fan the tools";
    host.classList.toggle("is-fanned", f);
    tools.forEach((t, i) => {
      if (f) { if (i === chosen) return; t.held = true; t.hold = (t.fan * Math.PI) / 180; t.delay = RM ? 0 : i * 0.035; }
      else if (t.held) { t.held = false; t.push = 0; t.delay = RM ? 0 : (tools.length - i) * 0.03; }
    });
    applyFx();
    if (f) say("Tools fanned. Pick one."); 
    kick();
  };
  const select = (i, fromPhysics) => {
    const t = tools[i];
    chosen = i;
    tools.forEach((o, j) => {
      if (j === i) { o.held = false; if (!fromPhysics && o.th < 2.2) o.push = 1; o.delay = 0; }
      else if (o.held || o.th > 0.01) { o.held = false; o.push = 0; o.delay = RM ? 0 : 0.06 + Math.abs(j - i) * 0.04; }
    });
    fanned = false; openBtn.setAttribute("aria-expanded", "false"); openBtn.textContent = "Fan the tools"; host.classList.remove("is-fanned");
    applyFx();
    say(`${t.t}: ${t.d}.`);
    host.dispatchEvent(new CustomEvent("kf:select", { bubbles: true, detail: { id: t.id, label: t.t } }));
    kick();
  };
  const foldAll = () => { chosen = -1; tools.forEach((t, j) => { t.held = false; if (t.th > 0.01) { t.push = 0; t.delay = RM ? 0 : j * 0.03; } }); fanned = false; openBtn.setAttribute("aria-expanded", "false"); openBtn.textContent = "Fan the tools"; host.classList.remove("is-fanned"); applyFx(); say("Folded. Back to the original."); kick(); };

  on(openBtn, "click", () => { if (chosen >= 0 && !fanned) { chosen = -1; fan(true); } else fan(!fanned); if (fanned) items[0].focus(); });
  items.forEach((b, i) => {
    on(b, "click", () => { if (i === chosen) foldAll(); else select(i, false); });
    on(b, "keydown", (e) => {
      const n = items.length;
      if (e.key === "ArrowDown" || e.key === "ArrowRight") { items[(i + 1) % n].focus(); e.preventDefault(); }
      else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { items[(i + n - 1) % n].focus(); e.preventDefault(); }
      else if (e.key === "Escape") { if (fanned) fan(false); openBtn.focus(); e.preventDefault(); }
      else if (e.key === "Home") { items[0].focus(); e.preventDefault(); }
      else if (e.key === "End") { items[n - 1].focus(); e.preventDefault(); }
    });
  });
  items.forEach((b) => (b.tabIndex = 0));

  /* ---------- pointer on the knife ---------- */
  const toWorld = (e) => { const r = world.getBoundingClientRect(); return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
  const angAt = (p) => { let a = Math.atan2(PY - p.y, p.x - PX); if (a < 0) a = a < -Math.PI / 2 ? Math.PI : 0; return a; };
  const hitTool = (p) => {
    let best = null, bd = 16;
    for (const t of tools) {
      if (t.th < 0.15) continue;                                    // folded tools are inside the handle
      const c = Math.cos(t.th), s = Math.sin(t.th), dx = p.x - PX, dy = PY - p.y;
      const along = dx * c + dy * s, across = Math.abs(-dx * s + dy * c);
      if (along > 14 && along < t.len + 70 && across < bd) { bd = across; best = t; }
    }
    return best;
  };
  on(stage, "pointerdown", (e) => {
    if (e.button > 0) return;
    const p = toWorld(e), t = hitTool(p);
    const onHandle = p.x > PX - 36 && p.x < PX + 230 && Math.abs(p.y - PY) < 30;
    if (!t && !onHandle) return;
    e.preventDefault();
    try { stage.setPointerCapture(e.pointerId); } catch {}
    host.classList.add("is-touched");
    drag = t ? { t, id: e.pointerId, off: t.th - angAt(p), lt: performance.now(), v: 0, moved: false, x0: p.x, y0: p.y } : { handle: true, id: e.pointerId };
    if (t) { t.held = false; t.push = null; t.delay = 0; t.w = 0; host.classList.add("is-drag"); }
    kick();
  });
  on(stage, "pointermove", (e) => {
    if (!drag || !drag.t || e.pointerId !== drag.id) return;
    const p = toWorld(e), t = drag.t, now = performance.now(), dt = Math.max(1, now - drag.lt) / 1000; drag.lt = now;
    if (Math.hypot(p.x - drag.x0, p.y - drag.y0) > 5) drag.moved = true;
    const prev = t.th; t.th = clamp(angAt(p) + drag.off, 0, Math.PI);
    t.w = (t.th - prev) / dt; drag.v = drag.v * 0.5 + t.w * 0.5;
    if (RM) render(); else kick();
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag; drag = null; host.classList.remove("is-drag");
    try { stage.releasePointerCapture(d.id); } catch {}
    if (d.handle) { if (fanned) fan(false); else if (chosen >= 0) foldAll(); else fan(true); return; }
    const t = d.t, i = tools.indexOf(t);
    if (!d.moved) { if (i === chosen) foldAll(); else select(i, false); return; }
    t.w = performance.now() - d.lt < 90 ? clamp(d.v, -14, 14) : 0;
    if (RM) { t.th = t.th > Math.PI / 2 ? Math.PI : 0; }
    // the backspring takes it from here; if it ends open, every other tool folds
    if (t.th > Math.PI / 2 || t.w > 4) select(i, true);
    kick();
  };
  on(stage, "pointerup", end); on(stage, "pointercancel", end); on(stage, "lostpointercapture", end);

  /* ---------- lifecycle ---------- */
  const fit = () => { k = stage.clientWidth / 520; world.style.transform = `scale(${k})`; stage.style.height = `${340 * k}px`; };
  const ro = new ResizeObserver(fit); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  let fontT = 0;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (svg.isConnected) sizeTags(); });
  fontT = setTimeout(sizeTags, 400);
  fit(); sizeTags(); applyFx(); render();
  // first sight: a short peek of the fan, then the backspring folds it again (not under reduced motion)
  let introT = 0;
  if (!RM) introT = setTimeout(() => { if (!host.classList.contains("is-touched") && !fanned && chosen < 0) { tools.forEach((t, i) => { t.w = 2.2 - i * 0.12; t.delay = i * 0.05; }); kick(); } }, 900);

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT); clearTimeout(introT); clearTimeout(fontT);
    svg.replaceChildren(); menu.replaceChildren();
    world.style.transform = ""; stage.style.height = "";
    if (img) img.removeAttribute("src");
    host.classList.remove("is-drag", "is-touched", "is-fanned"); delete host.dataset.fx;
    drag = null;
  };
}
