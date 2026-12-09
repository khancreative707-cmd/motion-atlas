import { spring, reduced, loopWhileVisible, finePointer } from "../../js/core.js";

const PLATES = [
  { src: "dunes", name: "Dunes", sub: "at last light" },
  { src: "ocean", name: "Tide", sub: "from above" },
  { src: "night", name: "Neon", sub: "after rain" },
  { src: "forest", name: "Pines", sub: "before dawn" },
];
const N = PLATES.length;
const VS = `attribute vec2 aPos; varying vec2 vUv; void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
const FS = `precision mediump float;
varying vec2 vUv;
uniform sampler2D t0; uniform sampler2D t1;
uniform float p; uniform float mode; uniform float time; uniform vec2 res; uniform vec2 mouse; uniform float ia;
float hash(vec2 q){ q = fract(q * vec2(127.1, 311.7)); q += dot(q, q + 34.5); return fract(q.x * q.y); }
float noise(vec2 q){ vec2 i = floor(q), f = fract(q); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
vec2 cover(vec2 uv){ float ca = res.x / res.y;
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
  vec2 vq = vUv - 0.5; col.rgb *= 1.0 - dot(vq, vq) * 0.55;
  gl_FragColor = vec4(col.rgb, 1.0);
}`;

// Photos are same-origin, so they upload straight into WebGL textures (no CORS taint).
function loadImage(url) {
  return new Promise((res) => { const im = new Image(); im.decoding = "async"; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
}

export default function mount(root) {
  const host = root.querySelector(".ma-image-distortion");
  if (!host) return () => {};
  const frame = host.querySelector(".mid-frame");
  const canvas = host.querySelector(".mid-canvas");
  const fb = host.querySelector(".mid-fallback");
  const tabs = [...host.querySelectorAll('[role="tab"]')];
  const $ = (s) => host.querySelector(s);
  const idxEl = $(".mid-idx"), nameEl = $(".mid-name"), subEl = $(".mid-sub"), cIdx = $(".mid-cidx"), cName = $(".mid-cname"), pval = $(".mid-pval");
  const offs = [];
  let alive = true, cur = 0, mode = 0, prog = 0, hovering = false, shown = -1, swapT = 0;
  // small frames (phones) get the -sm variants; big frames the full plates
  const small = (frame.getBoundingClientRect().width || 800) < 500;
  const urls = PLATES.map((p) => `/assets/img/${p.src}${small ? "-sm" : ""}.webp`);

  const label = (i) => {
    if (i === shown) return;
    const first = shown < 0; shown = i;
    const apply = () => {
      const P = PLATES[i], n = String(i + 1).padStart(2, "0");
      idxEl.textContent = n; nameEl.textContent = P.name; subEl.textContent = P.sub;
      cIdx.textContent = `${n} / 04`; cName.textContent = `${P.name} · ${P.sub}`;
      host.classList.remove("is-swap");
    };
    if (first || reduced()) { apply(); return; }
    host.classList.add("is-swap"); clearTimeout(swapT); swapT = setTimeout(apply, 140);
  };
  const paintP = () => { host.style.setProperty("--p", prog.toFixed(3)); if (pval) pval.textContent = String(Math.round(prog * 100)).padStart(3, "0"); };

  const selectTab = (i, focus) => {
    mode = i;
    tabs.forEach((t, k) => { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    if (focus) tabs[i].focus();
    draw();
  };
  tabs.forEach((t, i) => {
    const c = () => selectTab(i);
    const k = (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const f = e.key === "ArrowRight" || e.key === "ArrowDown"; selectTab((i + (f ? 1 : tabs.length - 1)) % tabs.length, true); } };
    t.addEventListener("click", c); t.addEventListener("keydown", k);
    offs.push(() => { t.removeEventListener("click", c); t.removeEventListener("keydown", k); });
  });
  tabs.forEach((t, k) => (t.tabIndex = k === 0 ? 0 : -1));

  let gl = null;
  try { gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false }); } catch { gl = null; }
  let draw = () => {};
  let api = null;
  const fallbackDraw = () => { const i = prog > 0.5 ? (cur + 1) % N : cur; fb.style.backgroundImage = `url("${urls[i]}")`; };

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
      const aspects = PLATES.map(() => 1280 / 698);
      const ready = PLATES.map(() => false);
      const texs = PLATES.map(() => {
        const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        // 1px graphite placeholder until the photo decodes
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([30, 28, 26, 255]));
        return t;
      });
      urls.forEach((u, i) => loadImage(u).then((im) => {
        if (!alive || !im) return;
        gl.bindTexture(gl.TEXTURE_2D, texs[i]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        aspects[i] = im.naturalWidth / im.naturalHeight; ready[i] = true;
        if (i === cur || i === (cur + 1) % N) draw();
        if (ready[0]) host.classList.add("is-ready");
      }));
      const U = (n) => gl.getUniformLocation(prog, n);
      const u = { t0: U("t0"), t1: U("t1"), p: U("p"), mode: U("mode"), time: U("time"), res: U("res"), mouse: U("mouse"), ia: U("ia") };
      gl.uniform1i(u.t0, 0); gl.uniform1i(u.t1, 1);
      let mx = 0.5, my = 0.5, time = 0;
      draw = () => {
        if (!alive) return;
        const nx = (cur + 1) % N;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texs[cur]);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texs[nx]);
        gl.uniform1f(u.p, prog_()); gl.uniform1f(u.mode, mode); gl.uniform1f(u.time, time); gl.uniform1f(u.ia, aspects[cur]);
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
      const stop = loopWhileVisible(host, (t) => { time = t; if ((prog > 0.001 && prog < 0.999) || (mode === 0 && prog > 0.001)) draw(); });
      api = () => { stop(); ro.disconnect(); frame.removeEventListener("pointermove", pm); try { texs.forEach((t) => gl.deleteTexture(t)); gl.deleteBuffer(buf); gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs); } catch { /* noop */ } };
    } catch { gl = null; }
  }
  if (!gl) { host.classList.add("is-fallback"); draw = fallbackDraw; }
  function prog_() { return prog; }

  const ps = spring(0, { stiffness: 70, damping: 16, onUpdate: (v) => { prog = Math.max(0, Math.min(1, v)); paintP(); draw(); }, onRest: () => { draw(); } });
  const showing = () => (prog > 0.5 ? (cur + 1) % N : cur);
  const to = (v) => { ps.set(v); label(v > 0.5 ? (cur + 1) % N : cur); };
  const enter = (e) => { if (e.pointerType !== "mouse") return; hovering = true; to(1); };
  const leave = (e) => { if (e.pointerType !== "mouse") return; hovering = false; to(0); };
  // click / tap / Enter: commit to the next image and keep cycling
  const advance = () => {
    if (prog > 0.5) { cur = (cur + 1) % N; ps.jump(0); prog = 0; }
    if (hovering) { cur = (cur + 1) % N; ps.jump(0); prog = 0; to(1); }
    else to(1);
    paintP(); draw();
  };
  const click = () => advance();
  const key = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); advance(); } };
  if (finePointer()) { frame.addEventListener("pointerenter", enter); frame.addEventListener("pointerleave", leave); }
  frame.addEventListener("click", click); frame.addEventListener("keydown", key);
  offs.push(() => { frame.removeEventListener("pointerenter", enter); frame.removeEventListener("pointerleave", leave); frame.removeEventListener("click", click); frame.removeEventListener("keydown", key); });
  label(showing()); paintP(); draw();

  return () => { alive = false; clearTimeout(swapT); ps.stop(); offs.forEach((f) => f()); api && api(); host.classList.remove("is-swap", "is-ready"); host.style.removeProperty("--p"); };
}
