// Sundial Theme — a real solar-position model (NOAA approximations) drives the scene:
// the gnomon's shadow, every card's cast shadow (length = height / tan(altitude), direction = azimuth + 180°),
// the colour temperature of the light and the day/night palette. Toggling the theme sweeps the gnomon's
// shadow across the page as the transition.
import { clamp, reduced } from "../../js/core.js";

const RAD = Math.PI / 180;
const pad = (n) => String(n).padStart(2, "0");
const fmt = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(Math.floor(m % 60))}`;

/** Solar altitude/azimuth (degrees, azimuth clockwise from north) for a local clock time. */
export function sunPosition(minutes, { lat, lon, tz, doy }) {
  const g = (2 * Math.PI / 365) * (doy - 1 + (minutes / 60 - 12) / 24);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const tst = minutes + eqt + 4 * lon - 60 * tz;
  const ha = (tst / 4 - 180) * RAD, phi = lat * RAD;
  const cosZ = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha);
  const alt = 90 - Math.acos(clamp(cosZ, -1, 1)) / RAD;
  let az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) / RAD + 180;
  return { alt, az: (az + 360) % 360 };
}

/** Kelvin → rgb (Tanner Helland approximation), returned as "r g b". */
function kelvin(k) {
  const t = k / 100; let r, g, b;
  r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.1332);
  g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755);
  b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  return [r, g, b].map((v) => Math.round(clamp(v, 0, 255))).join(" ");
}

function mood(alt, minutes) {
  const am = minutes < 720;
  if (alt < -18) return ["Night", "paper by moonlight"];
  if (alt < -6) return am ? ["Before dawn", "nobody is up, the UI included"] : ["Blue hour", "the ink is still drying"];
  if (alt < 0) return am ? ["Civil dawn", "light arriving, unannounced"] : ["Dusk", "everything forgives you"];
  if (alt < 10) return ["Golden hour", "shadows at full length"];
  if (alt < 38) return am ? ["Morning", "long, honest shadows"] : ["Afternoon", "shadows getting ideas"];
  return ["High sun", "shadows hiding under things"];
}

export default function mount(root) {
  const host = root.querySelector(".ma-sundial-theme");
  if (!host) return () => {};
  const sheet = host.querySelector(".sd-sheet");
  const $ = (s) => sheet.querySelector(s);
  const now = new Date();
  const tz = -now.getTimezoneOffset() / 60;
  const lat = parseFloat(host.dataset.lat) || 30;
  const lonAttr = parseFloat(host.dataset.lon);
  const lon = Number.isFinite(lonAttr) ? lonAttr : tz * 15; // auto: centre of the time zone
  const start = new Date(now.getFullYear(), 0, 0);
  const doy = Math.floor((now - start) / 864e5);
  const geo = { lat, lon, tz, doy };
  const calm = reduced();

  $("[data-sd-lat]").textContent = `${Math.abs(lat).toFixed(0)}°${lat >= 0 ? "N" : "S"} · ${lon.toFixed(0)}°E`;
  try {
    const z = new Intl.DateTimeFormat(undefined, { timeZoneName: "short" }).formatToParts(now).find((p) => p.type === "timeZoneName");
    if (z) $("[data-sd-zone]").textContent = z.value;
  } catch (_) {}

  // dial ticks: 24 hour marks, labelled every 6h, rotated so they read as compass bearings for the shadow
  const ticks = $(".sd-ticks");
  let svg = "";
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * 360 * RAD, k = i % 6 === 0, r1 = k ? 70 : 74, r2 = 78;
    svg += `<line class="${k ? "k" : ""}" x1="${100 + Math.sin(a) * r1}" y1="${100 - Math.cos(a) * r1}" x2="${100 + Math.sin(a) * r2}" y2="${100 - Math.cos(a) * r2}"/>`;
  }
  ["", "E", "S", "W"].forEach((t, i) => { if (t) svg += `<text x="${100 + Math.sin(i * 90 * RAD) * 86}" y="${100 - Math.cos(i * 90 * RAD) * 86}">${t}</text>`; });
  ticks.innerHTML = svg;

  // day curve on the strip (altitude every 10 min)
  const curveY = (alt) => 50 - clamp(alt, -68, 68) * 0.62;
  let d = "", fill = "M0 50";
  for (let m = 0; m <= 1440; m += 10) {
    const y = curveY(sunPosition(m, geo).alt);
    d += `${m ? "L" : "M"}${m} ${y.toFixed(2)}`;
    fill += `L${m} ${Math.min(50, y).toFixed(2)}`;
  }
  $(".sd-path").setAttribute("d", d);
  $(".sd-day-fill").setAttribute("d", fill + "L1440 50Z");
  const liveMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes() + n.getSeconds() / 60; };
  $(".sd-nowline").setAttribute("x1", liveMin()); $(".sd-nowline").setAttribute("x2", liveMin());

  const strip = $(".sd-strip"), knob = $(".sd-knob"), shadowPath = $(".sd-shadow"), sunDot = $(".sd-sun");
  const out = { time: $("[data-sd-time]"), az: $("[data-sd-az]"), alt: $("[data-sd-alt]"), k: $("[data-sd-k]"), phase: $("[data-sd-phase]"), mood: $("[data-sd-mood]"), live: $("[data-sd-live]"), livel: $("[data-sd-livelabel]") };
  const nowBtn = $("[data-sd-now]");
  const segBtns = [...sheet.querySelectorAll("[data-sd-mode]")];

  let cur = 6 * 60, target = liveMin(), live = true, modePref = "auto", raf = 0, timer = 0, sweeping = null, visible = true;
  let lastMode = null, lastAlt = 0, shadowDir = { x: 0, y: -1 };

  function render(m) {
    const mm = ((m % 1440) + 1440) % 1440;
    const s = sunPosition(mm, geo);
    const isDay = s.alt > -4;
    // light source: the sun by day, a moon (roughly opposite, high-ish, cool) by night
    const srcAz = isDay ? s.az : (s.az + 180) % 360;
    const srcAlt = isDay ? Math.max(s.alt, 1.5) : clamp(-s.alt * 0.8, 12, 60);
    const ux = -Math.sin(srcAz * RAD), uy = Math.cos(srcAz * RAD); // shadow points away from the source (north = up)
    const len = clamp(1 / Math.tan(srcAlt * RAD), 0.12, 7);        // shadow length per unit height
    const unit = 7;                                               // px per unit height per unit length
    const L = Math.min(len * unit, 34);
    const st = host.style;
    st.setProperty("--sd-dx", `${(ux * L).toFixed(2)}px`);
    st.setProperty("--sd-dy", `${(uy * L).toFixed(2)}px`);
    st.setProperty("--sd-bl", `${(4 + L * 0.55).toFixed(2)}px`);   // penumbra grows with distance
    st.setProperty("--sd-ux", ux.toFixed(3));
    st.setProperty("--sd-uy", uy.toFixed(3));
    // shadows fade as the sun gets low (diffuse sky light wins) and are faint under the moon
    const sa = isDay ? clamp(0.1 + 0.2 * Math.sin(clamp(s.alt, 0, 90) * RAD * 1.6), 0.08, 0.28) * clamp((s.alt + 4) / 6, 0.25, 1) : 0.42;
    st.setProperty("--sd-sa", sa.toFixed(3));
    const K = isDay ? 1900 + 3700 * (1 - Math.exp(-Math.max(s.alt, 0) / 11)) : 7800;
    st.setProperty("--sd-lc", isDay ? kelvin(K) : "205 214 230");
    const la = isDay ? clamp(0.55 - s.alt / 90, 0.12, 0.6) : 0.16;
    st.setProperty("--sd-la", la.toFixed(3));
    st.setProperty("--sd-lx", `${(50 - ux * 70).toFixed(1)}%`);
    st.setProperty("--sd-ly", `${(50 - uy * 70).toFixed(1)}%`);
    shadowDir = { x: ux, y: uy };

    // gnomon: shadow from the pin, tapering, length by altitude; sun marker on the rim
    const gl = Math.min(len * 22, 86), cx = 100, cy = 100, px = -uy, py = ux;
    const tx = cx + ux * gl, ty = cy + uy * gl;
    shadowPath.setAttribute("d", `M${cx + px * 3.4} ${cy + py * 3.4}L${tx + px * 0.6} ${ty + py * 0.6}L${tx - px * 0.6} ${ty - py * 0.6}L${cx - px * 3.4} ${cy - py * 3.4}Z`);
    sunDot.setAttribute("cx", (cx - ux * 96).toFixed(2));
    sunDot.setAttribute("cy", (cy - uy * 96).toFixed(2));
    sunDot.classList.toggle("moon", !isDay);

    // strip knob
    const x = mm / 1440;
    knob.style.left = `${x * 100}%`;
    knob.style.top = `${(curveY(s.alt) / 100) * (strip.clientHeight - 22)}px`;
    knob.classList.toggle("moon", s.alt < -4);
    strip.setAttribute("aria-valuenow", Math.round(mm));
    strip.setAttribute("aria-valuetext", `${fmt(mm)}, sun ${Math.round(s.alt)}° above horizon`);

    out.time.textContent = fmt(mm);
    out.az.textContent = `${Math.round(s.az)}°`;
    out.alt.textContent = `${s.alt >= 0 ? "+" : "−"}${Math.abs(Math.round(s.alt))}°`;
    out.k.textContent = isDay ? `${Math.round(K / 100) * 100}K` : "Moon";
    const [ph, md] = mood(s.alt, mm);
    if (out.phase.textContent !== ph) { out.phase.textContent = ph; out.mood.textContent = md; }
    lastAlt = s.alt;
    applyMode(false);
  }

  const autoMode = () => (lastAlt > -4 ? "day" : "night");
  function applyMode(animate) {
    const want = modePref === "auto" ? autoMode() : modePref;
    if (want === lastMode || sweeping) return;
    lastMode = want;
    if (animate && !calm) sweep(want); else sheet.dataset.mode = want;
  }

  // The theme transition: a clone of the page in the new theme is revealed by a conic mask whose edge
  // is the gnomon's shadow, rotating from the current shadow bearing once around the pin.
  function sweep(mode) {
    const pin = $(".sd-pin").getBoundingClientRect(), hr = host.getBoundingClientRect();
    const ox = pin.left + pin.width / 2 - hr.left, oy = pin.top + pin.height / 2 - hr.top;
    const from = Math.atan2(shadowDir.x, -shadowDir.y) / RAD;
    const clone = sheet.cloneNode(true);
    clone.classList.add("sd-clone");
    clone.dataset.mode = mode;
    clone.setAttribute("aria-hidden", "true");
    clone.inert = true;
    clone.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
    const blade = document.createElement("div");
    blade.className = "sd-blade";
    blade.style.left = `${ox}px`; blade.style.top = `${oy}px`;
    host.append(clone, blade);
    const t0 = performance.now(), dur = 1250;
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    sweeping = { clone, blade, raf: 0 };
    const step = (t) => {
      const p = clamp((t - t0) / dur, 0, 1), a = ease(p) * 360;
      const m = `conic-gradient(from ${from}deg at ${ox}px ${oy}px, #000 ${Math.max(0, a - 10)}deg, transparent ${a}deg)`;
      clone.style.webkitMaskImage = m; clone.style.maskImage = m;
      blade.style.transform = `rotate(${from + a - 90}deg)`;
      blade.style.opacity = String(Math.sin(p * Math.PI));
      if (p < 1) sweeping.raf = requestAnimationFrame(step);
      else finishSweep();
    };
    sweeping.raf = requestAnimationFrame(step);
  }
  function finishSweep() {
    if (!sweeping) return;
    cancelAnimationFrame(sweeping.raf);
    sheet.dataset.mode = sweeping.clone.dataset.mode;
    sweeping.clone.remove(); sweeping.blade.remove();
    sweeping = null;
    applyMode(false);
  }

  // smooth follower toward the target time (critically-damped feel, wraps the short way when scrubbing)
  let lastT = 0;
  const tick = (t) => {
    const dt = Math.min(0.05, (t - (lastT || t)) / 1000) || 0.016; lastT = t;
    const diff = target - cur;
    cur += diff * (1 - Math.exp(-dt * 7));
    render(cur);
    if (Math.abs(diff) > 0.05 && visible) raf = requestAnimationFrame(tick);
    else { cur = target; render(cur); raf = 0; lastT = 0; }
  };
  const go = (m, instant) => {
    target = m;
    if (instant || calm) { cancelAnimationFrame(raf); raf = 0; cur = target; render(cur); return; }
    if (!raf) raf = requestAnimationFrame(tick);
  };
  const setLive = (v) => {
    live = v; nowBtn.disabled = v;
    if (v) delete out.live.dataset.off; else out.live.dataset.off = "";
    out.livel.textContent = v ? "Live" : "Preview";
  };

  // scrub
  let dragging = false;
  const fromPointer = (e) => { const r = strip.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * 1439; };
  const onDown = (e) => { dragging = true; strip.setPointerCapture?.(e.pointerId); setLive(false); go(fromPointer(e)); };
  const onMove = (e) => { if (dragging) go(fromPointer(e)); };
  const onUp = () => { dragging = false; };
  const onKey = (e) => {
    const k = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15, PageUp: 60, PageDown: -60 }[e.key];
    if (e.key === "Home" || e.key === "End") { e.preventDefault(); setLive(false); go(e.key === "Home" ? 0 : 1439); return; }
    if (!k) return; e.preventDefault(); setLive(false); go(clamp(target + k * (e.shiftKey ? 4 : 1), 0, 1439));
  };
  strip.addEventListener("pointerdown", onDown);
  strip.addEventListener("pointermove", onMove);
  strip.addEventListener("pointerup", onUp);
  strip.addEventListener("pointercancel", onUp);
  strip.addEventListener("keydown", onKey);
  const onNow = () => { setLive(true); go(liveMin()); };
  nowBtn.addEventListener("click", onNow);
  const onSeg = (e) => {
    const b = e.currentTarget; modePref = b.dataset.sdMode;
    segBtns.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    finishSweep();
    applyMode(true);
  };
  segBtns.forEach((b) => b.addEventListener("click", onSeg));

  // live clock: re-read every 20s while visible; pause offscreen and on hidden tabs
  const poll = () => {
    clearTimeout(timer);
    if (!visible || document.hidden) return;
    if (live) go(liveMin());
    $(".sd-nowline").setAttribute("x1", liveMin()); $(".sd-nowline").setAttribute("x2", liveMin());
    timer = setTimeout(poll, 20000);
  };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) poll(); else { clearTimeout(timer); } });
  io.observe(host);
  const onVis = () => { if (!document.hidden) poll(); else clearTimeout(timer); };
  document.addEventListener("visibilitychange", onVis);

  // intro: the day sweeps in from dawn to now
  render(cur);
  sheet.dataset.mode = lastMode = autoMode();
  go(liveMin(), calm);

  return () => {
    cancelAnimationFrame(raf); clearTimeout(timer); io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    finishSweep();
    strip.removeEventListener("pointerdown", onDown);
    strip.removeEventListener("pointermove", onMove);
    strip.removeEventListener("pointerup", onUp);
    strip.removeEventListener("pointercancel", onUp);
    strip.removeEventListener("keydown", onKey);
    nowBtn.removeEventListener("click", onNow);
    segBtns.forEach((b) => b.removeEventListener("click", onSeg));
  };
}
