import { reduced } from "../../js/core.js";

const fmtSize = (b) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`);
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const extOf = (name) => (name.split(".").pop() || "file").slice(0, 4).toUpperCase();

// gradient "photos" drawn locally — no network
function sampleImage(seed, name) {
  return new Promise((resolve) => {
    const c = document.createElement("canvas");
    c.width = c.height = 192;
    const g = c.getContext("2d");
    if (!g) return resolve(null);
    const hues = [[268, 190], [20, 330], [150, 220]][seed % 3];
    const lin = g.createLinearGradient(0, 0, 192, 192);
    lin.addColorStop(0, `hsl(${hues[0]} 70% 55%)`);
    lin.addColorStop(1, `hsl(${hues[1]} 75% 45%)`);
    g.fillStyle = lin; g.fillRect(0, 0, 192, 192);
    for (let i = 0; i < 3; i++) {
      const r = g.createRadialGradient(40 + i * 60, 60 + ((seed + i) % 2) * 70, 0, 40 + i * 60, 60 + ((seed + i) % 2) * 70, 90);
      r.addColorStop(0, `hsla(${hues[i % 2] + 40} 90% 75% / .7)`); r.addColorStop(1, "transparent");
      g.fillStyle = r; g.fillRect(0, 0, 192, 192);
    }
    g.fillStyle = "rgba(0,0,0,.25)";
    g.beginPath(); g.moveTo(0, 150); g.quadraticCurveTo(70, 100 + seed * 8, 192, 140); g.lineTo(192, 192); g.lineTo(0, 192); g.fill();
    c.toBlob((blob) => resolve(blob ? new File([blob], name, { type: "image/png" }) : null), "image/png");
  });
}

export default function mount(root) {
  const el = root.querySelector(".ma-file-upload");
  if (!el) return () => {};
  const drop = el.querySelector("[data-mfu-drop]");
  const input = el.querySelector("[data-mfu-input]");
  const list = el.querySelector("[data-mfu-list]");
  const live = el.querySelector("[data-mfu-live]");
  const offs = [], timers = new Set(), urls = new Set();
  const items = new Map();
  let raf = 0, last = 0, dead = false, uid = 0;
  const on = (t, ev, fn) => { t.addEventListener(ev, fn); offs.push(() => t.removeEventListener(ev, fn)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const say = (m) => { live.textContent = ""; later(() => (live.textContent = m), 30); };

  const tick = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    let running = false;
    items.forEach((it) => {
      if (it.done) return;
      running = true;
      // bursty fake network: speed wobbles, occasional short stalls
      it.stall -= dt;
      if (it.stall <= 0) {
        it.p = Math.min(1, it.p + dt * it.speed * (0.6 + Math.random() * 0.9));
        if (Math.random() < 0.012) it.stall = 0.15 + Math.random() * 0.35;
      }
      paint(it);
      if (it.p >= 1) finish(it);
    });
    raf = running ? requestAnimationFrame(tick) : 0;
  };
  const ensureLoop = () => { if (!raf && !dead) { last = performance.now(); raf = requestAnimationFrame(tick); } };

  const paint = (it) => {
    const pct = Math.round(it.p * 100);
    it.bar.style.setProperty("--p", it.p.toFixed(4));
    it.barWrap.setAttribute("aria-valuenow", pct);
    it.status.textContent = `${pct}%`;
    it.size.textContent = `${fmtSize(Math.round(it.file.size * it.p))} / ${fmtSize(it.file.size)}`;
  };
  const finish = (it) => {
    it.done = true; it.p = 1;
    it.li.querySelector(".mfu-item").classList.add("is-done");
    it.status.textContent = "Uploaded";
    it.size.textContent = fmtSize(it.file.size);
    it.barWrap.setAttribute("aria-valuenow", 100);
    it.x.setAttribute("aria-label", `Remove ${it.file.name}`);
    say(`${it.file.name} uploaded`);
  };

  const addFile = (file) => {
    if (!file) return;
    const id = ++uid;
    const isImg = file.type.startsWith("image/");
    const url = isImg ? URL.createObjectURL(file) : null;
    if (url) urls.add(url);
    const li = document.createElement("li");
    li.className = "mfu-row" + (reduced() ? "" : " is-new");
    li.innerHTML = `
      <div class="mfu-item">
        <div class="mfu-thumb${file.type === "application/pdf" ? " is-pdf" : ""}">${isImg ? `<img alt="" src="${url}">` : esc(extOf(file.name))}</div>
        <div class="mfu-meta">
          <div class="mfu-name" title="${esc(file.name)}">${esc(file.name)}</div>
          <div class="mfu-info"><span class="mfu-status">0%</span><span aria-hidden="true">·</span><span class="mfu-size"></span></div>
          <div class="mfu-bar" role="progressbar" aria-label="Uploading ${esc(file.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>
        </div>
        <button class="mfu-x" type="button" aria-label="Cancel upload of ${esc(file.name)}">
          <svg class="mfu-cross" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
          <svg class="mfu-ok" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M5 10.5l3.2 3.2L15 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/></svg>
        </button>
      </div>`;
    list.append(li);
    const it = {
      id, file, url, li, p: 0, done: false, stall: 0,
      speed: 0.35 + Math.random() * 0.5 + (file.size < 200000 ? 0.3 : 0),
      bar: li.querySelector(".mfu-bar i"), barWrap: li.querySelector(".mfu-bar"),
      status: li.querySelector(".mfu-status"), size: li.querySelector(".mfu-size"), x: li.querySelector(".mfu-x"),
    };
    it.x.addEventListener("click", () => removeItem(it, true));
    items.set(id, it);
    paint(it);
    list.scrollTop = list.scrollHeight;
    ensureLoop();
  };

  const removeItem = (it, focusNext) => {
    items.delete(it.id);
    const rows = [...list.children];
    const next = rows[rows.indexOf(it.li) + 1] || rows[rows.indexOf(it.li) - 1];
    it.li.classList.add("is-leaving");
    say(`${it.file.name} removed`);
    if (focusNext) (next?.querySelector(".mfu-x") || el.querySelector("[data-mfu-browse]"))?.focus();
    later(() => {
      it.li.remove();
      if (it.url) { URL.revokeObjectURL(it.url); urls.delete(it.url); }
    }, reduced() ? 0 : 380);
  };

  const addFiles = (files) => { const arr = [...files]; arr.forEach(addFile); if (arr.length) say(`${arr.length} file${arr.length > 1 ? "s" : ""} added`); };

  // drag & drop
  let depth = 0;
  const has = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
  on(drop, "dragenter", (e) => { if (!has(e)) return; e.preventDefault(); depth++; drop.classList.add("is-over"); });
  on(drop, "dragover", (e) => { if (!has(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; });
  on(drop, "dragleave", () => { depth = Math.max(0, depth - 1); if (!depth) drop.classList.remove("is-over"); });
  on(drop, "drop", (e) => { e.preventDefault(); depth = 0; drop.classList.remove("is-over"); if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files); });

  // picker
  const browse = el.querySelector("[data-mfu-browse]");
  on(browse, "click", (e) => { e.stopPropagation(); input.click(); });
  on(drop, "click", (e) => { if (!e.target.closest("button")) input.click(); });
  on(input, "change", () => { addFiles(input.files); input.value = ""; });

  // samples
  let n = 0;
  const addSamples = async () => {
    const k = n++;
    const imgs = await Promise.all([sampleImage(k, `hero-shot-${k + 1}.png`), sampleImage(k + 1, `moodboard-${k + 1}.png`)]);
    if (dead) return;
    addFile(imgs[0]);
    later(() => addFile(new File([new Uint8Array(2_400_000)], `brand-guidelines-v${k + 3}.pdf`, { type: "application/pdf" })), 160);
    later(() => addFile(imgs[1]), 320);
  };
  on(el.querySelector("[data-mfu-sample]"), "click", (e) => { e.stopPropagation(); addSamples(); });
  addSamples();

  return () => {
    dead = true;
    offs.forEach((f) => f());
    timers.forEach(clearTimeout);
    cancelAnimationFrame(raf); raf = 0;
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls.clear();
  };
}
