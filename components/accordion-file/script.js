import { clamp, reduced } from "../../js/core.js";

// Accordion File — tabs navigation as an expanding (accordion) file. Six boards stand on a folded base: the
// kraft covers and four tabbed dividers. Each board is a hinge (angle θ about its bottom edge) on a spring to
// where the file wants it, and neighbours are coupled through the gussets (a discrete bending term
// κ·(θ[i−1] − 2θ[i] + θ[i+1])), so opening another pocket sends a wave through the boards instead of moving
// them all at once. The base folds open under the chosen pocket too. The gussets at both sides are real
// quads stretched between neighbouring board edges, so you see the pleats open and close. The page inside the
// open pocket rises out of it on a spring; the old one sinks first.

const STEP = 1 / 240;
let uid = 0;
const SECTIONS = [
  { key: "index", t: "Index", e: "of everything", rows: [["work", "14"], ["notes", "32"], ["press", "6"]] },
  { key: "work", t: "Work,", e: "selected", rows: [["chaatos café", "2026"], ["noor al qaswa", "2026"], ["motion atlas", "ongoing"]] },
  { key: "notes", t: "Notes", e: "to self", rows: [["springs > tweens", "10.12"], ["less glow", "02.12"], ["ship on fridays", "never"]] },
  { key: "press", t: "Press", e: "& kind words", rows: [["a meetup demo", "11.26"], ["build day", "09.26"], ["a nice tweet", "08.26"]] },
  { key: "receipts", t: "Receipts", e: "sadly", rows: [["fonts", "0.00"], ["coffee", "too much"], ["domain", "1 yr"]] },
];

export default function mount(root) {
  const host = root.querySelector(".ma-accordion-file");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const stage = q("[data-af-stage]"), world = q("[data-af-world]"), tabsEl = q("[data-af-tabs]"), readout = q("[data-af-readout]"), live = q("[data-af-live]");
  const RM = reduced();
  const offs = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const pfx = `af${++uid}-`;
  const NB = SECTIONS.length + 1;          // boards: front cover, 4 dividers, back cover
  let W = 480, H = 210, sel = 1, raf = 0, last = 0, acc = 0, visible = true, quiet = 0, liveT = 0;

  const floor = document.createElement("div"); floor.className = "af-floor"; world.appendChild(floor);
  const boards = Array.from({ length: NB }, (_, i) => {
    const el = document.createElement("div");
    el.className = "af-div" + (i === 0 || i === NB - 1 ? " is-cover" : "");
    el.innerHTML = '<div class="af-face"></div><span class="af-sh"></span>';
    world.appendChild(el);
    return { i, el, sh: el.querySelector(".af-sh"), th: 0, w: 0, z: 0, zv: 0, h: 0, tab: null };
  });
  // tabs live on the back wall of each pocket (dividers 1…NB−1)
  SECTIONS.forEach((s, j) => {
    const b = boards[j + 1], t = document.createElement("button");
    t.type = "button"; t.className = "af-tab"; t.id = pfx + "tab" + j;
    t.setAttribute("role", "tab"); t.setAttribute("aria-controls", pfx + "panel");
    t.innerHTML = `<span>${s.key}</span><b>${String(j + 1).padStart(2, "0")}</b>`;
    b.el.appendChild(t); b.tab = t;
    tabsEl.appendChild(document.createComment(""));
  });
  // tablist semantics: the tabs are owned by the list even though they sit on the boards
  tabsEl.setAttribute("aria-owns", SECTIONS.map((_, j) => pfx + "tab" + j).join(" "));
  const gus = [];
  for (let i = 0; i < NB - 1; i++) for (const side of [-1, 1]) {
    const g = document.createElement("div"); g.className = "af-gus"; world.appendChild(g); gus.push({ i, side, el: g });
  }
  // two pages, so the old one can sink while the new one rises
  const sheets = [0, 1].map(() => {
    const el = document.createElement("div"); el.className = "af-sheet"; world.appendChild(el);
    return { el, pocket: -1, rise: 0, rv: 0, want: 0 };
  });
  sheets[0].el.id = pfx + "panel"; sheets[0].el.setAttribute("role", "tabpanel");
  let front = 0;
  const fill = (sh, j) => {
    const s = SECTIONS[j];
    sh.pocket = j;
    sh.el.innerHTML = `<span class="af-s-k">${String(j + 1).padStart(2, "0")} · ${s.key}</span><p class="af-s-t">${s.t} <em>${s.e}</em></p><p class="af-s-l">${s.rows.map(([a, b]) => `<span><i>${a}</i><i>${b}</i></span>`).join("")}</p>`;
  };

  /* ---------- targets ---------- */
  const targets = () => {
    const k = sel, th = [], zb = [];
    for (let i = 0; i < NB; i++) th.push(i <= k ? Math.max(-1.12, -0.66 - 0.12 * (k - i)) : 0.1 + 0.035 * (i - k - 1));
    // base: tight folds everywhere except under the open pocket
    let z = 0; const gaps = [];
    for (let i = 0; i < NB - 1; i++) gaps.push(i === k ? 30 : 8);
    const total = gaps.reduce((a, b) => a + b, 0);
    z = total / 2;
    for (let i = 0; i < NB; i++) { zb.push(z); if (i < NB - 1) z -= gaps[i]; }
    return { th, zb };
  };

  /* ---------- physics ---------- */
  const step = (h) => {
    const T = targets();
    for (let i = 0; i < NB; i++) {
      const b = boards[i], l = boards[Math.max(0, i - 1)], r = boards[Math.min(NB - 1, i + 1)];
      const couple = 60 * (l.th - 2 * b.th + r.th);
      b.w += (110 * (T.th[i] - b.th) + couple - 2 * 0.34 * Math.sqrt(110) * b.w) * h;
      b.zv += (160 * (T.zb[i] - b.z) - 2 * 0.6 * Math.sqrt(160) * b.zv) * h;
    }
    for (const b of boards) { b.th += b.w * h; b.z += b.zv * h; }
    // pages: the one in the open pocket rises once the old one has sunk
    const out = sheets[1 - front];
    out.want = 0;
    sheets[front].want = out.rise < 0.25 ? 1 : 0;
    for (const s of sheets) { s.rv += (120 * (s.want - s.rise) - 2 * 0.55 * Math.sqrt(120) * s.rv) * h; s.rise += s.rv * h; }
  };

  /* ---------- render ---------- */
  const topOf = (b, frac = 1) => ({ z: b.z - b.h * frac * Math.sin(b.th), y: b.h * frac * Math.cos(b.th) });
  const render = () => {
    for (const b of boards) {
      b.el.style.transform = `translate3d(0, 0, ${b.z.toFixed(2)}px) rotateX(${b.th.toFixed(4)}rad)`;
      // light from above-front: a board leaning back faces the light less from where we stand
      const o = clamp(0.06 + b.th * 0.5 + (NB - 1 - b.i) * -0.006 + b.i * 0.035, 0, 0.5);
      b.sh.style.opacity = o.toFixed(3);
    }
    const zs = boards.map((b) => b.z), zMin = Math.min(...zs) - H, zMax = Math.max(...zs) + H, span = zMax - zMin;
    for (const g of gus) {
      const a = boards[g.i], b = boards[g.i + 1], hg = 0.62;
      const ta = topOf(a, (H * hg) / a.h), tb = topOf(b, (H * hg) / b.h);
      const hh = H;
      const P = [[a.z, 0], [ta.z, ta.y], [tb.z, tb.y], [b.z, 0]].map(([z, y]) => `${(z - zMin).toFixed(2)}px ${(hh - y).toFixed(2)}px`);
      g.el.style.width = span.toFixed(1) + "px"; g.el.style.height = hh + "px";
      g.el.style.clipPath = `polygon(${P.join(",")})`;
      g.el.style.transform = `translate3d(${(g.side * W / 2).toFixed(1)}px, 0, ${zMin.toFixed(1)}px) rotateY(-90deg)`;
    }
    for (const s of sheets) {
      if (s.pocket < 0) { s.el.style.visibility = "hidden"; continue; }
      const a = boards[s.pocket], b = boards[s.pocket + 1];
      const th = (a.th + b.th) / 2, z = (a.z + b.z) / 2, rise = s.rise * H * 0.36;
      s.el.style.visibility = s.rise > 0.01 || s === sheets[front] ? "" : "hidden";
      s.el.style.transform = `translate3d(0, ${(-rise).toFixed(1)}px, ${z.toFixed(2)}px) rotateX(${th.toFixed(4)}rad)`;
    }
  };

  /* ---------- selection ---------- */
  const select = (j, focus) => {
    j = (j + SECTIONS.length) % SECTIONS.length;
    const changed = j !== sel || sheets[front].pocket !== j;
    sel = j;
    boards.forEach((b, i) => { if (!b.tab) return; const on = i - 1 === j; b.tab.setAttribute("aria-selected", String(on)); b.tab.tabIndex = on ? 0 : -1; });
    if (focus) boards[j + 1].tab.focus({ preventScroll: true });
    if (changed) {
      if (sheets[front].pocket >= 0) front = 1 - front;
      fill(sheets[front], j);
      const p = sheets[front].el, o = sheets[1 - front].el;
      o.removeAttribute("id"); o.removeAttribute("role"); o.removeAttribute("aria-labelledby"); o.setAttribute("aria-hidden", "true");
      p.id = pfx + "panel"; p.setAttribute("role", "tabpanel"); p.setAttribute("aria-labelledby", pfx + "tab" + j); p.removeAttribute("aria-hidden");
      readout.textContent = `${String(j + 1).padStart(2, "0")} / ${String(SECTIONS.length).padStart(2, "0")} · ${SECTIONS[j].key}`;
      clearTimeout(liveT); liveT = setTimeout(() => { live.textContent = `${SECTIONS[j].t.replace(",", "")} ${SECTIONS[j].e} open.`; }, 80);
      host.dispatchEvent(new CustomEvent("af:select", { bubbles: true, detail: { index: j, key: SECTIONS[j].key } }));
    }
    kick();
  };

  /* ---------- loop ---------- */
  const settled = () => boards.every((b) => Math.abs(b.w) < 0.002 && Math.abs(b.zv) < 0.01) && sheets.every((s) => Math.abs(s.rv) < 0.002 && Math.abs(s.want - s.rise) < 0.002);
  const snap = () => {
    const T = targets();
    boards.forEach((b, i) => { b.th = T.th[i]; b.z = T.zb[i]; b.w = b.zv = 0; });
    sheets[front].rise = 1; sheets[1 - front].rise = 0; sheets.forEach((s) => { s.rv = 0; s.want = s === sheets[front] ? 1 : 0; });
  };
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || STEP); last = t;
    if (RM) snap(); else { acc += dt; while (acc >= STEP) { step(STEP); acc -= STEP; } }
    render();
    quiet = settled() ? quiet + 1 : 0;
    if (quiet < 6 && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const kick = () => { quiet = 0; if (raf || !visible || document.hidden) return; last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); };

  /* ---------- input ---------- */
  boards.forEach((b, i) => {
    if (!b.tab) return;
    on(b.tab, "click", () => select(i - 1, false));
    on(b.tab, "keydown", (e) => {
      let n = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") n = sel + 1;
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = sel - 1;
      else if (e.key === "Home") n = 0; else if (e.key === "End") n = SECTIONS.length - 1;
      if (n === null) return;
      e.preventDefault(); select(n, true);
    });
  });

  /* ---------- layout ---------- */
  const layout = () => {
    const r = stage.getBoundingClientRect();
    if (!r.width) return;
    W = Math.round(Math.min(r.width * (r.width < 500 ? 0.96 : 0.84), 520)); H = Math.round(clamp(W * 0.44, 150, 220));
    host.style.setProperty("--af-w", W + "px"); host.style.setProperty("--af-h", H + "px");
    const tw = Math.round(clamp((W - 24) / 4.4, 58, 104));
    host.style.setProperty("--af-tw", tw + "px");
    boards.forEach((b, i) => {
      b.h = i === 0 ? H * 0.6 : i === NB - 1 ? H : H * (0.8 + 0.035 * i);
      b.el.style.height = b.h.toFixed(1) + "px";
      if (b.tab) b.tab.style.left = (12 + ((i - 1) * (W - 24 - tw)) / (SECTIONS.length - 1)).toFixed(1) + "px";
    });
    sheets.forEach((s) => { s.el.style.height = (H * 0.64).toFixed(1) + "px"; });
    render();
  };
  const ro = new ResizeObserver(layout); ro.observe(stage);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); });

  layout();
  // start shut-ish, then fall open on the second pocket (skipped for reduced motion)
  const T0 = targets();
  boards.forEach((b, i) => { b.z = T0.zb[i] * 0.5; b.th = RM ? T0.th[i] : 0.04 * (i - 2) - 0.2; });
  select(1, false);
  if (RM) { snap(); render(); }

  return () => {
    offs.forEach((f) => f());
    ro.disconnect(); io.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(liveT);
    world.querySelectorAll(".af-div, .af-gus, .af-sheet, .af-floor").forEach((n) => n.remove());
    tabsEl.textContent = "";
  };
}
