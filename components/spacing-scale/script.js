// Spacing ruler: hover / focus / tap a token to preview it as padding and gap.
export default function mount(root) {
  const el = root.querySelector(".ma-spacing-scale");
  if (!el) return () => {};
  const list = el.querySelector(".mss-list");
  const rows = [...el.querySelectorAll(".mss-row")];
  const token = el.querySelector(".mss-token");
  const px = el.querySelector(".mss-value-px");
  const units = el.querySelector(".mss-value span");
  let current = rows.find((r) => r.classList.contains("is-active")) || rows[4];

  rows.forEach((r) => r.setAttribute("tabindex", r === current ? "0" : "-1"));

  const select = (row, focus = false) => {
    if (!row) return;
    current = row;
    rows.forEach((r) => {
      const on = r === row;
      r.classList.toggle("is-active", on);
      r.setAttribute("aria-selected", String(on));
      r.setAttribute("tabindex", on ? "0" : "-1");
    });
    list.setAttribute("aria-activedescendant", row.id);
    const t = row.dataset.t, v = +row.dataset.px;
    el.style.setProperty("--ma-spacing-scale-active", `var(--ma-space-${t})`);
    token.textContent = `--ma-space-${t}`;
    px.textContent = `${v}px`;
    units.textContent = ` · ${v / 4} × 4px grid unit${v === 4 ? "" : "s"}`;
    if (focus) row.focus();
  };

  const onOver = (e) => { const r = e.target.closest(".mss-row"); if (r && r !== current) select(r); };
  const onClick = (e) => select(e.target.closest(".mss-row"));
  const onKey = (e) => {
    const i = rows.indexOf(current);
    const map = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (e.key in map) { e.preventDefault(); select(rows[Math.max(0, Math.min(rows.length - 1, i + map[e.key]))], true); }
    else if (e.key === "Home") { e.preventDefault(); select(rows[0], true); }
    else if (e.key === "End") { e.preventDefault(); select(rows[rows.length - 1], true); }
  };
  // magnify the ruler so 128px (space-32) spans the available track
  const track = el.querySelector(".mss-scale");
  const fit = () => { const w = track.getBoundingClientRect().width; if (w > 0) el.style.setProperty("--k", (Math.max(0.6, (w - 14) / 128)).toFixed(3)); };
  const ro = new ResizeObserver(fit);
  ro.observe(track);
  fit();

  list.addEventListener("pointerover", onOver);
  list.addEventListener("click", onClick);
  list.addEventListener("keydown", onKey);
  select(current);

  return () => {
    ro.disconnect();
    list.removeEventListener("pointerover", onOver);
    list.removeEventListener("click", onClick);
    list.removeEventListener("keydown", onKey);
  };
}
