import { clamp, reduced } from "../../js/core.js";

// Departure Board — a whole Solari board as a live status list.
// Every cell is its own unit: a motor releases flaps one by one through a fixed drum order (forwards only, wraps),
// at PERIOD ± jitter. Each released flap is a hinged body falling under gravity, φ'' = G·sin φ − D·φ' (φ = 0 upright
// on the top half, π lying on the bottom half), drawn as a foreshortened half (scaleY = cos φ) with shading; at π it
// slaps the stop and rebounds (e 0.28) until it rests. Several flaps can be in flight at once. Updates start each cell
// after ROW_DELAY·row + COL_DELAY·col, so a change sweeps down the board; a cell's travel is its drum distance.

const DRUM = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:.-";
const NDR = DRUM.length;
const G = 2400, DRAG = 4, E = 0.28, PERIOD = 52, ROW_DELAY = 120, COL_DELAY = 14;
const COLORS = ["#f2efe6", "#d0ff41", "#ffbe2e"];
const STEP = 1 / 240;
const POOL = [["MANGALURU", "4"], ["HAMPI", "2"], ["KOCHI", "6"], ["OOTY", "1"], ["PUNE", "5"], ["UDUPI", "3"], ["GOA", "2"], ["MYSURU", "1"], ["CHENNAI", "6"], ["HUBBALLI", "4"]];
const idx = (ch) => { const i = DRUM.indexOf(ch); return i < 0 ? 0 : i; };
const pad = (s, n) => (s + " ".repeat(n)).slice(0, n);
const addMin = (t, m) => { let [h, mi] = t.split(":").map(Number); mi += m; h = (h + Math.floor(mi / 60)) % 24; mi %= 60; return String(h).padStart(2, "0") + ":" + String(mi).padStart(2, "0"); };

export default function mount(root) {
  const host = root.querySelector(".ma-departure-board-flap");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const board = q("[data-df-board]"), canvas = q("[data-df-canvas]"), colsEl = q("[data-df-cols]"), tbody = q("[data-df-table] tbody");
  const form = q("[data-df-form]"), input = q("[data-df-input]"), holdBtn = q("[data-df-hold]");
  const clockEl = q("[data-df-clock]"), readout = q("[data-df-readout]"), meta = q("[data-df-meta]"), live = q("[data-df-live]");
  const ctx = canvas.getContext("2d");
  const RM = reduced();
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const interval = Math.max(0, parseInt(host.dataset.interval, 10) || 6500) * (RM ? 1.6 : 1);
  if (!ctx) return () => {};

  /* ---------- data ---------- */
  let rows = [
    { time: "14:05", dest: "MYSURU", gate: "1", status: "BOARDING" },
    { time: "14:20", dest: "HAMPI", gate: "3", status: "ON TIME" },
    { time: "14:35", dest: "CHENNAI", gate: "6", status: "DELAYED" },
    { time: "14:50", dest: "GOA", gate: "2", status: "ON TIME" },
    { time: "15:10", dest: "KOCHI", gate: "5", status: "ON TIME" },
    { time: "15:25", dest: "UDUPI", gate: "4", status: "ON TIME" },
  ];
  const NR = 6;
  let pool = 0, ticks = 0;

  /* ---------- layout ---------- */
  let L = null, cells = [], dpr = 1, cw = 0, ch = 0, gx = 0, atlas = null;
  const layoutFor = (w) => (w < 560
    ? { narrow: true, cols: [["time", 5], ["dest", 8], ["status", 8]], heads: ["time", "to", "status"] }
    : { narrow: false, cols: [["time", 5], ["dest", 11], ["gate", 2], ["status", 8]], heads: ["time", "destination", "gt", "status"] });
  const rowText = (r) => L.cols.map(([k, n]) => pad(r ? String(r[k]).toUpperCase() : "", n)).join(" ");
  const colorOf = (r, c) => { // status column glyph colour
    if (!r) return 0;
    let x = 0; for (const [k, n] of L.cols) { if (c >= x && c < x + n) return k === "status" ? (r.status === "BOARDING" ? 1 : r.status === "DELAYED" ? 2 : 0) : 0; x += n + 1; }
    return 0;
  };
  const ncols = () => L.cols.reduce((a, [, n]) => a + n, 0) + L.cols.length - 1;

  const buildAtlas = () => {
    atlas = document.createElement("canvas");
    atlas.width = Math.ceil(NDR * cw * dpr); atlas.height = Math.ceil(COLORS.length * ch * dpr);
    const a = atlas.getContext("2d"); a.scale(dpr, dpr);
    a.textAlign = "center"; a.textBaseline = "middle";
    a.font = `600 ${Math.round(ch * 0.62)}px "Geist Mono", "JetBrains Mono", ui-monospace, monospace`;
    const r = Math.max(2, cw * 0.14);
    COLORS.forEach((col, ci) => {
      for (let i = 0; i < NDR; i++) {
        const x = i * cw, y = ci * ch;
        const gr = a.createLinearGradient(0, y, 0, y + ch);
        gr.addColorStop(0, "#262622"); gr.addColorStop(0.49, "#1d1d1a"); gr.addColorStop(0.51, "#191916"); gr.addColorStop(1, "#22221f");
        a.fillStyle = gr; a.beginPath(); a.roundRect(x + 1, y + 1, cw - 2, ch - 2, r); a.fill();
        a.fillStyle = col; a.fillText(DRUM[i], x + cw / 2, y + ch / 2 + ch * 0.03);
      }
    });
  };
  const resize = () => {
    const w = board.clientWidth; if (!w) return;
    const nl = layoutFor(w), changed = !L || nl.narrow !== L.narrow;
    L = nl;
    const n = ncols();
    cw = Math.floor((w - 16) / n); ch = Math.round(cw * 1.42); gx = Math.round((w - cw * n) / 2);
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const H = ch * NR + 6 * (NR - 1) + 12;
    canvas.style.height = H + "px"; canvas.width = Math.round(w * dpr); canvas.height = Math.round(H * dpr);
    colsEl.style.gridTemplateColumns = L.cols.map(([, k]) => `${k * cw}px`).join(` ${cw}px `);
    colsEl.style.paddingLeft = gx + "px";
    colsEl.innerHTML = L.heads.map((h, i) => `<span>${h}</span>${i < L.heads.length - 1 ? "<i></i>" : ""}`).join("");
    buildAtlas();
    if (changed) {
      const keep = cells.length > 0;
      cells = [];
      for (let r = 0; r < NR; r++) { const t = rowText(rows[r]); for (let c = 0; c < n; c++) { const i = keep ? idx(t[c]) : 0; cells.push({ r, c, i, landed: i, tgt: i, flaps: [], next: 0, col: colorOf(rows[r], c), tgtCol: colorOf(rows[r], c) }); } }
    }
    drawAll();
  };
  const cellXY = (cell) => [gx + cell.c * cw, 6 + cell.r * (ch + 6)];

  /* ---------- drawing ---------- */
  const half = (ci, ch2, top, dx, dy, scale) => { // draw top/bottom half of glyph ci (colour ch2), scaled about the hinge
    const sx = ci * cw * dpr, sy = (ch2 * ch + (top ? 0 : ch / 2)) * dpr, sw = cw * dpr, sh = (ch / 2) * dpr;
    const hh = (ch / 2) * Math.abs(scale);
    if (hh < 0.3) return;
    ctx.drawImage(atlas, sx, sy, sw, sh, dx * dpr, (top ? dy + ch / 2 - hh : dy + ch / 2) * dpr, cw * dpr, hh * dpr);
  };
  const drawCell = (cell) => {
    const [x, y] = cellXY(cell);
    ctx.clearRect(x * dpr, y * dpr, cw * dpr, ch * dpr);
    half(cell.i, cell.col, true, x, y, 1);
    half(cell.landed, cell.col, false, x, y, 1);
    for (const f of cell.flaps) {
      const c = Math.cos(f.p);
      if (c > 0) half(f.from, cell.col, true, x, y, c); else half(f.to, cell.col, false, x, y, -c);
      const shade = c > 0 ? (1 - c) * 0.55 : (1 + c) * 0.45;
      if (shade > 0.02) { ctx.fillStyle = `rgba(0,0,0,${shade.toFixed(3)})`; const hh = (ch / 2) * Math.abs(c); ctx.fillRect(x * dpr, (c > 0 ? y + ch / 2 - hh : y + ch / 2) * dpr, cw * dpr, hh * dpr); }
    }
    ctx.fillStyle = "rgba(0,0,0,.75)"; ctx.fillRect((x + 1) * dpr, (y + ch / 2 - 0.5) * dpr, (cw - 2) * dpr, Math.max(1, dpr));
  };
  const drawAll = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); cells.forEach(drawCell); };

  /* ---------- motion ---------- */
  let raf = 0, last = 0, acc = 0, visible = true, flying = 0, held = false, upd = 0;
  const active = new Set();
  const retarget = (immediate) => {
    const now = performance.now(), n = ncols();
    for (let r = 0; r < NR; r++) {
      const t = rowText(rows[r]);
      for (let c = 0; c < n; c++) {
        const cell = cells[r * n + c], tg = idx(t[c]);
        const col = colorOf(rows[r], c);
        const recolor = cell.tgtCol !== col; cell.tgtCol = col;
        if (cell.tgt === tg && cell.i === tg && !recolor) continue;
        cell.tgt = tg;
        if (RM || immediate) { cell.i = cell.landed = tg; cell.col = col; cell.flaps.length = 0; drawCell(cell); continue; }
        cell.next = now + ROW_DELAY * r + COL_DELAY * c + Math.random() * 40;
        active.add(cell);
      }
    }
    if (RM || immediate) active.forEach(drawCell), active.clear();
    syncTable(); kick();
  };
  const step = (h, now) => {
    flying = 0;
    for (const cell of active) {
      if (now >= cell.next && cell.col !== cell.tgtCol) cell.col = cell.tgtCol;
      if (cell.i !== cell.tgt && now >= cell.next) {
        const from = cell.i; cell.i = (cell.i + 1) % NDR;
        cell.flaps.push({ from, to: cell.i, p: 0.06, w: 9 + Math.random() * 3 });
        cell.next = now + PERIOD * (0.82 + Math.random() * 0.36);
      }
      for (let k = 0; k < cell.flaps.length; k++) {
        const f = cell.flaps[k];
        f.w += (G * Math.sin(f.p) - DRAG * f.w) * h; f.p += f.w * h;
        if (f.p >= Math.PI) { f.p = Math.PI; if (f.w > 6) f.w = -f.w * E; else { cell.landed = f.to; cell.flaps.splice(k, 1); k--; } }
      }
      flying += cell.flaps.length;
    }
  };
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 1 / 60); last = t;
    acc += dt;
    const now = performance.now();
    while (acc >= STEP) { step(STEP, now); acc -= STEP; }
    for (const cell of active) { drawCell(cell); if (cell.i === cell.tgt && !cell.flaps.length && cell.col === cell.tgtCol) active.delete(cell); }
    if (meta) meta.textContent = `${NR} rows · ${flying} flap${flying === 1 ? "" : "s"}`;
    if (readout) readout.textContent = active.size ? `board · ${active.size} cells turning` : held ? "board · held" : "board · idle";
    if (!active.size) return;
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  function kick() {
    if (raf || !visible || document.hidden || !active.size) return;
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(tick);
  }

  /* ---------- live updates ---------- */
  const say = (s) => { if (!live) return; live.textContent = ""; later(() => { live.textContent = s; }, 30); };
  const words = (r) => `${r.time} ${r.dest.charAt(0) + r.dest.slice(1).toLowerCase()}, ${r.status === "BOARDING" ? "now boarding" : r.status.toLowerCase()}, gate ${r.gate}`;
  const syncTable = () => {
    tbody.replaceChildren(...rows.map((r) => { const tr = document.createElement("tr"); [r.time, r.dest, r.gate, r.status].forEach((v) => { const td = document.createElement("td"); td.textContent = v; tr.append(td); }); return tr; }));
    if (clockEl) clockEl.textContent = addMin(rows[0].time, -3);
  };
  const nextRow = () => { const [d, g] = POOL[pool++ % POOL.length]; return { time: addMin(rows[rows.length - 1].time, 15), dest: d, gate: g, status: "ON TIME" }; };
  const update = () => {
    ticks++;
    const top = rows[0];
    if (top.status === "DEPARTED") { rows = rows.slice(1); rows.push(nextRow()); say(`${top.dest.charAt(0) + top.dest.slice(1).toLowerCase()} has left the board. ${words(rows[0])}.`); }
    else if (top.status === "BOARDING") { top.status = "DEPARTED"; say(words(top) + "."); }
    else { top.status = "BOARDING"; say(words(top) + "."); }
    if (ticks % 2 === 0) { const r = rows[2 + (ticks % 3)]; if (r && r.status === "ON TIME") r.status = "DELAYED"; else if (r && r.status === "DELAYED") r.status = "ON TIME"; }
    retarget();
  };
  const schedule = () => {
    clearTimeout(upd); timers.delete(upd);
    if (!interval || held || !visible || document.hidden) return;
    upd = later(() => { update(); schedule(); }, interval);
  };

  on(form, "submit", (e) => {
    e.preventDefault();
    const name = input.value.toUpperCase().replace(/[^A-Z0-9 .-]/g, "").trim().slice(0, L.narrow ? 8 : 11);
    if (!name) { input.focus(); return; }
    if (rows.length >= NR) rows = rows.slice(1);
    const r = { time: addMin(rows[rows.length - 1].time, 10), dest: name, gate: String(1 + Math.floor(Math.random() * 6)), status: "ON TIME" };
    rows.push(r); input.value = "";
    say(`Posted: ${words(r)}.`);
    retarget();
  });
  on(holdBtn, "click", () => {
    held = !held; holdBtn.setAttribute("aria-pressed", String(held)); holdBtn.textContent = held ? "Resume board" : "Hold board";
    if (readout && !active.size) readout.textContent = held ? "board · held" : "board · idle";
    schedule();
  });

  host.__df = {
    setRows: (rs) => { rows = rs.slice(0, NR).map((r) => ({ time: r.time, dest: String(r.dest).toUpperCase(), gate: String(r.gate ?? ""), status: String(r.status).toUpperCase() })); while (rows.length < NR) rows.push(nextRow()); retarget(); },
    add: (d) => { input.value = d; form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true })); },
    update, get rows() { return rows.map((r) => ({ ...r })); }, get busy() { return active.size; },
  };

  /* ---------- lifecycle ---------- */
  let started = false;
  const ro = new ResizeObserver(() => { const before = L && L.narrow; resize(); if (started && L.narrow !== before) retarget(true); });
  ro.observe(board);
  const io = new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible && !started && L) { started = true; retarget(); } // first sight: the whole board flips in
    if (visible) kick();
    schedule();
  });
  io.observe(host);
  on(document, "visibilitychange", () => { if (!document.hidden) kick(); schedule(); });
  resize(); syncTable();
  if (document.fonts && document.fonts.load) document.fonts.load(`600 20px "Geist Mono"`).then(() => { if (atlas) { buildAtlas(); drawAll(); } }).catch(() => {});

  return () => {
    offs.forEach((f) => f());
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout); timers.clear();
    active.clear(); cells = []; atlas = null;
    colsEl.replaceChildren(); tbody.replaceChildren();
    delete host.__df;
  };
}
