import { clamp, reduced } from "../../js/core.js";

const STEPS = ["Curator", "Cover", "City", "Review"];

export default function mount(root) {
  const el = root.querySelector(".ma-stepper");
  if (!el) return () => {};
  const offs = [], timers = new Set();
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  // keep demo "#" links local
  on(el, "click", (e) => { if (e.target.closest('a[href="#"]')) e.preventDefault(); });

  // --- wizard -------------------------------------------------------------
  const steps = [...el.querySelectorAll(".mst-step")];
  const panes = [...el.querySelectorAll(".mst-pane")];
  const viewport = el.querySelector("[data-mst-viewport]");
  const fill = el.querySelector(".mst-fill");
  const back = el.querySelector("[data-mst-back]");
  const next = el.querySelector("[data-mst-next]");
  const count = el.querySelector("[data-mst-count]");
  const crumb = el.querySelector("[data-mst-crumb]");
  const live = el.querySelector("[data-mst-live]");
  const review = el.querySelector("[data-mst-review]");
  let cur = 0;

  const fillReview = () => {
    const [name, email] = [...el.querySelectorAll(".mst-field input")].map((i) => i.value || "—");
    const color = el.querySelector('input[name="mst-c"]:checked');
    const region = el.querySelector('input[name="mst-r"]:checked')?.value || "—";
    const cname = color?.parentElement.querySelector("b")?.textContent || "—";
    review.innerHTML = "";
    [["Owner", name], ["Email", email], ["Cover", cname], ["Opens in", region]].forEach(([k, v]) => {
      const dt = document.createElement("dt"); dt.textContent = k;
      const dd = document.createElement("dd");
      if (k === "Cover" && color) { const i = document.createElement("i"); i.style.backgroundImage = `url(/assets/img/${color.value}-sm.webp)`; dd.append(i); }
      dd.append(document.createTextNode(v));
      review.append(dt, dd);
    });
  };

  const paint = () => {
    const done = cur >= STEPS.length;
    steps.forEach((s, i) => {
      const state = done || i < cur ? "complete" : i === cur ? "current" : "upcoming";
      s.dataset.state = state;
      const btn = s.querySelector("button");
      btn.disabled = state === "upcoming" || done;
      if (state === "current") btn.setAttribute("aria-current", "step"); else btn.removeAttribute("aria-current");
      s.querySelector(".mst-state").textContent = state === "complete" ? ", completed" : state === "current" ? ", current step" : ", not started";
    });
    fill.style.setProperty("--f", (Math.min(cur, STEPS.length - 1) / (STEPS.length - 1)).toFixed(3));
    back.disabled = cur === 0 || done;
    next.textContent = done ? "Start over" : cur === STEPS.length - 1 ? "Create project" : "Continue";
    count.textContent = done ? "Done" : `${cur + 1} / ${STEPS.length}`;
    const label = done ? "Created" : STEPS[cur];
    crumb.textContent = `New exhibition · ${label}`;
    if (!reduced()) { crumb.classList.remove("is-swap"); void crumb.offsetWidth; crumb.classList.add("is-swap"); }
  };

  const go = (to) => {
    if (to === cur) return;
    const dir = to > cur ? 1 : -1;
    const from = panes[cur];
    const into = panes[to];
    if (to === STEPS.length - 1) fillReview();
    const h0 = viewport.offsetHeight;
    // outgoing: lift out of flow and animate away
    panes.forEach((p) => p.classList.remove("is-in", "is-out"));
    if (!reduced()) {
      from.style.setProperty("--dir", dir);
      from.classList.add("is-out");
      later(() => { from.hidden = true; from.classList.remove("is-out"); }, 270);
    } else from.hidden = true;
    into.hidden = false;
    into.style.setProperty("--dir", dir);
    if (!reduced()) into.classList.add("is-in");
    // animate viewport height between panes
    if (!reduced()) {
      const h1 = into.offsetHeight;
      viewport.style.height = `${h0}px`; void viewport.offsetHeight;
      viewport.style.height = `${h1}px`;
      later(() => (viewport.style.height = ""), 480);
    }
    cur = to;
    paint();
    live.textContent = cur >= STEPS.length ? "Project created" : `Step ${cur + 1} of ${STEPS.length}: ${STEPS[cur]}`;
    if (document.activeElement === back && back.disabled) next.focus();
  };

  on(next, "click", () => go(cur >= STEPS.length ? 0 : cur + 1));
  on(back, "click", () => go(Math.max(0, cur - 1)));
  steps.forEach((s, i) => on(s.querySelector("button"), "click", () => { if (i < cur) go(i); }));
  paint();
  crumb.classList.remove("is-swap");

  // --- scroll progress ------------------------------------------------------
  const scroller = el.querySelector("[data-mst-scroller]");
  const bar = el.querySelector("[data-mst-progress]");
  const pct = el.querySelector("[data-mst-pct]");
  let raf = 0;
  const update = () => {
    raf = 0;
    const max = scroller.scrollHeight - scroller.clientHeight;
    const p = max > 0 ? clamp(scroller.scrollTop / max, 0, 1) : 1;
    bar.style.setProperty("--sp", p.toFixed(4));
    const v = Math.round(p * 100);
    bar.setAttribute("aria-valuenow", v);
    pct.textContent = `${v}%`;
  };
  on(scroller, "scroll", () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  update();

  return () => { offs.forEach((f) => f()); timers.forEach(clearTimeout); cancelAnimationFrame(raf); };
}
