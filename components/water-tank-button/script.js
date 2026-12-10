import { clamp, reduced } from "../../js/core.js";

// Water-tank Button — the button sits on the floor of a shallow tank and you reach through the water to press it.
// The surface is a 2D height field solved with the discrete wave equation (u' = 2u − u_prev + c²∇²u, damped) with
// reflecting walls, so rings bounce off the glass and interfere. The floor (tiles, the button, its label) is drawn
// through the surface by refraction: every cell of the floor image is displaced by the local slope (Snell, small
// angle), and a specular layer is lit from the normals. Pressing drops a deep impulse and sinks the button; trailing a
// finger leaves a wake; arrow keys tip the tank so the whole body sloshes in its lowest standing mode.

export default function mount(root) {
  const host = root.querySelector(".ma-water-tank-button");
  if (!host) return () => {};
  const tank = host.querySelector("[data-wt-tank]"), cv = host.querySelector("[data-wt-canvas]"), btn = host.querySelector("[data-wt-btn]");
  const btnLabel = host.querySelector("[data-wt-btn-label]"), readout = host.querySelector("[data-wt-readout]"), live = host.querySelector("[data-wt-live]");
  const g = cv.getContext("2d");
  const RM = reduced();
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const floor = document.createElement("canvas"), fl = floor.getContext("2d");
  const spec = document.createElement("canvas"), sp = spec.getContext("2d");
  const offs = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let W = 600, H = 250, dpr = 1, GX = 120, GY = 50, cell = 5;
  let u = new Float32Array(1), up = new Float32Array(1), un = new Float32Array(1), simg = null;
  let sub = false, press = 0, pv = 0, raf = 0, last = 0, acc = 0, visible = true, lastPtr = null, count = 2410;
  const bt = { x: 0, y: 0, w: 220, h: 64 };

  const paintFloor = () => {
    floor.width = Math.round(W * dpr); floor.height = Math.round(H * dpr);
    const x = fl; x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.fillStyle = "#e8ebe6"; x.fillRect(0, 0, W, H);
    const t = Math.max(26, Math.min(W, H) / 7);
    x.strokeStyle = "rgba(23,23,20,.13)"; x.lineWidth = 1;
    for (let i = t / 2; i < W; i += t) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
    for (let j = t / 2; j < H; j += t) { x.beginPath(); x.moveTo(0, j); x.lineTo(W, j); x.stroke(); }
    // lane line + depth marking, mono, like a pool
    x.fillStyle = "rgba(23,23,20,.16)"; x.fillRect(W * 0.06, H - t * 0.75, W * 0.88, 3);
    x.font = `500 ${Math.round(clamp(t * 0.22, 10, 12))}px "Geist Mono", monospace`; x.fillStyle = "rgba(23,23,20,.42)"; x.textBaseline = "top";
    x.fillText("DEPTH 0.4 M", W * 0.06, t * 0.55); x.textAlign = "right"; x.fillText(`${count.toLocaleString("en")} READERS`, W * 0.94, t * 0.55); x.textAlign = "left";
    // the button on the floor, sinking with the press
    const k = 1 - press * 0.05, bw = bt.w * k, bh = bt.h * k, bx = W / 2 - bw / 2, by = H / 2 - bh / 2 + press * 3;
    x.fillStyle = `rgba(23,23,20,${0.28 - press * 0.15})`; x.beginPath(); x.roundRect(bx + 2, by + 8 - press * 5, bw, bh, bh / 2); x.fill();
    x.fillStyle = sub ? "#171714" : "#d0ff41"; x.beginPath(); x.roundRect(bx, by, bw, bh, bh / 2); x.fill();
    x.fillStyle = "rgba(255,255,255,.35)"; x.fillRect(bx + bh / 2, by + 2, bw - bh, 1.5);
    x.fillStyle = sub ? "#d0ff41" : "#171714"; x.textAlign = "center"; x.textBaseline = "middle";
    x.font = `600 ${Math.round(bh * 0.3)}px "Inter Variable", Inter, system-ui, sans-serif`; x.fillText(sub ? "Subscribed ✓" : "Subscribe →", W / 2, by + bh / 2 + 1);
    x.textAlign = "left";
  };
  const resize = () => {
    const r = tank.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cell = small || W < 520 ? 6 : 5; GX = Math.ceil(W / cell) + 1; GY = Math.ceil(H / cell) + 1;
    u = new Float32Array(GX * GY); up = new Float32Array(GX * GY); un = new Float32Array(GX * GY);
    spec.width = GX; spec.height = GY; simg = sp.createImageData(GX, GY);
    bt.w = clamp(W * 0.36, 170, 250); bt.h = clamp(bt.w * 0.29, 50, 68);
    btn.style.width = bt.w + "px"; btn.style.height = bt.h + "px"; btn.style.margin = `${-bt.h / 2}px 0 0 ${-bt.w / 2}px`;
    paintFloor(); render();
  };

  /* ---------- waves ---------- */
  const drop = (cx, cy, r, amp) => {
    const gx = cx / cell, gy = cy / cell, R = r / cell;
    for (let y = Math.max(1, (gy - R) | 0); y < Math.min(GY - 1, gy + R + 1); y++) for (let x = Math.max(1, (gx - R) | 0); x < Math.min(GX - 1, gx + R + 1); x++) {
      const d = Math.hypot(x - gx, y - gy) / R; if (d < 1) u[y * GX + x] += amp * clamp(W / 820, 0.3, 1) * (0.5 + 0.5 * Math.cos(Math.PI * d));
    }
  };
  let tilt = 0;
  const step = () => {
    const c2 = 0.42, damp = 0.993;
    let e = 0;
    for (let y = 1; y < GY - 1; y++) for (let x = 1; x < GX - 1; x++) {
      const i = y * GX + x;
      const lap = u[i - 1] + u[i + 1] + u[i - GX] + u[i + GX] - 4 * u[i];
      let v = (2 * u[i] - up[i] + c2 * lap) * damp;
      v += tilt * (x - GX / 2) / GX * 0.6;     // tipping the tank: a uniform horizontal acceleration
      un[i] = v; e += Math.abs(v);
    }
    // reflecting walls (Neumann): copy the neighbour
    for (let x = 0; x < GX; x++) { un[x] = un[x + GX]; un[(GY - 1) * GX + x] = un[(GY - 2) * GX + x]; }
    for (let y = 0; y < GY; y++) { un[y * GX] = un[y * GX + 1]; un[y * GX + GX - 1] = un[y * GX + GX - 2]; }
    const t = up; up = u; u = un; un = t;
    tilt *= 0.9;
    return e / (GX * GY);
  };

  /* ---------- render ---------- */
  const render = () => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    const Q = cell * dpr, depth = 30;
    // refraction: draw the floor cell by cell, each sampled from where the bent ray lands
    for (let y = 0; y < GY - 1; y++) for (let x = 0; x < GX - 1; x++) {
      const i = y * GX + x;
      const sx = (u[i + 1] - u[i]) * depth, sy = (u[i + GX] - u[i]) * depth;
      const dx = x * Q, dy = y * Q;
      g.drawImage(floor, clamp(dx + sx * dpr, 0, floor.width - Q - 1), clamp(dy + sy * dpr, 0, floor.height - Q - 1), Q + 1, Q + 1, dx, dy, Q + 1, Q + 1);
    }
    // a cool water tint, deeper in the troughs
    g.fillStyle = "rgba(150,186,190,.16)"; g.fillRect(0, 0, cv.width, cv.height);
    // specular + caustic-ish shading from the normals
    const px = simg.data;
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) {
      const i = y * GX + x, k = i * 4;
      const nx = (u[Math.min(i + 1, u.length - 1)] - u[Math.max(i - 1, 0)]), ny = ((y < GY - 1 ? u[i + GX] : u[i]) - (y > 0 ? u[i - GX] : u[i]));
      const l = -(nx * 0.6 + ny * 0.8) * 6;
      if (l > 0) { px[k] = 255; px[k + 1] = 255; px[k + 2] = 250; px[k + 3] = clamp(l * l * 120, 0, 120); }
      else { px[k] = 20; px[k + 1] = 40; px[k + 2] = 48; px[k + 3] = clamp(-l * 60, 0, 70); }
    }
    sp.putImageData(simg, 0, 0);
    g.imageSmoothingEnabled = true; g.drawImage(spec, 0, 0, GX * Q, GY * Q);
  };

  /* ---------- loop ---------- */
  let calm = 0;
  const tick = (now) => {
    raf = 0; if (!visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; acc += dt;
    let e = 0, n = 0; while (acc >= 1 / 60 && n++ < 3) { e = step(); acc -= 1 / 60; }
    // the button's own spring: pressed down, comes back up slowly through the water
    pv += (-(press - (held ? 1 : 0)) * 90 - pv * 11) * dt; press = clamp(press + pv * dt, 0, 1.1);
    paintFloor(); render();
    readout.textContent = e > 0.002 ? `surface · ${e > 0.02 ? "sloshing" : "rippling"} · ${(e * 120).toFixed(1)} mm` : "surface · still";
    calm = e < 0.0012 && Math.abs(pv) < 0.01 && !held ? calm + 1 : 0;
    if (calm < 20) raf = requestAnimationFrame(tick); else { u.fill(0); up.fill(0); render(); readout.textContent = "surface · still"; last = 0; }
  };
  const kick = () => { if (RM) { paintFloor(); render(); return; } calm = 0; if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  /* ---------- input ---------- */
  let held = false;
  const local = (e) => { const r = tank.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  on(tank, "pointermove", (e) => {
    if (RM) return;
    const p = local(e);
    if (lastPtr && (e.pointerType === "mouse" || e.buttons)) {
      const d = Math.hypot(p.x - lastPtr.x, p.y - lastPtr.y);
      if (d > 2) { const n = Math.ceil(d / (cell * 2)); for (let s = 1; s <= n; s++) drop(lastPtr.x + ((p.x - lastPtr.x) * s) / n, lastPtr.y + ((p.y - lastPtr.y) * s) / n, cell * 2.2, clamp(d, 0, 40) * 0.006 * (e.buttons ? 2 : 1) / n); kick(); }
    }
    lastPtr = p;
  });
  on(tank, "pointerleave", () => { lastPtr = null; });
  on(tank, "pointerdown", (e) => {
    if (RM || e.target === btn) return;
    const p = local(e); drop(p.x, p.y, cell * 3.4, 0.8); kick();
  });
  on(btn, "pointerdown", () => { held = true; if (!RM) { drop(W / 2, H / 2, bt.h * 0.9, 1.0); kick(); } });
  const release = () => { if (held) { held = false; kick(); } };
  on(btn, "pointerup", release); on(btn, "pointercancel", release); on(btn, "pointerleave", release);
  on(btn, "keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); if (RM) return; tilt += (e.key === "ArrowRight" ? 1 : -1) * 0.05; kick(); live.textContent = "Sloshing."; }
  });
  on(btn, "click", (e) => {
    if (e.detail === 0 && !RM) { drop(W / 2, H / 2, bt.h * 0.9, 1.0); press = 1; kick(); }
    sub = !sub; count += sub ? 1 : -1;
    btn.setAttribute("aria-pressed", String(sub)); btnLabel.textContent = sub ? "Subscribed" : "Subscribe";
    live.textContent = sub ? `Subscribed. You're reader ${count.toLocaleString("en")}.` : "Unsubscribed.";
    if (!RM) { // the second ring: a ripple released when the button bottoms out
      setTimeout(() => { if (!dead) { drop(W / 2, H / 2, bt.h * 0.5, -0.5); kick(); } }, 140);
    }
    kick();
  });
  let dead = false;

  const ro = new ResizeObserver(resize); ro.observe(tank);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); else stop(); });
  io.observe(tank);
  on(document, "visibilitychange", () => { if (document.hidden) stop(); else kick(); });
  document.fonts?.ready?.then(() => { if (!dead) { paintFloor(); render(); } });
  resize();
  if (!RM) { drop(W * 0.2, H * 0.5, 40, 0.6); kick(); }

  return () => { dead = true; offs.forEach((f) => f()); ro.disconnect(); io.disconnect(); stop(); };
}
