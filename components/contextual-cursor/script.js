import { loopWhileVisible, reduced, finePointer } from "../../js/core.js";

export default function mount(root) {
  const host = root.querySelector(".ma-contextual-cursor");
  if (!host) return () => {};
  const cursor = host.querySelector(".cc-cursor"), text = host.querySelector("[data-cc-text]");
  const strip = host.querySelector(".cc-strip");
  const follow = parseFloat(host.dataset.follow) || 22;
  const calm = reduced(), fine = finePointer();
  let x = -100, y = -100, tx = -100, ty = -100, type = "none", last = 0;
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const setType = (t, el) => {
    if (t === type) return;
    type = t; cursor.dataset.type = t;
    if (t === "view" && text) text.textContent = (el && el.dataset.cursorLabel) || "View";
  };
  const local = (cx, cy) => { const r = host.getBoundingClientRect(); return [cx - r.left, cy - r.top]; };
  const center = (el) => { const r = el.getBoundingClientRect(), h = host.getBoundingClientRect(); return [r.left - h.left + r.width / 2, r.top - h.top + r.height / 2]; };

  // links in the demo are placeholders
  on(host, "click", (e) => { const a = e.target.closest('a[href="#"]'); if (a) e.preventDefault(); });

  if (fine) {
    on(host, "pointermove", (e) => {
      if (e.pointerType === "touch") return;
      [tx, ty] = local(e.clientX, e.clientY);
      if (!host.classList.contains("is-active")) { x = tx; y = ty; host.classList.add("is-active"); cursor.classList.add("is-on"); }
      const t = e.target.closest("[data-cursor]");
      setType(t && host.contains(t) ? t.dataset.cursor : "none", t);
      if (drag) { strip.scrollLeft = drag.left - (e.clientX - drag.x); }
    });
    on(host, "pointerleave", () => { host.classList.remove("is-active"); cursor.classList.remove("is-on"); setType("none"); drag = null; });
    // mouse drag-to-scroll on the strip
    let drag = null;
    on(host, "pointerdown", (e) => {
      if (e.pointerType === "touch") return;
      cursor.classList.add("is-down");
      if (strip && strip.contains(e.target)) { drag = { x: e.clientX, left: strip.scrollLeft }; e.preventDefault(); }
    });
    on(window, "pointerup", () => { cursor.classList.remove("is-down"); drag = null; });
  } else {
    // touch: an auto-playing ghost cursor tours the tagged elements
    cursor.classList.add("is-on", "is-ghost");
    const targets = () => [...host.querySelectorAll("[data-cursor]")];
    const order = [0, 2, 3, 1]; // card, video, strip, card
    let step = 0, phase = "move", timer = 0;
    const waypoint = () => { const list = targets(); const el = list[order[step % order.length]] || list[0]; return el ? { el, p: center(el) } : null; };
    let wp = waypoint();
    if (wp) { [x, y] = [wp.p[0] - 60, wp.p[1] + 70]; }
    if (calm && wp) { [x, y] = wp.p; setType(wp.el.dataset.cursor, wp.el); cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`; }
    if (!calm) {
      const stopGhost = loopWhileVisible(host, (t) => {
        const dt = Math.min(0.05, t - last || 0.016); last = t;
        wp = wp && host.contains(wp.el) ? wp : waypoint();
        if (!wp) return;
        const [cx, cy] = center(wp.el);
        timer += dt;
        if (phase === "move") {
          tx = cx; ty = cy;
          const k = 1 - Math.exp(-dt * 3.4);
          x += (tx - x) * k; y += (ty - y) * k;
          if (Math.hypot(tx - x, ty - y) < 40) setType(wp.el.dataset.cursor, wp.el);
          if (Math.hypot(tx - x, ty - y) < 3 || timer > 2.2) { phase = "dwell"; timer = 0; }
        } else {
          if (wp.el.dataset.cursor === "drag") {
            const s = Math.sin(timer * 2.6);
            x = cx + s * 46; cursor.classList.toggle("is-down", timer > 0.2 && timer < 1.5);
          }
          if (timer > 1.6) {
            cursor.classList.remove("is-down"); setType("none");
            step++; wp = waypoint(); phase = "move"; timer = 0;
          }
        }
        cursor.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      });
      offs.push(stopGhost);
    }
    return () => { offs.forEach((f) => f()); cursor.classList.remove("is-on", "is-ghost", "is-down"); cursor.style.transform = ""; };
  }

  const stop = loopWhileVisible(host, (t) => {
    const dt = Math.min(0.05, t - last || 0.016); last = t;
    const k = calm ? 1 : 1 - Math.exp(-dt * follow);
    x += (tx - x) * k; y += (ty - y) * k;
    cursor.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  });
  return () => {
    stop(); offs.forEach((f) => f());
    host.classList.remove("is-active"); cursor.classList.remove("is-on", "is-down"); cursor.style.transform = "";
  };
}
