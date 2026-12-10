import { clamp, reduced } from "../../js/core.js";

// Lever Binder — a document pack held in a lever-arch file. The lever is an over-centre toggle: its lift φ sits in a
// double-well potential U = A·φ²(1−φ)² (closed and open are both stable, the middle is a hill), so a half-hearted
// lift falls back shut and a committed one snaps open. A cam turns φ into the swing of the rings' moving halves
// (drawn in their own plane and projected obliquely). With the rings closed, a page is pinned by its two punched
// holes: tugging it only stretches it a few px and rattles the rings. Open, a page comes off and becomes a free
// rigid body on the desk: it's dragged by the point you grabbed (spring force F at offset r gives torque r × F), so
// it swings round your finger. Drop it on the binder while open to file it; drop it while closed and it's refused.

const NS = "http://www.w3.org/2000/svg";
const W = 480, H = 360;
const PW = 230, PH = 280;                                    // page size (world units)
const HOME = { x: 175, y: 180 };                             // filed page centre
const RINGS = [95, 265], CX = 50, RR = 24, LEG = 6, TILT = 0.62;
const HOLE_X = CX + RR;                                      // pages hang on the right leg
const BOARD = { x: 8, y: 26, w: 296, h: 312 };
const TRAY = [{ x: 392, y: 112, r: -4 }, { x: 394, y: 246, r: 3 }];
const TS = 0.46;                                             // loose sheets lie further away (smaller)
const DOCS = [
  { id: "cover", t: "Cover letter", k: "letter" },
  { id: "sow", t: "Statement of work", k: "doc" },
  { id: "rates", t: "Rate card", k: "table" },
  { id: "nda", t: "NDA · signed", k: "sig" },
  { id: "photos", t: "Site photos", k: "img", img: "concrete" },
  { id: "invoice", t: "Invoice 0042", k: "table" },
];

export default function mount(root) {
  const host = root.querySelector(".ma-lever-binder");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-lb-stage]"), world = q("[data-lb-world]"), under = q("[data-lb-under]"), over = q("[data-lb-over]");
  const pagesEl = q("[data-lb-pages]"), leverHit = q("[data-lb-lever]");
  const listIn = q("[data-lb-in]"), listOut = q("[data-lb-out]"), countEl = q("[data-lb-count]"), looseEl = q("[data-lb-loose]");
  const toggleBtn = q("[data-lb-toggle]"), sendBtn = q("[data-lb-send]"), metaEl = q("[data-lb-meta]"), live = q("[data-lb-live]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };

  /* ---------- the desk (under the pages) ---------- */
  mk("rect", { x: BOARD.x, y: BOARD.y, width: BOARD.w, height: BOARD.h, rx: 18, class: "lb-board" }, under);
  mk("rect", { x: 12, y: 40, width: 76, height: 284, rx: 8, class: "lb-plate" }, under);
  for (const y of [52, 312]) mk("circle", { cx: 26, cy: y, r: 3, class: "lb-rivet" }, under);
  mk("rect", { x: 316, y: 34, width: 156, height: 304, rx: 18, class: "lb-tray" }, under);
  const trayLbl = mk("text", { x: 394, y: 326, class: "lb-tray-lbl" }, under); trayLbl.textContent = "loose sheets";
  RINGS.forEach((y) => mk("ellipse", { cx: HOLE_X, cy: y, rx: 5, ry: 3.4, class: "lb-socket" }, under));
  // lever (lies along the plate between the rings, pivot at the bottom); it foreshortens as it lifts toward you
  const leverShadow = mk("path", { class: "lb-lever-shadow" }, under);
  const ringsG = mk("g", {}, over);
  const ringEls = RINGS.map(() => ({ fixed: mk("path", { class: "lb-ring" }, ringsG), move: mk("path", { class: "lb-ring" }, ringsG), hiF: mk("path", { class: "lb-ring-hi" }, ringsG), hiM: mk("path", { class: "lb-ring-hi" }, ringsG) }));
  const lever = mk("g", {}, over);
  const leverBar = mk("path", { class: "lb-lever" }, lever);
  const leverGrip = mk("rect", { class: "lb-grip", rx: 5 }, lever);
  mk("circle", { cx: 34, cy: 232, r: 6, class: "lb-pivot" }, over);

  /* ---------- pages ---------- */
  const lines = (n, w) => Array.from({ length: n }, (_, i) => `<i style="width:${w[i % w.length]}%"></i>`).join("");
  const pages = DOCS.map((d, i) => {
    const el = document.createElement("div");
    el.className = "lb-page"; el.setAttribute("aria-hidden", "true");
    let body = `<p class="lb-p-tab">${String(i + 1).padStart(2, "0")}</p><h5>${d.t}</h5>`;
    if (d.k === "img") body += `<img src="${new URL(`../../assets/img/${d.img}-sm.webp`, import.meta.url).href}" alt="" width="200" height="120" decoding="async" loading="lazy" draggable="false"><div class="lb-lines">${lines(2, [90, 60])}</div>`;
    else if (d.k === "table") body += `<div class="lb-table">${Array.from({ length: 5 }, () => `<span><i></i><b></b></span>`).join("")}</div><div class="lb-lines">${lines(2, [70, 40])}</div>`;
    else if (d.k === "sig") body += `<div class="lb-lines">${lines(6, [96, 90, 94, 70])}</div><svg class="lb-sigline" viewBox="0 0 120 30"><path d="M4 22 C 14 4, 22 30, 30 14 S 46 6, 50 20 S 66 26, 72 10 C 78 2, 84 26, 96 16 L 116 12"/></svg>`;
    else body += `<div class="lb-lines">${lines(d.k === "letter" ? 8 : 9, [96, 88, 92, 60, 94, 80])}</div>`;
    body += `<span class="lb-hole" style="top:55px"></span><span class="lb-hole" style="top:225px"></span><p class="lb-p-foot">p. ${i + 1} · proposal 12.26</p>`;
    el.innerHTML = body;
    pagesEl.append(el);
    return { ...d, el, x: 0, y: 0, a: 0, s: 1, vx: 0, vy: 0, va: 0, vs: 0, filed: i < 4, slot: 0 };
  });
  let stack = pages.filter((p) => p.filed);              // bottom → top
  let loose = pages.filter((p) => !p.filed);

  const targetOf = (p) => {
    if (p.filed) { const k = stack.indexOf(p), d = Math.min(stack.length - 1 - k, 4); return { x: HOME.x + d * 1.6, y: HOME.y + d * 1.6, a: 0, s: 1 }; }
    const i = Math.max(0, loose.indexOf(p)), t = TRAY[i % TRAY.length], o = Math.floor(i / TRAY.length) * 7;   // a pile, not a grid
    return { x: t.x + o, y: t.y + o, a: ((t.r + o * 0.4) * Math.PI) / 180, s: TS };
  };
  pages.forEach((p) => Object.assign(p, targetOf(p)));

  /* ---------- state ---------- */
  let phi = 0, phiV = 0, leverAim = null, rattle = 0, drag = null, raf = 0, last = 0, visible = true, k = 1, liveT = 0, touched = false;
  const openAmt = () => { const u = clamp((phi - 0.3) / 0.55, 0, 1); return u * u * (3 - 2 * u); };
  const isOpen = () => phi > 0.72;

  /* ---------- drawing ---------- */
  const proj = (x, z, y) => [x, y - z * TILT];
  const ringPath = (y, half, ang) => {
    // D-ring in its own (x, z) plane: straight leg, then a quarter of the top arc; the moving half turns about its base
    const pts = [];
    const bx = half < 0 ? CX - RR : CX + RR;
    for (let i = 0; i <= 4; i++) pts.push([bx, (LEG * i) / 4]);
    for (let i = 1; i <= 14; i++) { const t = (i / 14) * (Math.PI / 2); pts.push([CX + half * RR * Math.cos(t), LEG + RR * Math.sin(t)]); }
    const c = Math.cos(ang), s = Math.sin(ang);
    return "M" + pts.map(([x, z]) => { const dx = x - bx, X = bx + dx * c - z * s * half * -1, Z = dx * s * half * -1 + z * c; const p = proj(X, Z, y); return p[0].toFixed(2) + " " + p[1].toFixed(2); }).join(" L");
  };
  const drawMech = () => {
    const o = openAmt(), sh = rattle > 0 ? Math.sin(performance.now() / 22) * rattle * 0.06 : 0;
    RINGS.forEach((y, i) => {
      const r = ringEls[i];
      const f = ringPath(y, 1, sh), m = ringPath(y, -1, o * 1.6 + sh * 0.5);
      r.fixed.setAttribute("d", f); r.hiF.setAttribute("d", f);
      r.move.setAttribute("d", m); r.hiM.setAttribute("d", m);
    });
    // lever: pivot (34, 232), lies pointing up the spine, 92 long; lifted by φ·75°
    const lift = phi * (75 * Math.PI) / 180, len = 92 * Math.cos(lift), sx = 34, sy = 232;
    leverBar.setAttribute("d", `M${sx - 5} ${sy} L${sx - 4} ${sy - len} L${sx + 4} ${sy - len} L${sx + 5} ${sy} Z`);
    leverGrip.setAttribute("x", sx - 8); leverGrip.setAttribute("y", (sy - len - 6).toFixed(2)); leverGrip.setAttribute("width", 16); leverGrip.setAttribute("height", (Math.max(8, 30 * Math.cos(lift))).toFixed(2));
    const so = Math.sin(lift) * 18;                                   // shadow slides away as it rises
    leverShadow.setAttribute("d", `M${sx - 5} ${sy} L${sx - 4 + so} ${sy - 92 + so * 0.3} L${sx + 6 + so} ${sy - 92 + so * 0.3} L${sx + 5} ${sy} Z`);
    leverShadow.setAttribute("opacity", (Math.sin(lift) * 0.16).toFixed(3));
  };
  const drawPages = () => {
    const order = [...stack, ...loose].filter((p) => !drag || drag.p !== p);
    if (drag) order.push(drag.p);
    order.forEach((p, i) => {
      p.el.style.zIndex = String(i + 1);
      p.el.style.transform = `translate3d(${(p.x - PW / 2).toFixed(2)}px,${(p.y - PH / 2).toFixed(2)}px,0) rotate(${((p.a * 180) / Math.PI).toFixed(3)}deg) scale(${p.s.toFixed(4)})`;
      p.el.classList.toggle("is-lifted", !!drag && drag.p === p);
    });
  };
  const render = () => { drawMech(); drawPages(); };

  /* ---------- lists (the accessible twin of the desk) ---------- */
  const say = (t) => { clearTimeout(liveT); liveT = setTimeout(() => { if (live) live.textContent = t; }, 80); };
  const paintLists = () => {
    const open = isOpen();
    listIn.replaceChildren(...[...stack].reverse().map((p, i) => {
      const li = document.createElement("li"); if (i === 0) li.className = "is-top";
      li.innerHTML = `<span class="lb-n"></span><span class="lb-t"></span><button type="button" class="lb-mini">pull</button>`;
      li.children[0].textContent = String(stack.length - i).padStart(2, "0"); li.children[1].textContent = p.t;
      const b = li.children[2]; b.disabled = !open; b.setAttribute("aria-label", `Pull ${p.t} out of the binder`); b.dataset.id = p.id; b.dataset.act = "pull";
      return li;
    }));
    listOut.replaceChildren(...loose.map((p) => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="lb-n">··</span><span class="lb-t"></span><button type="button" class="lb-mini">file</button>`;
      li.children[1].textContent = p.t;
      const b = li.children[2]; b.disabled = !open; b.setAttribute("aria-label", `File ${p.t} into the binder`); b.dataset.id = p.id; b.dataset.act = "file";
      return li;
    }));
    countEl.textContent = `${stack.length} page${stack.length === 1 ? "" : "s"}`;
    looseEl.textContent = `${loose.length} sheet${loose.length === 1 ? "" : "s"}`;
    sendBtn.disabled = !stack.length;
  };
  const changed = () => { paintLists(); host.dispatchEvent(new CustomEvent("lb:change", { bubbles: true, detail: { pages: stack.map((p) => p.id) } })); };

  const fileP = (p) => {
    if (p.filed) return;
    loose = loose.filter((x) => x !== p); p.filed = true; stack.push(p);
    say(`${p.t} filed. ${stack.length} pages in the pack.`); changed(); settleTargets();
  };
  const pullP = (p) => {
    if (!p.filed) return;
    stack = stack.filter((x) => x !== p); p.filed = false; loose.push(p);
    say(`${p.t} pulled out. ${stack.length} pages in the pack.`); changed(); settleTargets();
  };
  const refuse = () => { rattle = 1; say("The rings are closed: lift the lever first."); host.classList.add("is-refused"); setTimeout(() => host.classList.remove("is-refused"), 420); kick(); };
  const settleTargets = () => { if (RM) { pages.forEach((p) => Object.assign(p, targetOf(p), { vx: 0, vy: 0, va: 0, vs: 0 })); render(); } else kick(); };

  on(host, "click", (e) => {
    const b = e.target.closest("button.lb-mini"); if (!b || !host.contains(b)) return;
    const p = pages.find((x) => x.id === b.dataset.id); if (!p) return;
    if (!isOpen()) { refuse(); return; }
    if (b.dataset.act === "pull") pullP(p); else fileP(p);
  });

  /* ---------- lever ---------- */
  const setLever = (open) => {
    touch();
    leverAim = open ? 1 : 0;
    if (RM) { phi = leverAim; leverAim = null; phiV = 0; leverChanged(); render(); return; }
    kick();
  };
  let wasOpen = false;
  const leverChanged = () => {
    const o = isOpen();
    if (o === wasOpen) return;
    wasOpen = o;
    toggleBtn.setAttribute("aria-checked", String(o));
    toggleBtn.textContent = o ? "Close rings" : "Lift lever";
    host.classList.toggle("is-open", o);
    if (metaEl) metaEl.textContent = o ? "rings · open" : "rings · closed";
    say(o ? "Rings open. Pages can come and go." : "Rings closed. The pack is locked.");
    paintLists();
  };
  on(toggleBtn, "click", () => setLever(!isOpen()));
  on(host, "pointerdown", () => { if (host.classList.contains("is-sent")) { host.classList.remove("is-sent"); sendBtn.textContent = "Send pack"; } }, true);
  on(sendBtn, "click", () => {
    say(`Pack sent: ${stack.map((p) => p.t).join(", ")}.`);
    sendBtn.textContent = "Sent ✓"; host.classList.add("is-sent");
    host.dispatchEvent(new CustomEvent("lb:send", { bubbles: true, detail: { pages: stack.map((p) => p.id) } }));
  });

  /* ---------- pointer ---------- */
  const toWorld = (e) => { const r = world.getBoundingClientRect(); return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
  const inPage = (p, w) => { const c = Math.cos(-p.a), s = Math.sin(-p.a), dx = w.x - p.x, dy = w.y - p.y; const lx = (dx * c - dy * s) / p.s, ly = (dx * s + dy * c) / p.s; return Math.abs(lx) <= PW / 2 && Math.abs(ly) <= PH / 2 ? { lx, ly } : null; };
  const touch = () => { if (!touched) { touched = true; host.classList.add("is-touched"); } };

  on(leverHit, "pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); touch();
    try { leverHit.setPointerCapture(e.pointerId); } catch {}
    drag = { lever: true, id: e.pointerId, y0: toWorld(e).y, p0: phi, moved: false };
    leverAim = null; phiV = 0; kick();
  });
  on(stage, "pointerdown", (e) => {
    if (e.button > 0 || drag) return;
    const w = toWorld(e);
    const order = [...stack.slice(-1), ...loose].reverse();          // only the top page and loose sheets can be taken
    for (const p of order) {
      const l = inPage(p, w); if (!l) continue;
      e.preventDefault(); touch();
      try { stage.setPointerCapture(e.pointerId); } catch {}
      drag = { p, id: e.pointerId, gx: l.lx, gy: l.ly, px: w.x, py: w.y, pinned: p.filed && !isOpen(), from: p.filed ? "binder" : "tray", t: performance.now() };
      host.classList.add("is-drag");
      kick(); return;
    }
  });
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.lever) {
      const w = toWorld(e);
      phi = clamp(drag.p0 + (w.y - drag.y0) / 70, 0, 1);              // pull the grip down toward the pivot to lift it
      drag.moved = drag.moved || Math.abs(w.y - drag.y0) > 4;
      leverChanged(); if (RM) render(); else kick();
      return;
    }
    const w = toWorld(e); drag.px = w.x; drag.py = w.y;
    if (RM) { const p = drag.p; p.x = w.x - drag.gx * p.s; p.y = w.y - drag.gy * p.s; if (drag.pinned) { const t = targetOf(p); p.x = t.x; p.y = t.y; } render(); return; }
    kick();
  };
  on(stage, "pointermove", onMove); on(leverHit, "pointermove", onMove);
  const onUp = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag; drag = null; host.classList.remove("is-drag");
    if (d.lever) {
      try { leverHit.releasePointerCapture(d.id); } catch {}
      if (!d.moved) setLever(!isOpen());
      else if (RM) { phi = phi > 0.5 ? 1 : 0; leverChanged(); render(); } else kick();
      return;
    }
    try { stage.releasePointerCapture(d.id); } catch {}
    const p = d.p, onBoard = d.px > BOARD.x && d.px < BOARD.x + BOARD.w && d.py > BOARD.y && d.py < BOARD.y + BOARD.h;
    if (d.pinned) { if (Math.hypot(d.px - (p.x + d.gx), d.py - (p.y + d.gy)) > 10) refuse(); settleTargets(); return; }
    if (onBoard) { if (isOpen()) { if (!p.filed) fileP(p); } else if (!p.filed) refuse(); }
    else if (p.filed) { if (isOpen()) pullP(p); }
    settleTargets(); kick();
  };
  for (const el of [stage, leverHit]) { on(el, "pointerup", onUp); on(el, "pointercancel", onUp); on(el, "lostpointercapture", onUp); }

  /* ---------- simulation ---------- */
  const A = 60;
  const step = (h) => {
    // lever: over-centre double well (+ the keyboard/button "hand" when aiming)
    if (!(drag && drag.lever)) {
      let f = -A * 2 * phi * (1 - phi) * (1 - 2 * phi) - 7 * phiV;
      if (leverAim !== null) f += 70 * (leverAim - phi);
      phiV += f * h; phi += phiV * h;
      if (phi < 0) { phi = 0; if (phiV < -0.6) rattle = Math.max(rattle, Math.min(1, -phiV / 3)); phiV = -phiV * 0.25; }
      if (phi > 1) { phi = 1; phiV = -phiV * 0.25; }
      if (leverAim !== null && Math.abs(phi - leverAim) < 0.01 && Math.abs(phiV) < 0.05) leverAim = null;
    }
    rattle = Math.max(0, rattle - h * 3);
    for (const p of pages) {
      if (drag && drag.p === p && !drag.pinned) {
        // rigid body dragged by the grabbed point
        const c = Math.cos(p.a), s = Math.sin(p.a);
        const rx = (drag.gx * c - drag.gy * s) * p.s, ry = (drag.gx * s + drag.gy * c) * p.s;
        const fx = 70 * (drag.px - (p.x + rx)) - 11 * (p.vx - p.va * ry), fy = 70 * (drag.py - (p.y + ry)) - 11 * (p.vy + p.va * rx);
        const I = ((PW * PW + PH * PH) / 12) * p.s * p.s * 0.6;
        p.vx += fx * h; p.vy += fy * h;
        p.va += ((rx * fy - ry * fx) / I - 7 * p.va) * h;
        const onBoard = drag.px < BOARD.x + BOARD.w;
        p.vs += (220 * ((onBoard ? 1 : 0.62) - p.s) - 26 * p.vs) * h;
      } else {
        const t = targetOf(p);
        let tx = t.x, ty = t.y;
        if (drag && drag.p === p && drag.pinned) { const dx = drag.px - (t.x + drag.gx), dy = drag.py - (t.y + drag.gy); const m = Math.hypot(dx, dy) || 1, g = 6 * Math.tanh(m / 40); tx += (dx / m) * g; ty += (dy / m) * g; rattle = Math.max(rattle, Math.min(0.6, m / 120)); }
        p.vx += (170 * (tx - p.x) - 20 * p.vx) * h; p.vy += (170 * (ty - p.y) - 20 * p.vy) * h;
        let da = t.a - p.a; da = Math.atan2(Math.sin(da), Math.cos(da));
        p.va += (150 * da - 18 * p.va) * h; p.vs += (200 * (t.s - p.s) - 24 * p.vs) * h;
      }
      p.x += p.vx * h; p.y += p.vy * h; p.a += p.va * h; p.s += p.vs * h;
    }
  };
  const restful = () => !drag && leverAim === null && Math.abs(phiV) < 0.004 && (phi < 0.002 || phi > 0.998) && rattle <= 0
    && pages.every((p) => { const t = targetOf(p); return Math.abs(p.x - t.x) < 0.05 && Math.abs(p.y - t.y) < 0.05 && Math.abs(p.a - t.a) < 1e-3 && Math.abs(p.s - t.s) < 1e-3 && Math.abs(p.vx) + Math.abs(p.vy) < 0.1; });
  const tick = (t) => {
    raf = 0;
    let dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    while (dt > 1e-6) { const hh = Math.min(dt, 1 / 240); step(hh); dt -= hh; }
    leverChanged();
    if (restful()) { phi = phi > 0.5 ? 1 : 0; phiV = 0; pages.forEach((p) => Object.assign(p, targetOf(p), { vx: 0, vy: 0, va: 0, vs: 0 })); render(); return; }
    render();
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (RM && !drag) { phi = phi > 0.5 ? 1 : 0; rattle = 0; pages.forEach((p) => Object.assign(p, targetOf(p))); leverChanged(); render(); return; }
    if (raf || !visible || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(tick);
  };

  /* ---------- lifecycle ---------- */
  const fit = () => { k = stage.clientWidth / W; world.style.transform = `scale(${k})`; stage.style.height = `${H * k}px`; };
  const ro = new ResizeObserver(fit); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });
  fit(); paintLists(); render();

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    under.replaceChildren(); over.replaceChildren(); pagesEl.replaceChildren(); listIn.replaceChildren(); listOut.replaceChildren();
    world.style.transform = ""; stage.style.height = "";
    host.classList.remove("is-drag", "is-touched", "is-open", "is-refused", "is-sent");
    drag = null;
  };
}
