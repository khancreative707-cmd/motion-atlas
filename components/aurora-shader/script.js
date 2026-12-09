import { reduced, loopWhileVisible, finePointer, lerp } from "../../js/core.js";

const VS = `attribute vec2 aPos; varying vec2 vUv; void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
const FS = `precision mediump float;
varying vec2 vUv;
uniform float uTime; uniform vec2 uRes; uniform vec2 uMouse;
uniform vec3 uBg; uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform float uLight;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++){ v += a * noise(p); p = m * p; a *= 0.5; } return v; }
void main(){
  vec2 uv = vUv; float asp = uRes.x / uRes.y; vec2 p = vec2(uv.x * asp, uv.y);
  float t = uTime * 0.05;
  vec2 m = (uMouse - 0.5);
  vec2 q = vec2(fbm(p * 1.3 + vec2(0.0, t)), fbm(p * 1.3 + vec2(5.2, -t)));
  vec2 r = vec2(fbm(p * 1.0 + 3.0 * q + vec2(1.7, 9.2) + t * 1.4 + m * 0.3), fbm(p * 1.0 + 3.0 * q + vec2(8.3, 2.8) - t + m * 0.3));
  float f = fbm(p * 1.15 + 2.6 * r);
  // tall swaying curtains, rising from a warm horizon
  float band = sin((uv.x * 2.6 + r.x * 2.2 + t * 1.6) * 3.14159) * 0.5 + 0.5;
  float rays = fbm(vec2(uv.x * 9.0 + r.x * 3.0, uv.y * 0.6 - t));
  float curtain = smoothstep(0.42, 1.0, f + band * 0.32 + rays * 0.2);
  // composition: light gathers on the right third and around the pointer, leaving the left calm for type
  float side = mix(smoothstep(0.15, 1.0, uv.y) * 0.9 + 0.1, smoothstep(-0.1, 0.85, uv.x) * 0.85 + 0.15, step(1.0, asp));
  float near = exp(-dot((uv - uMouse) * vec2(asp, 1.0), (uv - uMouse) * vec2(asp, 1.0)) * 2.6) * 0.3;
  float vert = smoothstep(-0.05, 0.55, uv.y) * smoothstep(1.15, 0.45, uv.y);
  float glow = curtain * (side + near) * (0.35 + 0.75 * vert) * (0.55 + 0.6 * f);
  glow = pow(glow, 1.4) * 1.35;
  // ink / paper / lime: the smoke is the foreground tone (paper on ink, ink on paper);
  // only the hottest filaments catch the lime signal.
  float sm = 1.0 - exp(-glow * 1.5);
  vec3 outc = mix(uBg, uA, sm * mix(0.82, 0.5, uLight));
  float lime = smoothstep(0.85, 1.5, glow) * smoothstep(0.35, 0.8, q.x);
  float hz = exp(-pow((uv.y - 0.07 - r.y * 0.05) * 8.0, 2.0)) * smoothstep(0.1, 0.95, uv.x);
  outc = mix(outc, uB, clamp((lime * 0.75 + hz * 0.18) * mix(1.0, 0.45, uLight), 0.0, 0.85));
  float v = smoothstep(1.35, 0.25, length((uv - vec2(0.6, 0.5)) * vec2(0.9, 1.2)));
  outc = mix(uBg, outc, mix(0.25, 1.0, v));
  outc += (hash(gl_FragCoord.xy + uTime) - 0.5) / 160.0;
  gl_FragColor = vec4(outc, 1.0);
}`;

function cssColor(str, fb) {
  try {
    const c = document.createElement("canvas"); c.width = c.height = 1;
    const x = c.getContext("2d"); if (!x) return fb;
    x.fillStyle = "#000"; x.fillStyle = str; x.fillRect(0, 0, 1, 1);
    const d = x.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255];
  } catch { return fb; }
}

export default function mount(root) {
  const host = root.querySelector(".ma-aurora-shader");
  const canvas = root.querySelector(".mas-canvas");
  if (!host || !canvas) return () => {};
  const fallback = () => { host.classList.add("is-fallback"); return () => {}; };
  let gl = null;
  try { gl = canvas.getContext("webgl", { antialias: false, depth: false, alpha: false }) || canvas.getContext("experimental-webgl"); } catch { gl = null; }
  if (!gl) return fallback();

  let prog, buf, vs, fs;
  try {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error("shader"); return o; };
    vs = sh(gl.VERTEX_SHADER, VS); fs = sh(gl.FRAGMENT_SHADER, FS);
    prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, "aPos"); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
    buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(0);
    gl.useProgram(prog);
  } catch { return fallback(); }
  const U = (n) => gl.getUniformLocation(prog, n);
  const u = { time: U("uTime"), res: U("uRes"), mouse: U("uMouse"), bg: U("uBg"), a: U("uA"), b: U("uB"), c: U("uC"), light: U("uLight") };

  const setColors = () => {
    const cs = getComputedStyle(host);
    const bg = cssColor(cs.getPropertyValue("--ma-canvas").trim(), [0.07, 0.07, 0.09]);
    const light = (bg[0] + bg[1] + bg[2]) / 3 > 0.5 ? 1 : 0;
    gl.uniform3fv(u.bg, bg); gl.uniform1f(u.light, light);
    // smoke = foreground tone, filaments = the lime signal
    gl.uniform3fv(u.a, cssColor(cs.getPropertyValue("--ma-fg").trim(), light ? [0.09, 0.09, 0.08] : [0.95, 0.945, 0.92]));
    gl.uniform3fv(u.b, cssColor(cs.getPropertyValue("--ma-signal").trim() || "#d0ff41", [0.82, 1, 0.25]));
    gl.uniform3fv(u.c, cssColor(cs.getPropertyValue("--ma-fg").trim(), [0.95, 0.945, 0.92]));
  };
  setColors();
  // re-tint when the theme or brand hue changes on <html>
  const mo = new MutationObserver(setColors);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    // aurora is soft: render at reduced resolution and let CSS upscale it
    const scale = Math.min(1.5, window.devicePixelRatio || 1) * (r.width < 600 ? 0.5 : 0.6);
    canvas.width = Math.max(2, Math.round(r.width * scale)); canvas.height = Math.max(2, Math.round(r.height * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.res, canvas.width, canvas.height);
  };
  resize();
  const ro = new ResizeObserver(() => { resize(); if (still) draw(still); });
  ro.observe(canvas);

  let mx = 0.72, my = 0.6, tx = 0.72, ty = 0.6, still = 0;
  const clock = host.querySelector(".mas-clock");
  let lastClock = -1;
  const tick = (t) => {
    const ds = Math.floor(t * 10); if (!clock || ds === lastClock) return; lastClock = ds;
    const m = Math.floor(t / 60) % 60, sec = t % 60;
    clock.textContent = `${String(m).padStart(2, "0")}:${sec.toFixed(1).padStart(4, "0")}`;
  };
  const draw = (t) => { gl.uniform1f(u.time, t); gl.uniform2f(u.mouse, mx, my); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  const fine = finePointer();
  const move = (e) => { const r = host.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width; ty = 1 - (e.clientY - r.top) / r.height; };
  if (fine) host.addEventListener("pointermove", move, { passive: true });

  let stop = () => {};
  if (reduced()) { still = 40; draw(still); }
  else {
    stop = loopWhileVisible(host, (t) => {
      mx = lerp(mx, tx, 0.035); my = lerp(my, ty, 0.035);
      if (!fine) { tx = 0.68 + Math.sin(t * 0.25) * 0.18; ty = 0.6 + Math.cos(t * 0.21) * 0.15; }
      draw(t + 40); tick(t);
    });
  }
  return () => {
    stop(); ro.disconnect(); mo.disconnect();
    host.removeEventListener("pointermove", move);
    try { gl.deleteBuffer(buf); gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs); } catch { /* noop */ }
  };
}
