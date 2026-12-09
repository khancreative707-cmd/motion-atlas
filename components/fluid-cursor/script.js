import { reduced, loopWhileVisible, finePointer } from "../../js/core.js";

// Simplified stable-fluids (advection, vorticity, pressure projection, dye splats) in raw WebGL2.
const VS = `precision highp float;
attribute vec2 aPos;
uniform vec2 texel;
varying vec2 vUv; varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB;
void main(){
  vUv = aPos * 0.5 + 0.5;
  vL = vUv - vec2(texel.x, 0.0); vR = vUv + vec2(texel.x, 0.0);
  vT = vUv + vec2(0.0, texel.y); vB = vUv - vec2(0.0, texel.y);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;
const HEAD = `precision highp float; precision highp sampler2D;
varying vec2 vUv; varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB;
`;
const FS = {
  splat: HEAD + `uniform sampler2D uTarget; uniform float aspect; uniform vec3 color; uniform vec2 point; uniform float radius;
void main(){ vec2 p = vUv - point; p.x *= aspect; vec3 s = exp(-dot(p, p) / radius) * color;
  gl_FragColor = vec4(texture2D(uTarget, vUv).xyz + s, 1.0); }`,
  advect: HEAD + `uniform sampler2D uVelocity; uniform sampler2D uSource; uniform vec2 velTexel; uniform float dt; uniform float dissipation;
void main(){ vec2 c = vUv - dt * texture2D(uVelocity, vUv).xy * velTexel;
  gl_FragColor = texture2D(uSource, c) / (1.0 + dissipation * dt); }`,
  divergence: HEAD + `uniform sampler2D uVelocity;
void main(){ float L = texture2D(uVelocity, vL).x; float R = texture2D(uVelocity, vR).x;
  float T = texture2D(uVelocity, vT).y; float B = texture2D(uVelocity, vB).y; vec2 C = texture2D(uVelocity, vUv).xy;
  if (vL.x < 0.0) L = -C.x; if (vR.x > 1.0) R = -C.x; if (vT.y > 1.0) T = -C.y; if (vB.y < 0.0) B = -C.y;
  gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0); }`,
  curl: HEAD + `uniform sampler2D uVelocity;
void main(){ float L = texture2D(uVelocity, vL).y; float R = texture2D(uVelocity, vR).y;
  float T = texture2D(uVelocity, vT).x; float B = texture2D(uVelocity, vB).x;
  gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0); }`,
  vorticity: HEAD + `uniform sampler2D uVelocity; uniform sampler2D uCurl; uniform float curl; uniform float dt;
void main(){ float L = texture2D(uCurl, vL).x; float R = texture2D(uCurl, vR).x;
  float T = texture2D(uCurl, vT).x; float B = texture2D(uCurl, vB).x; float C = texture2D(uCurl, vUv).x;
  vec2 f = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L)); f /= length(f) + 0.0001; f *= curl * C; f.y *= -1.0;
  vec2 v = texture2D(uVelocity, vUv).xy + f * dt; gl_FragColor = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0); }`,
  pressure: HEAD + `uniform sampler2D uPressure; uniform sampler2D uDivergence;
void main(){ float L = texture2D(uPressure, vL).x; float R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x; float B = texture2D(uPressure, vB).x;
  float d = texture2D(uDivergence, vUv).x; gl_FragColor = vec4((L + R + B + T - d) * 0.25, 0.0, 0.0, 1.0); }`,
  gradient: HEAD + `uniform sampler2D uPressure; uniform sampler2D uVelocity;
void main(){ float L = texture2D(uPressure, vL).x; float R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x; float B = texture2D(uPressure, vB).x;
  vec2 v = texture2D(uVelocity, vUv).xy - vec2(R - L, T - B); gl_FragColor = vec4(v, 0.0, 1.0); }`,
  clear: HEAD + `uniform sampler2D uTexture; uniform float value;
void main(){ gl_FragColor = value * texture2D(uTexture, vUv); }`,
  display: HEAD + `uniform sampler2D uTexture; uniform vec3 bg; uniform vec3 fg; uniform float light;
void main(){ vec3 c = texture2D(uTexture, vUv).rgb; float m = max(c.r, max(c.g, c.b)); float mn = min(c.r, min(c.g, c.b));
  float a = 1.0 - exp(-m * 2.6); vec3 hue = c / max(m, 0.0001);
  // neutral dye renders as the theme's own ink/paper; saturated dye (the lime splats) keeps its colour
  float sat = clamp((m - mn) / max(m, 0.0001) * 1.6, 0.0, 1.0);
  vec3 ink = mix(fg, mix(hue, hue * 0.62, light), sat);
  vec3 col = mix(bg, ink, a * mix(0.92, 0.85, light));
  vec2 q = vUv - 0.5; col *= 1.0 - (1.0 - light) * dot(q, q) * 0.55;
  gl_FragColor = vec4(col, 1.0); }`,
};

function cssColor(str) {
  try {
    const c = document.createElement("canvas"); c.width = c.height = 1;
    const x = c.getContext("2d"); if (!x) return [0.08, 0.08, 0.1];
    x.fillStyle = "#000"; x.fillStyle = str; x.fillRect(0, 0, 1, 1);
    const d = x.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255];
  } catch { return [0.08, 0.08, 0.1]; }
}

export default function mount(root) {
  const host = root.querySelector(".ma-fluid-cursor");
  const canvas = root.querySelector(".mfc-canvas");
  if (!host || !canvas) return () => {};
  const fallback = () => { host.classList.add("is-fallback"); return () => {}; };

  let gl = null;
  try { gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false }); } catch { gl = null; }
  if (!gl) return fallback();
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return fallback();

  const objs = { shaders: [], progs: [], tex: [], fb: [], buf: [] };
  let progs, quad, vel, dye, pressure, divergence, curlT;
  try {
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); objs.shaders.push(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("shader");
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, VS);
    progs = {};
    for (const k in FS) {
      const p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS[k]));
      gl.bindAttribLocation(p, 0, "aPos"); gl.linkProgram(p); objs.progs.push(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("link");
      const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
      progs[k] = { p, u };
    }
    quad = gl.createBuffer(); objs.buf.push(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(0);

    const fbo = (w, h) => {
      const t = gl.createTexture(); objs.tex.push(t);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      const f = gl.createFramebuffer(); objs.fb.push(f);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("fbo");
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      return { t, f, w, h, tx: [1 / w, 1 / h], use(i) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); return i; } };
    };
    const dbl = (w, h) => { let a = fbo(w, h), b = fbo(w, h); return { get read() { return a; }, get write() { return b; }, swap() { const c = a; a = b; b = c; } }; };

    const r = host.getBoundingClientRect();
    const aspect = Math.max(0.5, Math.min(2.5, (r.width || 800) / (r.height || 440)));
    const small = (r.width || 800) < 600;
    const res = (base) => aspect >= 1 ? [Math.round(base * aspect), base] : [base, Math.round(base / aspect)];
    const [sw, shh] = res(small ? 96 : 128);
    const [dw, dh] = res(small ? 256 : 512);
    vel = dbl(sw, shh); dye = dbl(dw, dh); pressure = dbl(sw, shh);
    divergence = fbo(sw, shh); curlT = fbo(sw, shh);
  } catch {
    cleanupGL();
    return fallback();
  }

  function cleanupGL() {
    try {
      objs.tex.forEach((t) => gl.deleteTexture(t)); objs.fb.forEach((f) => gl.deleteFramebuffer(f));
      objs.progs.forEach((p) => gl.deleteProgram(p)); objs.shaders.forEach((s) => gl.deleteShader(s));
      objs.buf.forEach((b) => gl.deleteBuffer(b));
    } catch { /* noop */ }
  }

  const styles = getComputedStyle(host);
  const bg = cssColor(styles.getPropertyValue("--ma-canvas").trim() || "#121218");
  const light = (bg[0] + bg[1] + bg[2]) / 3 > 0.5 ? 1 : 0;
  const fgc = cssColor(styles.getPropertyValue("--ma-fg").trim() || "#f2f1ea");
  const lime = cssColor(styles.getPropertyValue("--ma-signal").trim() || "#d0ff41");

  const blit = (target, w, h) => {
    if (target) { gl.bindFramebuffer(gl.FRAMEBUFFER, target.f); gl.viewport(0, 0, target.w, target.h); }
    else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const use = (k, texel) => { const P = progs[k]; gl.useProgram(P.p); if (P.u.texel) gl.uniform2f(P.u.texel, texel[0], texel[1]); return P.u; };

  // ink / paper / lime: most splats are neutral (rendered as the theme's foreground), every fifth one is lime
  let splatN = 0;
  const color = () => {
    splatN++;
    const c = splatN % 5 === 0 ? lime : [1, 1, 1];
    return [c[0] * 0.3, c[1] * 0.3, c[2] * 0.3];
  };
  const splat = (x, y, dx, dy, col, radius = 0.0028) => {
    const asp = canvas.width / canvas.height || 1.6;
    let u = use("splat", vel.read.tx);
    gl.uniform1i(u.uTarget, vel.read.use(0)); gl.uniform1f(u.aspect, asp);
    gl.uniform2f(u.point, x, y); gl.uniform3f(u.color, dx, dy, 0); gl.uniform1f(u.radius, radius * (asp > 1 ? asp : 1));
    blit(vel.write); vel.swap();
    u = use("splat", dye.read.tx);
    gl.uniform1i(u.uTarget, dye.read.use(0)); gl.uniform1f(u.aspect, asp);
    gl.uniform2f(u.point, x, y); gl.uniform3f(u.color, col[0], col[1], col[2]); gl.uniform1f(u.radius, radius * (asp > 1 ? asp : 1));
    blit(dye.write); dye.swap();
  };

  const step = (dt) => {
    const tx = vel.read.tx;
    let u = use("curl", tx); gl.uniform1i(u.uVelocity, vel.read.use(0)); blit(curlT);
    u = use("vorticity", tx); gl.uniform1i(u.uVelocity, vel.read.use(0)); gl.uniform1i(u.uCurl, curlT.use(1));
    gl.uniform1f(u.curl, 24); gl.uniform1f(u.dt, dt); blit(vel.write); vel.swap();
    u = use("divergence", tx); gl.uniform1i(u.uVelocity, vel.read.use(0)); blit(divergence);
    u = use("clear", tx); gl.uniform1i(u.uTexture, pressure.read.use(0)); gl.uniform1f(u.value, 0.8); blit(pressure.write); pressure.swap();
    u = use("pressure", tx); gl.uniform1i(u.uDivergence, divergence.use(0));
    for (let i = 0; i < 16; i++) { gl.uniform1i(u.uPressure, pressure.read.use(1)); blit(pressure.write); pressure.swap(); }
    u = use("gradient", tx); gl.uniform1i(u.uPressure, pressure.read.use(0)); gl.uniform1i(u.uVelocity, vel.read.use(1)); blit(vel.write); vel.swap();
    u = use("advect", tx); gl.uniform2f(u.velTexel, tx[0], tx[1]); gl.uniform1f(u.dt, dt);
    gl.uniform1i(u.uVelocity, vel.read.use(0)); gl.uniform1i(u.uSource, vel.read.use(0)); gl.uniform1f(u.dissipation, 0.25);
    blit(vel.write); vel.swap();
    gl.uniform1i(u.uVelocity, vel.read.use(0)); gl.uniform1i(u.uSource, dye.read.use(1)); gl.uniform1f(u.dissipation, 0.32);
    blit(dye.write); dye.swap();
  };
  const render = () => {
    const u = use("display", dye.read.tx);
    gl.uniform1i(u.uTexture, dye.read.use(0)); gl.uniform3f(u.bg, bg[0], bg[1], bg[2]); gl.uniform3f(u.fg, fgc[0], fgc[1], fgc[2]); gl.uniform1f(u.light, light);
    blit(null, canvas.width, canvas.height);
  };

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  };
  resize();
  const ro = new ResizeObserver(resize); ro.observe(canvas);

  const burst = (x, y, n = 3, power = 900) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      splat(x, y, Math.cos(a) * power, Math.sin(a) * power, color(), 0.004);
    }
  };
  // opening composition
  burst(0.3, 0.55, 2, 700); burst(0.7, 0.45, 2, 700);

  if (reduced()) {
    for (let i = 0; i < 50; i++) step(1 / 60);
    render();
    host.classList.add("is-static");
    return () => { ro.disconnect(); cleanupGL(); };
  }

  let last = null, lastInput = performance.now(), nextAuto = 0, autoT = 0;
  const move = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = 1 - (e.clientY - r.top) / r.height;
    if (last) {
      const dx = x - last.x, dy = y - last.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.0005) splat(x, y, dx * 5200, dy * 5200, color());
    }
    last = { x, y }; lastInput = performance.now();
    host.classList.add("is-active");
  };
  const leave = () => { last = null; };
  const down = (e) => {
    const r = canvas.getBoundingClientRect();
    burst((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height, 4, 1100);
    lastInput = performance.now(); host.classList.add("is-active");
  };
  canvas.addEventListener("pointermove", move, { passive: true });
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("pointerdown", down);

  const fine = finePointer();
  let prev = 0;
  const stop = loopWhileVisible(host, (t) => {
    const dt = Math.min(1 / 30, prev ? t - prev : 1 / 60); prev = t;
    const now = performance.now();
    // idle / touch: a slow orbiting "ghost cursor" keeps the ink alive
    if (now - lastInput > (fine ? 2600 : 1200) && t > nextAuto) {
      autoT += 1;
      const a = autoT * 2.1, x = 0.5 + Math.cos(a) * 0.28, y = 0.5 + Math.sin(a * 1.3) * 0.22;
      splat(x, y, -Math.sin(a) * 620, Math.cos(a) * 620, color(), 0.0035);
      nextAuto = t + 0.75;
    }
    step(dt); render();
  });

  return () => {
    stop(); ro.disconnect();
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerleave", leave);
    canvas.removeEventListener("pointerdown", down);
    cleanupGL();
  };
}
