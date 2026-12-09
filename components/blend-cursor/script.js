import { loopWhileVisible, reduced, finePointer } from "../../js/core.js";

const SIZES = { lens: 150, image: 180, link: 64 };

export default function mount(root) {
  const host = root.querySelector(".ma-blend-cursor");
  if (!host) return () => {};
  const cursor = host.querySelector(".bc-cursor"), disc = host.querySelector(".bc-disc");
  const rest = parseFloat(host.dataset.size) || 22, follow = parseFloat(host.dataset.follow) || 16;
  const calm = reduced(), fine = finePointer();
  let x = 0, y = 0, tx = 0, ty = 0, last = 0, mode = "";
  const offs = [];
  const on = (el, ev, fn) => { el.addEventListener(ev, fn); offs.push(() => el.removeEventListener(ev, fn)); };
  const setMode = (m) => {
    if (m === mode) return; mode = m;
    const px = m === "lens" || m === "image" ? Math.min(SIZES[m], host.clientWidth * 0.34) : SIZES[m] || rest; // smaller lens on phones
    disc.style.setProperty("--s", (px / 180).toFixed(4));
  };
  const place = () => { cursor.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`; };
  const local = (cx, cy) => { const r = host.getBoundingClientRect(); return [cx - r.left, cy - r.top]; };
  setMode("rest");
  on(host, "click", (e) => { if (e.target.closest('a[href="#"]')) e.preventDefault(); });

  if (fine) {
    on(host, "pointermove", (e) => {
      if (e.pointerType === "touch") return;
      [tx, ty] = local(e.clientX, e.clientY);
      if (!host.classList.contains("is-active")) { x = tx; y = ty; host.classList.add("is-active"); cursor.classList.add("is-on"); }
      const t = e.target.closest("[data-blend]");
      setMode(t && host.contains(t) ? t.dataset.blend : "rest");
    });
    on(host, "pointerleave", () => { host.classList.remove("is-active"); cursor.classList.remove("is-on"); setMode("rest"); });
    const stop = loopWhileVisible(host, (t) => {
      const dt = Math.min(0.05, t - last || 0.016); last = t;
      const k = calm ? 1 : 1 - Math.exp(-dt * follow);
      x += (tx - x) * k; y += (ty - y) * k; place();
    });
    offs.push(stop);
  } else {
    // touch preview: a ghost lens drifts on a lissajous path over the type, ducking onto links now and then
    cursor.classList.add("is-on");
    const big = host.querySelector(".bc-big");
    const links = [...host.querySelectorAll('[data-blend="link"]')];
    const rel = (el) => { const r = el.getBoundingClientRect(), h = host.getBoundingClientRect(); return { x: r.left - h.left, y: r.top - h.top, w: r.width, h: r.height }; };
    if (calm) {
      const b = rel(big); x = b.x + b.w * 0.3; y = b.y + b.h * 0.5; setMode("lens"); place();
    } else {
      let hop = -1, hopUntil = 0, nextHop = 4;
      const stop = loopWhileVisible(host, (t) => {
        const dt = Math.min(0.05, t - last || 0.016); last = t;
        const b = rel(big);
        if (t > nextHop && hop < 0 && links.length) { hop = Math.floor(t) % links.length; hopUntil = t + 1.6; }
        if (hop >= 0 && t > hopUntil) { hop = -1; nextHop = t + 5; }
        if (hop >= 0) { const l = rel(links[hop]); tx = l.x + l.w / 2; ty = l.y + l.h / 2; }
        else { tx = b.x + b.w * (0.5 + 0.42 * Math.sin(t * 0.7)); ty = b.y + b.h * (0.5 + 0.38 * Math.sin(t * 1.13 + 0.6)); }
        const k = 1 - Math.exp(-dt * 3.2);
        x += (tx - x) * k; y += (ty - y) * k; place();
        const inside = x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;
        setMode(hop >= 0 && Math.hypot(tx - x, ty - y) < 30 ? "link" : inside ? "lens" : "rest");
      });
      offs.push(stop);
    }
  }
  return () => { offs.forEach((f) => f()); host.classList.remove("is-active"); cursor.classList.remove("is-on"); cursor.style.transform = ""; };
}
