import { reduced } from "../../js/core.js";

const SUGGESTIONS = [
  ["React", "framework", 250], ["Vue", "framework", 160], ["Svelte", "framework", 35], ["Next.js", "framework", 280], ["Astro", "framework", 310],
  ["TypeScript", "language", 235], ["Rust", "language", 45], ["Go", "language", 205], ["Python", "language", 95], ["Swift", "language", 25],
  ["Figma", "design", 330], ["Framer", "design", 290], ["Tailwind", "css", 195], ["GSAP", "motion", 140], ["Three.js", "3d", 265],
  ["WebGL", "3d", 175], ["Postgres", "data", 240], ["Redis", "data", 20], ["Docker", "ops", 220], ["Vercel", "ops", 300],
];
const MAX = 8;
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hueOf = (name) => { const s = SUGGESTIONS.find((x) => x[0].toLowerCase() === name.toLowerCase()); if (s) return s[2]; let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };

export default function mount(root) {
  const el = root.querySelector(".ma-tag-input");
  if (!el) return () => {};
  const field = el.querySelector("[data-mti-field]");
  const chipsEl = el.querySelector("[data-mti-chips]");
  const input = el.querySelector(".mti-input");
  const list = el.querySelector("[data-mti-list]");
  const live = el.querySelector("[data-mti-live]");
  const countEl = el.querySelector("[data-mti-count]");
  const offs = [], timers = new Set(), anims = new Set();
  const on = (t, ev, fn) => { t.addEventListener(ev, fn); offs.push(() => t.removeEventListener(ev, fn)); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const say = (m) => { live.textContent = ""; later(() => (live.textContent = m), 30); };

  let tags = [];
  let options = [], active = -1;

  const updateCount = () => {
    countEl.textContent = `${tags.length} / ${MAX}`;
    input.placeholder = tags.length >= MAX ? "Limit reached" : tags.length ? "Add more…" : "Add a tool…";
  };

  // FLIP siblings so they glide into place when a chip leaves or arrives
  const flip = (mutate) => {
    if (reduced()) { mutate(); return; }
    const items = [...chipsEl.children, input];
    const before = new Map(items.map((n) => [n, n.getBoundingClientRect()]));
    mutate();
    before.forEach((r, n) => {
      if (!n.isConnected) return;
      const r2 = n.getBoundingClientRect();
      const dx = r.left - r2.left, dy = r.top - r2.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      const a = n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
      anims.add(a); a.onfinish = a.oncancel = () => anims.delete(a);
    });
  };

  const makeChip = (name, animate) => {
    const li = document.createElement("li");
    li.className = "mti-chip" + (animate && !reduced() ? " is-new" : "");
    li.style.setProperty("--c", `oklch(0.72 0.15 ${hueOf(name)})`);
    li.dataset.tag = name;
    li.innerHTML = `<span>${esc(name)}</span><button class="mti-x" type="button" aria-label="Remove ${esc(name)}"><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>`;
    li.querySelector(".mti-x").addEventListener("click", (e) => { e.stopPropagation(); remove(name, true); });
    if (animate) li.addEventListener("animationend", () => li.classList.remove("is-new"), { once: true });
    return li;
  };

  const add = (raw) => {
    const name = raw.trim().replace(/,+$/, "").trim().slice(0, 24);
    if (!name) return false;
    const dupe = tags.find((t) => t.toLowerCase() === name.toLowerCase());
    if (dupe) {
      const c = chipsEl.querySelector(`[data-tag="${CSS.escape(dupe)}"]`);
      if (c) { c.classList.remove("is-dupe"); void c.offsetWidth; c.classList.add("is-dupe"); }
      say(`${dupe} is already added`);
      return false;
    }
    if (tags.length >= MAX) { say(`Limit of ${MAX} tags reached`); return false; }
    const canonical = SUGGESTIONS.find((s) => s[0].toLowerCase() === name.toLowerCase())?.[0] || name;
    tags.push(canonical);
    flip(() => chipsEl.append(makeChip(canonical, true)));
    disarm();
    updateCount();
    say(`${canonical} added, ${tags.length} tags`);
    return true;
  };

  const remove = (name, refocus) => {
    const c = chipsEl.querySelector(`[data-tag="${CSS.escape(name)}"]`);
    tags = tags.filter((t) => t !== name);
    updateCount();
    say(`${name} removed`);
    if (refocus) input.focus();
    if (!c) return;
    c.classList.add("is-leaving");
    c.removeAttribute("data-tag");
    later(() => flip(() => c.remove()), reduced() ? 0 : 200);
    renderList();
  };

  const disarm = () => chipsEl.querySelectorAll(".is-armed").forEach((c) => c.classList.remove("is-armed"));

  // suggestions
  const renderList = () => {
    const q = input.value.trim().toLowerCase();
    const pool = SUGGESTIONS.filter((s) => !tags.some((t) => t.toLowerCase() === s[0].toLowerCase()));
    options = (q ? pool.filter((s) => s[0].toLowerCase().includes(q)) : pool).slice(0, 6).map((s) => ({ name: s[0], kind: s[1], hue: s[2] }));
    if (q && !SUGGESTIONS.some((s) => s[0].toLowerCase() === q) && !tags.some((t) => t.toLowerCase() === q)) options.push({ name: input.value.trim(), kind: "create", hue: hueOf(q) });
    active = options.length ? 0 : -1;
    list.innerHTML = options.length
      ? options.map((o, i) => {
          const label = o.kind === "create" ? `Create “<mark>${esc(o.name)}</mark>”` : highlight(o.name, q);
          return `<li class="mti-opt" role="option" id="mti-opt-${i}" aria-selected="${i === active}" data-i="${i}" style="--c:oklch(0.72 0.15 ${o.hue})"><i aria-hidden="true"></i><span>${label}</span><small>${o.kind === "create" ? "new" : o.kind}</small></li>`;
        }).join("")
      : `<li class="mti-empty" role="option" aria-disabled="true" aria-selected="false">No more suggestions</li>`;
    syncActive();
  };
  const highlight = (name, q) => {
    if (!q) return esc(name);
    const i = name.toLowerCase().indexOf(q);
    if (i < 0) return esc(name);
    return `${esc(name.slice(0, i))}<mark>${esc(name.slice(i, i + q.length))}</mark>${esc(name.slice(i + q.length))}`;
  };
  const syncActive = () => {
    list.querySelectorAll(".mti-opt").forEach((o, i) => o.setAttribute("aria-selected", String(i === active)));
    if (active >= 0) { input.setAttribute("aria-activedescendant", `mti-opt-${active}`); list.querySelector(`#mti-opt-${active}`)?.scrollIntoView({ block: "nearest" }); }
    else input.removeAttribute("aria-activedescendant");
  };
  const open = () => { if (tags.length >= MAX) return; renderList(); list.classList.add("is-open"); input.setAttribute("aria-expanded", "true"); };
  const close = () => { list.classList.remove("is-open"); input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); active = -1; };
  const isOpen = () => list.classList.contains("is-open");

  on(input, "focus", open);
  on(input, "input", () => {
    disarm();
    if (input.value.includes(",")) {
      const parts = input.value.split(",");
      const rest = parts.pop();
      parts.forEach((p) => add(p));
      input.value = rest;
    }
    open();
  });
  on(input, "keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!isOpen()) { open(); return; }
      if (!options.length) return;
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
      syncActive();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const pick = isOpen() && active >= 0 ? options[active].name : input.value;
      if (add(pick)) { input.value = ""; renderList(); }
    } else if (e.key === "Escape") {
      if (isOpen()) { e.preventDefault(); close(); }
    } else if (e.key === "Backspace" && !input.value && tags.length) {
      const last = chipsEl.querySelector(".mti-chip:not(.is-leaving):last-child") || [...chipsEl.querySelectorAll(".mti-chip:not(.is-leaving)")].pop();
      if (!last) return;
      if (last.classList.contains("is-armed")) remove(last.dataset.tag, false);
      else { disarm(); last.classList.add("is-armed"); say(`Press Backspace again to remove ${last.dataset.tag}`); }
    } else if (e.key === "Tab") close();
    else if (e.key !== "Shift") disarm();
  });
  on(input, "blur", () => { disarm(); });
  on(list, "pointerdown", (e) => e.preventDefault()); // keep focus in input
  on(list, "click", (e) => {
    const o = e.target.closest(".mti-opt");
    if (!o) return;
    if (add(options[+o.dataset.i].name)) { input.value = ""; renderList(); }
  });
  on(list, "pointermove", (e) => {
    const o = e.target.closest(".mti-opt");
    if (o && +o.dataset.i !== active) { active = +o.dataset.i; syncActive(); }
  });
  on(field, "pointerdown", (e) => { if (e.target === field) { e.preventDefault(); input.focus(); } });
  on(document, "pointerdown", (e) => { if (!field.contains(e.target)) close(); });

  // initial tags, staggered in
  ["React", "TypeScript", "Figma"].forEach((t, i) => {
    tags.push(t);
    const c = makeChip(t, true);
    if (!reduced()) c.style.animationDelay = `${120 + i * 70}ms`;
    chipsEl.append(c);
  });
  updateCount();

  return () => {
    offs.forEach((f) => f());
    timers.forEach(clearTimeout);
    anims.forEach((a) => a.cancel());
  };
}
