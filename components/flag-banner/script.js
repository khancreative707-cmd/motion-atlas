import { clamp, reduced } from "../../js/core.js";

// Cloth Announcement Banner — a 3D verlet cloth on a rod.
// Particles carry x,y,z; structural (1 cell), shear (diagonal) and bend (2 cells) distance constraints, 5 relaxation
// passes, gravity and light air damping. Only every third top grommet is pinned, so the hem sags in scallops between pins.
// Wind is aerodynamic, not a push: each particle feels k·(n·w)·n through its own surface normal, so a cloth facing the
// wind billows while an edge-on one slips — that is what makes it ripple and twist instead of sliding. Gusts are episodes
// (sin² envelope), so between them the cloth settles and the loop sleeps. Rendered as a textured mesh in WebGL with a
// per-vertex Lambert shade and a flattened shadow pass; perspective is a simple z-divide.

const TEXT = "Atlas 2.0 is out", SUB = "READ THE NOTES  →";

export default function mount(root) {
  const host = root.querySelector(".ma-flag-banner");
  if (!host) return () => {};
  const q = (s) => host.querySelector(s);
  const card = q("[data-fb-card]"), cv = q("[data-fb-canvas]"), rod = q("[data-fb-rod]"), toggle = q("[data-fb-toggle]"), hit = q("[data-fb-hit]"), read = q("[data-fb-read]");
  const readout = q("[data-fb-readout]"), live = q("[data-fb-live]"), photo = q("[data-fb-photo]");
  if (photo) photo.src = new URL("../../assets/img/concrete-sm.webp", import.meta.url).href;
  const RM = reduced();
  const offs = [], timers = [];
  const on = (el, ev, fn, o) => { if (!el) return; el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };

  let gl = null;
  try { gl = cv.getContext("webgl", { premultipliedAlpha: true, antialias: true, alpha: true }); } catch (e) { gl = null; }
  const ctx2 = gl ? null : cv.getContext("2d");

  let W = 0, H = 0, dpr = 1, C = 24, R = 8, x0 = 0, bw = 0, bh = 0, rodY = 24, Np = 0;
  let P, Q, pinned, uv, shade, cons = [], idx = null;
  let raf = 0, last = 0, visible = true, dead = false, acc = 0, quiet = 0;
  let gust = null, gone = false, dismissT = -1, drop = 0, dropV = 0, breath = null, mode = "hang";

  // ---------- texture ----------
  const tex = document.createElement("canvas");
  const paintTex = () => {
    const narrow = W < 520;
    tex.width = narrow ? 512 : 1024; tex.height = narrow ? 256 : 256;
    const g = tex.getContext("2d"), tw = tex.width, th = tex.height;
    g.fillStyle = "#d0ff41"; g.fillRect(0, 0, tw, th);
    // weave
    g.globalAlpha = 0.035; g.fillStyle = "#171714";
    for (let y = 0; y < th; y += 3) g.fillRect(0, y, tw, 1);
    for (let x = 0; x < tw; x += 3) g.fillRect(x, 0, 1, th);
    g.globalAlpha = 1;
    // hem stitches
    g.strokeStyle = "rgba(23,23,20,.45)"; g.lineWidth = 2; g.setLineDash([8, 7]);
    g.strokeRect(14, 30, tw - 28, th - 44); g.setLineDash([]);
    // top hem band + grommets
    g.fillStyle = "rgba(23,23,20,.1)"; g.fillRect(0, 0, tw, 24);
    for (let c = 0; c < C; c++) if (isPin(c)) { const x = 6 + (c / (C - 1)) * (tw - 12); g.fillStyle = "#171714"; g.beginPath(); g.arc(x, 12, 7, 0, 7); g.fill(); g.fillStyle = "#d0ff41"; g.beginPath(); g.arc(x, 12, 3.2, 0, 7); g.fill(); }
    g.fillStyle = "#171714"; g.textBaseline = "alphabetic";
    if (narrow) {
      g.font = "italic 600 76px Fraunces, Georgia, serif"; g.textAlign = "left"; g.fillText("Atlas 2.0", 34, 132);
      g.font = "600 76px Fraunces, Georgia, serif"; g.fillText("is out.", 34, 204);
      g.font = "500 22px 'Geist Mono', ui-monospace, monospace"; g.textAlign = "right"; g.fillText("NOTES →", tw - 34, 204);
    } else {
      g.font = "600 104px Fraunces, Georgia, serif"; g.textAlign = "left";
      const t1 = "Atlas 2.0 ", w1 = g.measureText(t1).width; g.fillText(t1, 54, 168);
      g.font = "italic 500 104px Fraunces, Georgia, serif"; g.fillText("is out.", 54 + w1, 168);
      g.font = "500 24px 'Geist Mono', ui-monospace, monospace"; g.textAlign = "right"; g.fillText(SUB, tw - 54, 214);
      g.textAlign = "left"; g.fillText("10.12.26", 56, 214);
    }
    if (gl && glTex) { gl.bindTexture(gl.TEXTURE_2D, glTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tex); }
  };
  const isPin = (c) => c % 3 === 0 || c === C - 1;

  // ---------- GL ----------
  let prog, glTex, bPos, bUv, bSh, bIdx, uRes, uMode, uOff;
  if (gl) {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, `attribute vec3 p; attribute vec2 t; attribute float s; uniform vec2 res; uniform mediump float mode; uniform vec2 off; varying vec2 vt; varying float vs;
      void main(){ vec3 q = p; if (mode > .5) { q.z = 0.0; q.xy += off; } float k = 1100.0 / (1100.0 - q.z); vec2 c = vec2(res.x * .5, res.y * .2); vec2 r = c + (q.xy - c) * k;
        gl_Position = vec4(r.x / res.x * 2.0 - 1.0, 1.0 - r.y / res.y * 2.0, 0.0, 1.0); vt = t; vs = s; }`));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `precision mediump float; uniform sampler2D tx; uniform float mode; varying vec2 vt; varying float vs;
      void main(){ if (mode > .5) { gl_FragColor = vec4(0.0, 0.0, 0.0, .16); return; } vec4 c = texture2D(tx, vt); gl_FragColor = vec4(c.rgb * vs, c.a); }`));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) gl = null;
  }
  if (gl) {
    gl.useProgram(prog);
    bPos = gl.createBuffer(); bUv = gl.createBuffer(); bSh = gl.createBuffer(); bIdx = gl.createBuffer();
    uRes = gl.getUniformLocation(prog, "res"); uMode = gl.getUniformLocation(prog, "mode"); uOff = gl.getUniformLocation(prog, "off");
    glTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, glTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  // ---------- cloth ----------
  const id = (c, r) => r * C + c;
  const build = () => {
    C = W < 520 ? 16 : 24; R = W < 520 ? 7 : 8; Np = C * R;
    const pad = parseFloat(getComputedStyle(card).paddingLeft) || 24;
    x0 = pad; bw = W - pad * 2; bh = bw / (W < 520 ? 2.3 : 4.3); rodY = 24;
    host.style.setProperty("--fb-top", `${Math.round(rodY + bh + 22)}px`);
    P = new Float32Array(Np * 3); Q = new Float32Array(Np * 3); pinned = new Uint8Array(Np); uv = new Float32Array(Np * 2); shade = new Float32Array(Np);
    const sx = bw / (C - 1), sy = bh / (R - 1);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const i = id(c, r); P[i * 3] = Q[i * 3] = x0 + c * sx; P[i * 3 + 1] = Q[i * 3 + 1] = rodY + r * sy; P[i * 3 + 2] = Q[i * 3 + 2] = 0;
      uv[i * 2] = c / (C - 1); uv[i * 2 + 1] = r / (R - 1); shade[i] = 1;
      if (r === 0 && isPin(c)) pinned[i] = 1;
    }
    cons = [];
    const add = (a, b, k) => cons.push(a, b, Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1]), k);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      if (c < C - 1) add(id(c, r), id(c + 1, r), 1); if (r < R - 1) add(id(c, r), id(c, r + 1), 1);
      if (c < C - 1 && r < R - 1) { add(id(c, r), id(c + 1, r + 1), 0.6); add(id(c + 1, r), id(c, r + 1), 0.6); }
      if (c < C - 2) add(id(c, r), id(c + 2, r), 0.25); if (r < R - 2) add(id(c, r), id(c, r + 2), 0.25);
    }
    cons = new Float32Array(cons);
    const ind = []; for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) { const a = id(c, r), b = id(c + 1, r), d = id(c, r + 1), e = id(c + 1, r + 1); ind.push(a, b, d, b, e, d); }
    idx = new Uint16Array(ind);
    if (gl) { gl.bindBuffer(gl.ARRAY_BUFFER, bUv); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); }
    // let it sag into its scallops before first paint
    for (let i = 0; i < 160; i++) step(1 / 60, true);
    for (let i = 0; i < Np * 3; i++) Q[i] = P[i];
    paintTex();
  };

  const nrm = new Float32Array(3);
  const normalAt = (c, r) => {
    const a = id(Math.max(0, c - 1), r), b = id(Math.min(C - 1, c + 1), r), d = id(c, Math.max(0, r - 1)), e = id(c, Math.min(R - 1, r + 1));
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[e * 3] - P[d * 3], vy = P[e * 3 + 1] - P[d * 3 + 1], vz = P[e * 3 + 2] - P[d * 3 + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
    nrm[0] = nx / l; nrm[1] = ny / l; nrm[2] = nz / l;
  };

  const windAt = (t) => {
    let g = 0, wx = 0, wz = 0;
    if (gust) { const u = (t - gust.t0) / gust.dur; if (u >= 1) gust = null; else { g = Math.sin(Math.PI * u) ** 2 * gust.amp; } }
    if (mode === "fall") g = Math.max(g, 1);
    const ws = clamp(bw / 800, 0.45, 1.1); wx = (70 + g * 520) * ws; wz = g * (360 * Math.sin(t * 2.3) + 240) * ws;
    return { g, wx, wz };
  };

  let simT = 0;
  function step(dt, settle) {
    simT += dt;
    const w = settle ? { g: 0, wx: 0, wz: 0 } : windAt(simT);
    const dt2 = dt * dt, G = 900, damp = settle ? 0.9 : 0.986;
    const sx = bw / (C - 1);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const i = id(c, r), j = i * 3;
      if (pinned[i]) { P[j] = Q[j] = x0 + c * sx; P[j + 1] = Q[j + 1] = rodY + drop; P[j + 2] = Q[j + 2] = 0; continue; }
      let ax = 0, ay = G, az = 0;
      if (w.g > 0 || mode === "fall" || w.wx) {
        normalAt(c, r);
        const wx = w.wx * (0.8 + 0.4 * Math.sin(simT * 3.1 + c * 0.45 - r * 0.3)), wz = w.wz * (0.7 + 0.6 * Math.sin(simT * 4.3 + c * 0.6));
        const f = (nrm[0] * wx + nrm[2] * wz) * 2.4;
        ax += nrm[0] * f + wx * 0.05; ay += nrm[1] * f; az += nrm[2] * f;
        // vortex shedding off the leading edge: a travelling flutter wave that grows toward the free hem
        az += Math.sin(c * 0.62 - simT * 7.5 + r * 0.2) * w.g * 900 * (0.35 + r / (R - 1)) * clamp(bw / 800, 0.45, 1.1);
      }
      if (breath) { const dx = P[j] - breath.x, dy = P[j + 1] - breath.y, d = Math.hypot(dx, dy); if (d < breath.r) { const k = (1 - d / breath.r); az += breath.vz * k; ax += breath.vx * k; } }
      const vx = (P[j] - Q[j]) * damp, vy = (P[j + 1] - Q[j + 1]) * damp, vz = (P[j + 2] - Q[j + 2]) * damp;
      Q[j] = P[j]; Q[j + 1] = P[j + 1]; Q[j + 2] = P[j + 2];
      P[j] += vx + ax * dt2; P[j + 1] += vy + ay * dt2; P[j + 2] = clamp(P[j + 2] + vz + az * dt2, -500, 500);
    }
    for (let it = 0; it < 5; it++) for (let n = 0; n < cons.length; n += 4) {
      const a = cons[n] * 3, b = cons[n + 1] * 3, rest = cons[n + 2], k = cons[n + 3];
      const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const pa = pinned[cons[n]], pb = pinned[cons[n + 1]]; if (pa && pb) continue;
      const diff = (d - rest) / d * k * (pa || pb ? 1 : 0.5);
      if (!pa) { P[a] += dx * diff; P[a + 1] += dy * diff; P[a + 2] += dz * diff; }
      if (!pb) { P[b] -= dx * diff; P[b + 1] -= dy * diff; P[b + 2] -= dz * diff; }
    }
    return w.g;
  }

  const motion = () => { let m = 0; for (let i = 0; i < Np * 3; i++) m += Math.abs(P[i] - Q[i]); return m / Np; };

  // ---------- render ----------
  const render = () => {
    if (gl) {
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { normalAt(c, r); const l = -0.45 * nrm[0] - 0.4 * nrm[1] + 0.8 * nrm[2]; shade[id(c, r)] = 0.5 + 0.56 * Math.abs(l) + (l < 0 ? -0.1 : 0); }
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog); gl.uniform2f(uRes, W, H);
      const at = (buf, data, name, size) => { const loc = gl.getAttribLocation(prog, name); gl.bindBuffer(gl.ARRAY_BUFFER, buf); if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); };
      at(bPos, P, "p", 3); at(bUv, null, "t", 2); at(bSh, shade, "s", 1);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdx);
      gl.uniform1f(uMode, 1); gl.uniform2f(uOff, 4, 10); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
      gl.uniform1f(uMode, 0); gl.bindTexture(gl.TEXTURE_2D, glTex); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    } else if (ctx2) {
      ctx2.setTransform(dpr, 0, 0, dpr, 0, 0); ctx2.clearRect(0, 0, W, H);
      if (!gone) { ctx2.fillStyle = "rgba(0,0,0,.14)"; ctx2.fillRect(x0 + 4, rodY + 10, bw, bh); ctx2.drawImage(tex, x0, rodY, bw, bh); }
    }
    rod.style.transform = `translateY(${drop.toFixed(1)}px)`;
  };

  // ---------- loop ----------
  const tick = (now) => {
    raf = 0;
    if (!visible || dead) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (mode === "fall") {
      dismissT += dt;
      for (let c = 0; c < C; c++) if (dismissT > (c / (C - 1)) * 0.55) pinned[id(c, 0)] = 0;
    }
    if (mode === "drop") { dropV += (-170 * drop - 15 * dropV) * dt; drop += dropV * dt; if (Math.abs(drop) < 0.3 && Math.abs(dropV) < 2) { drop = 0; dropV = 0; mode = "hang"; } }
    acc += dt; let g = 0, n = 0;
    while (acc >= 1 / 60 && n < 3) { g = step(1 / 60, false); acc -= 1 / 60; n++; }
    if (n === 3) acc = 0;
    render();
    readout.textContent = mode === "fall" ? "wind · it's off" : g > 0.5 ? "wind · gusting" : g > 0.05 ? "wind · picking up" : "wind · calm";
    if (mode === "fall") {
      let out = true; for (let i = 0; i < Np; i++) if (P[i * 3 + 1] < H + 40 && P[i * 3] < W + 40) { out = false; break; }
      if (out || dismissT > 4) { mode = "gone"; render(); if (gl) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } return; }
      raf = requestAnimationFrame(tick); return;
    }
    const m = motion();
    quiet = m < 0.02 && !gust && !breath && mode === "hang" ? quiet + dt : 0;
    if (quiet > 0.5) { readout.textContent = "wind · calm"; scheduleGust(); return; }
    raf = requestAnimationFrame(tick);
  };
  function kick() { if (!raf && visible && !RM && !dead && !document.hidden && mode !== "gone") { last = 0; raf = requestAnimationFrame(tick); } }
  let gustTimer = 0;
  function scheduleGust(ms) {
    clearTimeout(gustTimer);
    gustTimer = setTimeout(() => { if (dead || mode !== "hang") return; gust = { t0: simT, dur: 2.2 + Math.random() * 1.6, amp: 0.55 + Math.random() * 0.45 }; kick(); }, ms ?? 4000 + Math.random() * 4000);
  }

  // ---------- actions ----------
  const dismiss = () => {
    gone = true; host.classList.add("is-gone"); toggle.textContent = "Hang it back"; live.textContent = "Announcement dismissed.";
    if (RM || !gl) { mode = "gone"; render(); if (gl) { gl.clear(gl.COLOR_BUFFER_BIT); } else if (ctx2) ctx2.clearRect(0, 0, W, H); rod.style.opacity = "0"; return; }
    mode = "fall"; dismissT = 0; gust = null; clearTimeout(gustTimer); kick();
  };
  const rehang = () => {
    gone = false; host.classList.remove("is-gone"); toggle.textContent = "Dismiss"; live.textContent = "Announcement is back: Atlas 2.0 is out."; rod.style.opacity = "";
    build();
    if (RM || !gl) { mode = "hang"; drop = 0; render(); return; }
    mode = "drop"; drop = -(rodY + bh + 40); dropV = 0;
    for (let i = 0; i < Np; i++) { P[i * 3 + 1] += drop; Q[i * 3 + 1] = P[i * 3 + 1]; }
    kick();
  };
  const tug = (e) => {
    e.preventDefault();
    live.textContent = "Opening the release notes.";
    if (RM || mode !== "hang") return;
    breath = { x: x0 + bw / 2, y: rodY + bh * 0.6, r: bw * 0.6, vz: 2600, vx: 0 }; kick();
    timers.push(setTimeout(() => { breath = null; }, 140));
  };
  on(toggle, "click", () => (gone ? rehang() : dismiss()));
  on(hit, "click", tug); on(read, "click", tug);
  let lp = null;
  on(card, "pointermove", (e) => {
    if (RM || mode !== "hang") return;
    const r = card.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (lp && y < rodY + bh + 60) { const vx = (x - lp.x), vy = (y - lp.y); const sp = Math.hypot(vx, vy); if (sp > 1) { breath = { x, y, r: 90, vz: clamp(sp * 90, 0, 3800), vx: clamp(vx * 40, -1500, 1500) }; kick(); clearTimeout(bT); bT = setTimeout(() => { breath = null; }, 90); } }
    lp = { x, y };
  });
  let bT = 0;
  on(card, "pointerleave", () => { lp = null; breath = null; });

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); });
  io.observe(host);
  on(document, "visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(); });
  const resize = () => {
    const r = card.getBoundingClientRect(); if (r.width < 2) return;
    const wChanged = Math.abs(r.width - W) > 1;
    W = r.width; H = r.height; dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    if (wChanged || !P) { build(); if (gone) { mode = "gone"; } }
    if (mode !== "gone") render(); else if (gl) { gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT); }
    kick();
  };
  let roT = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(roT); roT = requestAnimationFrame(resize); });
  ro.observe(card);

  resize();
  document.fonts?.load?.("600 100px Fraunces").then(() => document.fonts.load("500 24px 'Geist Mono'")).then(() => { if (!dead && W) { paintTex(); if (mode !== "gone") render(); } }).catch(() => {});
  if (!RM) { timers.push(setTimeout(() => { if (!dead && mode === "hang") { gust = { t0: simT, dur: 3, amp: 0.9 }; kick(); } }, 350)); }

  return () => {
    dead = true; offs.forEach((f) => f()); timers.forEach(clearTimeout); clearTimeout(gustTimer); clearTimeout(bT);
    io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(roT); raf = 0;
    if (gl) { gl.deleteBuffer(bPos); gl.deleteBuffer(bUv); gl.deleteBuffer(bSh); gl.deleteBuffer(bIdx); gl.deleteTexture(glTex); gl.deleteProgram(prog); }
  };
}
