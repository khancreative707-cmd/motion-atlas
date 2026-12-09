const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
const r1 = (n) => Math.round(n * 10) / 10;

/** Orthogonal polyline with rounded corners. pts: [[x,y],...] */
export function roundedPath(pts, radius = 14) {
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1], [cx, cy] = pts[i], [nx, ny] = pts[i + 1];
    const inLen = Math.hypot(cx - px, cy - py), outLen = Math.hypot(nx - cx, ny - cy);
    const r = Math.min(radius, inLen / 2, outLen / 2);
    if (r < 0.5) { d += `L${r1(cx)} ${r1(cy)}`; continue; }
    const ax = cx - ((cx - px) / inLen) * r, ay = cy - ((cy - py) / inLen) * r;
    const bx = cx + ((nx - cx) / outLen) * r, by = cy + ((ny - cy) / outLen) * r;
    d += `L${r1(ax)} ${r1(ay)}Q${r1(cx)} ${r1(cy)} ${r1(bx)} ${r1(by)}`;
  }
  const last = pts[pts.length - 1];
  return d + `L${r1(last[0])} ${r1(last[1])}`;
}

export default function mount(root) {
  const host = root.querySelector(".ma-circuit-beams");
  if (!host) return () => {};
  const svg = host.querySelector(".cb-svg"), hub = host.querySelector("[data-hub]");
  const traces = host.querySelector(".cb-traces"), pads = host.querySelector(".cb-pads"), pulses = host.querySelector(".cb-pulses");
  const grad = host.querySelector("#ma-circuit-beams-grad");
  const nodes = [...host.querySelectorAll("[data-node]")];
  let lastKey = "";

  const build = () => {
    const hr = host.getBoundingClientRect();
    const W = hr.width, H = hr.height;
    const key = `${Math.round(W)}x${Math.round(H)}`;
    if (key === lastKey || !W || !H) return;
    lastKey = key;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    grad?.setAttribute("x2", W);
    traces.textContent = ""; pads.textContent = ""; pulses.textContent = "";
    const box = (n) => { const r = (n.querySelector(".cb-node-ico") || n).getBoundingClientRect(); return { x: r.left - hr.left, y: r.top - hr.top, w: r.width, h: r.height }; };
    const hb = box(hub);
    const hcx = hb.x + hb.w / 2;
    const sides = { L: [], R: [] };
    nodes.forEach((n) => { const b = box(n); (b.x + b.w / 2 < hcx ? sides.L : sides.R).push({ n, b }); });
    for (const side of ["L", "R"]) {
      const list = sides[side].sort((a, b) => a.b.y - b.b.y);
      list.forEach(({ n, b }, i) => {
        const spread = hb.h * 0.26;
        const portY = hb.y + hb.h / 2 + (list.length > 1 ? (i / (list.length - 1) - 0.5) * 2 * spread : 0);
        const sx = side === "L" ? b.x + b.w : b.x, sy = b.y + b.h / 2;
        const ex = side === "L" ? hb.x : hb.x + hb.w;
        // bend somewhere between node and hub, staggered so parallel traces don't overlap
        const t = [0.38, 0.55, 0.72][i % 3];
        const mx = sx + (ex - sx) * (side === "L" ? t : 1 - t);
        const pts = Math.abs(sy - portY) < 1.5 ? [[sx, sy], [ex, portY]] : [[sx, sy], [mx, sy], [mx, portY], [ex, portY]];
        const d = roundedPath(pts, 16);
        traces.append(el("path", { class: "cb-trace", d }));
        pads.append(el("circle", { class: "cb-pad", cx: r1(sx), cy: r1(sy), r: 3 }));
        pads.append(el("circle", { class: "cb-pad", cx: r1(ex), cy: r1(portY), r: 2.5 }));
        const flow = n.dataset.flow || "in";
        const dur = `${parseFloat(n.dataset.dur) || 3}s`;
        const delay = `${(-(i * 0.9 + (side === "R" ? 0.45 : 0)) % 3).toFixed(2)}s`;
        for (const cls of ["cb-tail", "cb-head cb-glow", "cb-head"]) {
          const p = el("path", { class: cls, d, pathLength: 1, "data-flow": flow });
          p.style.setProperty("--dur", dur);
          p.style.setProperty("--delay", delay);
          pulses.append(p);
        }
      });
    }
  };

  build();
  const ro = new ResizeObserver(() => build());
  ro.observe(host);
  return () => { ro.disconnect(); traces.textContent = ""; pads.textContent = ""; pulses.textContent = ""; };
}
