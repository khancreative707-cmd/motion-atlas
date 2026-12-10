import { spring, springs, reduced, clamp } from "../../js/core.js";

const NEW = [
  ["Silk, red gel", "Fresh from the darkroom, just now", "silk"], ["Liquid chrome", "Macro at 1/8000s, one warm light", "chrome"],
  ["The hall", "A single shaft of light at noon", "hall"], ["Plinth no. 4", "Spotlit vase, 2,000-year-old clay", "sculpture"], ["Erg Chebbi, 06:40", "Second pass, the shadows went long", "dunes"],
];

export default function mount(root) {
  const demo = root.querySelector(".ma-pull-to-refresh");
  if (!demo) return () => {};
  const scroller = demo.querySelector(".mpr-scroller");
  const list = demo.querySelector(".mpr-list");
  const ind = demo.querySelector(".mpr-indicator");
  const spin = demo.querySelector(".mpr-spin");
  const ring = demo.querySelector(".mpr-ring");
  const btn = demo.querySelector(".mpr-btn");
  const live = demo.querySelector(".mpr-live");
  const stateEl = demo.querySelector(".mpr-state");
  const distEl = demo.querySelector(".mpr-dist");
  let lastDist = -1;
  const threshold = parseFloat(demo.dataset.threshold || 72);
  const duration = parseFloat(demo.dataset.duration || 1100);
  const HOLD = 52;
  let y = 0, state = "idle", n = 0;
  const timers = new Set(), anims = new Set();
  const resist = (d) => (reduced() ? Math.min(d * 0.5, threshold + 10) : (d * 0.55) / (1 + d / 520));

  const render = () => {
    scroller.style.transform = y ? `translate3d(0, ${y}px, 0)` : "";
    const p = clamp(y / threshold, 0, 1);
    ind.style.opacity = clamp(y / 30, 0, 1);
    ind.style.transform = `translate(-50%, ${-48 + Math.min(y, HOLD + 10) * 0.75}px) scale(${0.6 + p * 0.4})`;
    const d = Math.round(y);
    if (distEl && d !== lastDist) { lastDist = d; distEl.firstChild.nodeValue = String(d); }
    if (state !== "loading") { ring.style.strokeDashoffset = 100 - p * 85; spin.style.transform = `rotate(${y * 2.4}deg)`; }
  };
  const sp = spring(0, { ...springs.snappy, damping: 30, onUpdate: (v) => { y = v; render(); } });
  const setState = (s) => { state = s; demo.dataset.state = s; if (stateEl) stateEl.textContent = s.toUpperCase(); };

  const load = () => {
    setState("loading"); spin.style.transform = ""; sp.set(HOLD);
    const t = setTimeout(() => {
      timers.delete(t);
      const [name, text, img] = NEW[n++ % NEW.length];
      const li = document.createElement("li");
      li.className = "mpr-item is-new";
      li.innerHTML = `<img class="mpr-thumb" src="${new URL(`../../assets/img/${img}-sm.webp`, import.meta.url).href}" width="44" height="44" alt="" decoding="async"><div><div class="mpr-row"><strong></strong><time>now</time></div><p></p></div>`;
      li.querySelector("strong").textContent = name; li.querySelector("p").textContent = text;
      list.querySelectorAll(".is-new").forEach((el) => el.classList.remove("is-new"));
      list.prepend(li);
      live.textContent = `New note: ${name}`;
      setState("done"); sp.set(0);
      if (!reduced()) {
        const hgt = li.offsetHeight;
        const a = li.animate([{ height: "0px", opacity: 0, transform: "translateY(-12px) scale(.98)", paddingTop: "0px", paddingBottom: "0px" }, { height: hgt + "px", opacity: 1, transform: "none" }], { duration: 520, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
        anims.add(a); a.onfinish = () => anims.delete(a);
      }
      const t2 = setTimeout(() => { timers.delete(t2); setState("idle"); }, 400); timers.add(t2);
    }, duration);
    timers.add(t);
  };
  const release = () => { if (state !== "pulling") return; scroller.classList.remove("is-drag"); if (y >= threshold) load(); else { setState("idle"); sp.set(0); } };

  // --- pointer (mouse / pen) drag ---
  let pd = null;
  const pdown = (e) => {
    if (e.pointerType === "touch" || e.button > 0 || state === "loading" || scroller.scrollTop > 0) return;
    pd = { id: e.pointerId, y0: e.clientY, started: false };
  };
  const pmove = (e) => {
    if (!pd || e.pointerId !== pd.id) return;
    const d = e.clientY - pd.y0;
    if (!pd.started) { if (d < 6) { if (d < -6) pd = null; return; } pd.started = true; scroller.setPointerCapture(e.pointerId); scroller.classList.add("is-drag"); sp.stop(); setState("pulling"); }
    y = resist(Math.max(0, d)); sp.jump(y);
  };
  const pup = (e) => { if (!pd || e.pointerId !== pd.id) return; const s = pd.started; pd = null; if (s) release(); };

  // --- touch (needs non-passive move to cancel native overscroll) ---
  let td = null;
  const tstart = (e) => { if (state === "loading" || scroller.scrollTop > 0 || e.touches.length > 1) { td = null; return; } td = { y0: e.touches[0].clientY, started: false }; };
  const tmove = (e) => {
    if (!td) return;
    const d = e.touches[0].clientY - td.y0;
    if (!td.started) { if (d <= 4 || scroller.scrollTop > 0) { if (d < 0) td = null; return; } td.started = true; sp.stop(); setState("pulling"); }
    e.preventDefault();
    y = resist(Math.max(0, d)); sp.jump(y);
  };
  const tend = () => { if (td?.started) release(); td = null; };

  // --- trackpad / wheel overscroll at the top ---
  let wheelAcc = 0, wheelT = 0;
  const wheel = (e) => {
    if (state === "loading") return;
    if (scroller.scrollTop > 0 || (e.deltaY > 0 && state !== "pulling")) return;
    e.preventDefault();
    if (state !== "pulling") { setState("pulling"); wheelAcc = 0; sp.stop(); }
    wheelAcc = Math.max(0, wheelAcc - e.deltaY * 0.6);
    y = resist(wheelAcc); sp.jump(y);
    clearTimeout(wheelT); timers.delete(wheelT);
    wheelT = setTimeout(() => { timers.delete(wheelT); release(); }, 160); timers.add(wheelT);
  };
  const click = () => { if (state === "idle" || state === "done") { scroller.scrollTo({ top: 0 }); load(); } };

  const evs = [["pointerdown", pdown], ["pointermove", pmove], ["pointerup", pup], ["pointercancel", pup], ["touchstart", tstart, { passive: true }], ["touchmove", tmove, { passive: false }], ["touchend", tend], ["touchcancel", tend], ["wheel", wheel, { passive: false }]];
  evs.forEach(([t, f, o]) => scroller.addEventListener(t, f, o));
  btn.addEventListener("click", click);
  setState("idle"); render();

  return () => {
    evs.forEach(([t, f, o]) => scroller.removeEventListener(t, f, o));
    btn.removeEventListener("click", click);
    timers.forEach(clearTimeout); anims.forEach((a) => a.cancel()); sp.stop();
    scroller.style.transform = ""; ind.style.cssText = ""; spin.style.transform = ""; ring.style.strokeDashoffset = "";
    delete demo.dataset.state; if (stateEl) stateEl.textContent = "IDLE"; if (distEl) distEl.firstChild.nodeValue = "0";
  };
}
