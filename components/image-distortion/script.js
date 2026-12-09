import { spring, reduced, loopWhileVisible, finePointer } from "../../js/core.js";

const NAMES = ["Dune", "Tide", "Bloom"];
const VS = `attribute vec2 aPos; varying vec2 vUv; void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
const FS = `precision mediump float;
varying vec2 vUv;
uniform sampler2D t0; uniform sampler2D t1;
uniform float p; uniform float mode; uniform float time; uniform vec2 res; uniform vec2 mouse;
float hash(vec2 q){ q = fract(q * vec2(127.1, 311.7)); q += dot(q, q + 34.5); return fract(q.x * q.y); }
float noise(vec2 q){ vec2 i = floor(q), f = fract(q); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
vec2 cover(vec2 uv){ float ca = res.x / res.y, ia = 4.0 / 3.0;
  vec2 s = ca > ia ? vec2(1.0, ia / ca) : vec2(ca / ia, 1.0); return (uv - 0.5) * s + 0.5; }
void main(){
  vec2 uv = cover(vUv);
  float bump = sin(p * 3.14159);
  vec4 col;
  if (mode < 0.5) {
    // liquid displacement: a noise field pushes both images, the seam follows the noise
    float n = noise(uv * 3.5 + vec2(time * 0.15, 0.0)) * 0.6 + noise(uv * 9.0 - time * 0.1) * 0.4;
    vec2 d = vec2(n - 0.5, n * 0.7 - 0.35) * 0.45;
    vec4 a = texture2D(t0, uv + d * p);
    vec4 b = texture2D(t1, uv - d * (1.0 - p));
    float m = smoothstep(0.0, 1.0, clamp(p * 1.6 - 0.3 + (n - 0.5) * 0.9, 0.0, 1.0));
    col = mix(a, b, m);
  } else if (mode < 1.5) {
    // rgb split: channels separate along the pointer direction, peak mid-transition
    vec2 dir = normalize(uv - mouse + 0.0001) * bump * 0.035;
    vec2 wob = vec2(0.0, sin(uv.y * 24.0 + time * 3.0) * 0.004 * bump);
    vec4 a = vec4(texture2D(t0, uv + dir + wob).r, texture2D(t0, uv + wob).g, texture2D(t0, uv - dir + wob).b, 1.0);
    vec4 b = vec4(texture2D(t1, uv + dir + wob).r, texture2D(t1, uv + wob).g, texture2D(t1, uv - dir + wob).b, 1.0);
    col = mix(a, b, smoothstep(0.2, 0.8, p));
  } else {
    // pixel dissolve: blocks grow, then each block flips at its own random threshold
    float size = mix(1.0, 42.0, bump);
    vec2 px = floor(vUv * res / size) * size / res + size * 0.5 / res;
    vec2 q = cover(px);
    float r = hash(floor(vUv * res / 24.0));
    vec4 a = texture2D(t0, q); vec4 b = texture2D(t1, q);
    col = mix(a, b, step(r, p * 1.08 - 0.04));
  }
  gl_FragColor = vec4(col.rgb, 1.0);
}`;

function paint(i, w = 640, h = 480) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); if (!x) return c;
  const lg = (stops, x0 = 0, y0 = 0, x1 = 0, y1 = h) => { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, s]) => g.addColorStop(o, s)); return g; };
  const rg = (cx, cy, r, stops) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); stops.forEach(([o, s]) => g.addColorStop(o, s)); return g; };
  if (i === 0) {
    x.fillStyle = lg([[0, "#2a1f5c"], [0.45, "#b0508a"], [0.7, "#f4a35f"], [1, "#e9824f"]]); x.fillRect(0, 0, w, h);
    x.fillStyle = rg(w * 0.62, h * 0.42, 120, [[0, "#fff6dc"], [0.35, "#ffe2a8"], [0.6, "rgba(255,190,120,.45)"], [1, "rgba(255,160,110,0)"]]); x.fillRect(0, 0, w, h);
    const dune = (y, a, col) => { x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y - a, w * 0.55, y + a * 0.6, w, y - a * 0.4); x.lineTo(w, h); x.lineTo(0, h); x.fillStyle = col; x.fill(); };
    dune(h * 0.62, 60, "#8a3f2b"); dune(h * 0.74, 50, "#5a2519"); dune(h * 0.86, 40, "#2c120d");
  } else if (i === 1) {
    x.fillStyle = lg([[0, "#04202e"], [0.55, "#0b5f72"], [1, "#59d6c0"]], 0, 0, w, h); x.fillRect(0, 0, w, h);
    x.fillStyle = rg(w * 0.3, h * 0.35, 150, [[0, "#eafffb"], [0.25, "rgba(160,245,255,.8)"], [1, "rgba(120,230,255,0)"]]); x.fillRect(0, 0, w, h);
    for (let k = 0; k < 5; k++) {
      const y = h * (0.6 + k * 0.09); x.beginPath(); x.moveTo(0, y);
      for (let s = 0; s <= w; s += 20) x.lineTo(s, y + Math.sin(s * 0.018 + k * 1.3) * (10 + k * 3));
      x.lineTo(w, h); x.lineTo(0, h); x.fillStyle = `rgba(3, ${40 + k * 4}, ${55 + k * 3}, ${0.45 + k * 0.1})`; x.fill();
    }
  } else {
    x.fillStyle = "#14081f"; x.fillRect(0, 0, w, h);
    [[0.28, 0.4, 230, "255,80,170"], [0.7, 0.35, 210, "130,90,255"], [0.55, 0.78, 200, "255,170,90"], [0.15, 0.85, 150, "90,200,255"]].forEach(([cx, cy, r, c]) => {
      x.fillStyle = rg(w * cx, h * cy, r, [[0, `rgba(${c},.95)`], [0.5, `rgba(${c},.35)`], [1, `rgba(${c},0)`]]); x.fillRect(0, 0, w, h);
    });
    x.strokeStyle = "rgba(255,255,255,.18)"; x.lineWidth = 1;
    for (let k = 1; k < 6; k++) { x.beginPath(); x.arc(w * 0.5, h * 0.5, k * 46, 0, Math.PI * 2); x.stroke(); }
  }
  return c;
}

export default function mount(root) {
  const host = root.querySelector(".ma-image-distortion");
  if (!host) return () => {};
  const frame = host.querySelector(".mid-frame");
  const canvas = host.querySelector(".mid-canvas");
  const fb = host.querySelector(".mid-fallback");
  const tabs = [...host.querySelectorAll('[role="tab"]')];
  const idxEl = host.querySelector(".mid-idx"), nameEl = host.querySelector(".mid-name");
  const imgs = [0, 1, 2].map((i) => paint(i));
  const offs = [];
  let cur = 0, mode = 0, prog = 0, hovering = false;
  const label = (i) => { idxEl.textContent = String(i + 1).padStart(2, "0"); nameEl.textContent = NAMES[i]; };

  const selectTab = (i, focus) => {
    mode = i;
    tabs.forEach((t, k) => { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    if (focus) tabs[i].focus();
    draw();
  };
  tabs.forEach((t, i) => {
    const c = () => selectTab(i);
    const k = (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); selectTab((i + (e.key === "ArrowRight" ? 1 : 2)) % 3, true); } };
    t.addEventListener("click", c); t.addEventListener("keydown", k);
    offs.push(() => { t.removeEventListener("click", c); t.removeEventListener("keydown", k); });
  });
  tabs.forEach((t, k) => (t.tabIndex = k === 0 ? 0 : -1));

  let gl = null;
  try { gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false }); } catch { gl = null; }
  let draw = () => {};
  let api = null;

  if (gl) {
    try {
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error("sh"); return o; };
      const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
      const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.bindAttribLocation(prog, 0, "aPos"); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
      gl.useProgram(prog);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(0);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      const texs = imgs.map((im) => {
        const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); return t;
      });
      const U = (n) => gl.getUniformLocation(prog, n);
      const u = { t0: U("t0"), t1: U("t1"), p: U("p"), mode: U("mode"), time: U("time"), res: U("res"), mouse: U("mouse") };
      gl.uniform1i(u.t0, 0); gl.uniform1i(u.t1, 1);
      let mx = 0.5, my = 0.5, time = 0;
      draw = () => {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texs[cur]);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texs[(cur + 1) % 3]);
        gl.uniform1f(u.p, prog_()); gl.uniform1f(u.mode, mode); gl.uniform1f(u.time, time);
        gl.uniform2f(u.res, canvas.width, canvas.height); gl.uniform2f(u.mouse, mx, my);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      const resize = () => {
        const r = canvas.getBoundingClientRect(), dpr = Math.min(1.5, window.devicePixelRatio || 1);
        canvas.width = Math.max(2, Math.round(r.width * dpr)); canvas.height = Math.max(2, Math.round(r.height * dpr));
        gl.viewport(0, 0, canvas.width, canvas.height); draw();
      };
      resize();
      const ro = new ResizeObserver(resize); ro.observe(canvas);
      const pm = (e) => { const r = canvas.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width; my = 1 - (e.clientY - r.top) / r.height; };
      frame.addEventListener("pointermove", pm, { passive: true });
      // keep time ticking (noise drift / wobble) only while visible and mid-transition
      const stop = loopWhileVisible(host, (t) => { time = t; if (prog > 0.001 && prog < 0.999 || mode === 0 && prog > 0.001) draw(); });
      api = () => { stop(); ro.disconnect(); frame.removeEventListener("pointermove", pm); try { texs.forEach((t) => gl.deleteTexture(t)); gl.deleteBuffer(buf); gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs); } catch { /* noop */ } };
    } catch { gl = null; }
  }
  const urls = gl ? null : imgs.map((c) => { try { return c.toDataURL("image/jpeg", 0.85); } catch { return ""; } });
  if (!gl) {
    host.classList.add("is-fallback");
    draw = () => { const i = prog > 0.5 ? (cur + 1) % 3 : cur; fb.style.backgroundImage = urls[i] ? `url(${urls[i]})` : "var(--ma-gradient-aurora)"; };
  }
  function prog_() { return prog; }

  const ps = spring(0, { stiffness: 90, damping: 18, onUpdate: (v) => { prog = Math.max(0, Math.min(1, v)); draw(); }, onRest: () => { draw(); } });
  const showing = () => (prog > 0.5 ? (cur + 1) % 3 : cur);
  const to = (v) => { ps.set(v); label(v > 0.5 ? (cur + 1) % 3 : cur); };
  const enter = (e) => { if (e.pointerType !== "mouse") return; hovering = true; to(1); };
  const leave = (e) => { if (e.pointerType !== "mouse") return; hovering = false; to(0); };
  // click / tap / Enter: commit to the next image and keep cycling
  const advance = () => {
    if (prog > 0.5) { cur = (cur + 1) % 3; ps.jump(0); prog = 0; }
    if (hovering) { cur = (cur + 1) % 3; ps.jump(0); prog = 0; to(1); }
    else to(1);
    draw();
  };
  const click = () => advance();
  const key = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); advance(); } };
  if (finePointer()) { frame.addEventListener("pointerenter", enter); frame.addEventListener("pointerleave", leave); }
  frame.addEventListener("click", click); frame.addEventListener("keydown", key);
  offs.push(() => { frame.removeEventListener("pointerenter", enter); frame.removeEventListener("pointerleave", leave); frame.removeEventListener("click", click); frame.removeEventListener("keydown", key); });
  label(showing()); draw();
  if (reduced()) { /* spring snaps instantly under reduced motion (core.spring honours it) */ }

  return () => { ps.stop(); offs.forEach((f) => f()); api && api(); };
}
