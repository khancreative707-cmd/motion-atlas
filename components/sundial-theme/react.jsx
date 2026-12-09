// <SundialTheme lat={30} /> — React version of the Sundial Theme. Same class names as style.css.
// useSunLight() is the reusable part: spread its `style` on any container and give children a --z
// to make their box-shadows follow the real sun.
import { useEffect, useMemo, useState } from "react";

const RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pad = (n) => String(n).padStart(2, "0");

export function sunPosition(minutes, { lat, lon, tz, doy }) {
  const g = (2 * Math.PI / 365) * (doy - 1 + (minutes / 60 - 12) / 24);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = ((minutes + eqt + 4 * lon - 60 * tz) / 4 - 180) * RAD, phi = lat * RAD;
  const cosZ = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha);
  const alt = 90 - Math.acos(clamp(cosZ, -1, 1)) / RAD;
  const az = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) / RAD + 540) % 360;
  return { alt, az };
}
function kelvin(k) {
  const t = k / 100;
  const r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.1332);
  const g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  return [r, g, b].map((v) => Math.round(clamp(v, 0, 255))).join(" ");
}

/** Returns { style, sun, isDay, mode } for a given minute of the day (default: live clock). */
export function useSunLight(minutes, { lat = 30, lon } = {}) {
  const geo = useMemo(() => {
    const n = new Date(), tz = -n.getTimezoneOffset() / 60;
    return { lat, lon: lon ?? tz * 15, tz, doy: Math.floor((n - new Date(n.getFullYear(), 0, 0)) / 864e5) };
  }, [lat, lon]);
  const s = sunPosition(minutes, geo);
  const isDay = s.alt > -4;
  const srcAz = isDay ? s.az : (s.az + 180) % 360;
  const srcAlt = isDay ? Math.max(s.alt, 1.5) : clamp(-s.alt * 0.8, 12, 60);
  const ux = -Math.sin(srcAz * RAD), uy = Math.cos(srcAz * RAD);
  const L = Math.min(clamp(1 / Math.tan(srcAlt * RAD), 0.12, 7) * 7, 34);
  const K = isDay ? 1900 + 3700 * (1 - Math.exp(-Math.max(s.alt, 0) / 11)) : 7800;
  const sa = isDay ? clamp(0.1 + 0.2 * Math.sin(clamp(s.alt, 0, 90) * RAD * 1.6), 0.08, 0.28) * clamp((s.alt + 4) / 6, 0.25, 1) : 0.42;
  const style = {
    "--sd-dx": `${ux * L}px`, "--sd-dy": `${uy * L}px`, "--sd-bl": `${4 + L * 0.55}px`, "--sd-ux": ux, "--sd-uy": uy, "--sd-sa": sa,
    "--sd-lc": isDay ? kelvin(K) : "205 214 230", "--sd-la": isDay ? clamp(0.55 - s.alt / 90, 0.12, 0.6) : 0.16,
    "--sd-lx": `${50 - ux * 70}%`, "--sd-ly": `${50 - uy * 70}%`,
  };
  return { style, sun: s, isDay, kelvin: Math.round(K / 100) * 100, shadow: { ux, uy, len: L } };
}

const liveMinutes = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };

export default function SundialTheme({ lat = 30 }) {
  const [live, setLive] = useState(true);
  const [minutes, setMinutes] = useState(liveMinutes);
  const [pref, setPref] = useState("auto");
  useEffect(() => { if (!live) return; const t = setInterval(() => setMinutes(liveMinutes()), 20000); return () => clearInterval(t); }, [live]);
  const { style, sun, isDay, kelvin: K, shadow } = useSunLight(minutes, { lat });
  const mode = pref === "auto" ? (isDay ? "day" : "night") : pref;
  const gl = Math.min(clamp(1 / Math.tan(Math.max(Math.abs(sun.alt), 1.5) * RAD), 0.12, 7) * 22, 86);
  const scrub = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setLive(false); setMinutes(clamp((e.clientX - r.left) / r.width, 0, 1) * 1439);
  };
  return (
    <div className="ma-sundial-theme ma-scene" style={style}>
      <div className="sd-sheet" data-mode={mode}>
        <div className="sd-light" aria-hidden="true" />
        <div className="sd-copy">
          <p className="sd-eyebrow">Ambient theming</p>
          <h3 className="sd-title">Lit by the <em>actual</em> sun.</h3>
          <div className="sd-clock"><span>{pad(Math.floor(minutes / 60))}:{pad(Math.floor(minutes % 60))}</span></div>
          <dl className="sd-read">
            <div><dt>Az</dt><dd>{Math.round(sun.az)}°</dd></div>
            <div><dt>Alt</dt><dd>{Math.round(sun.alt)}°</dd></div>
            <div><dt>Light</dt><dd>{isDay ? `${K}K` : "Moon"}</dd></div>
          </dl>
        </div>
        <div className="sd-desk" aria-hidden="true">
          <svg className="sd-dial" viewBox="0 0 200 200">
            <circle className="sd-plate" cx="100" cy="100" r="92" />
            <line x1="100" y1="100" x2={100 + shadow.ux * gl} y2={100 + shadow.uy * gl} stroke="currentColor" strokeOpacity=".5" strokeWidth="5" strokeLinecap="round" style={{ filter: "blur(1.4px)" }} />
            <circle className="sd-pin" cx="100" cy="100" r="3.6" />
          </svg>
          <div className="sd-card sd-note c3" style={{ "--z": 0.8 }}><span className="sd-note-k">Note</span><p>Your UI, <em>but it knows</em> what time it is.</p></div>
        </div>
        <div className="sd-bar">
          <div className="sd-strip" role="slider" tabIndex={0} aria-label="Preview time of day" aria-valuemin={0} aria-valuemax={1439} aria-valuenow={Math.round(minutes)}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); scrub(e); }} onPointerMove={(e) => e.buttons && scrub(e)}
            onKeyDown={(e) => { const d = { ArrowRight: 15, ArrowLeft: -15 }[e.key]; if (d) { setLive(false); setMinutes((m) => clamp(m + d, 0, 1439)); } }}>
            <span className="sd-knob" style={{ left: `${(minutes / 1440) * 100}%` }} />
          </div>
          <div className="sd-ctrl">
            <button type="button" className="sd-now" disabled={live} onClick={() => { setLive(true); setMinutes(liveMinutes()); }}>Now</button>
            <div className="sd-seg" role="group" aria-label="Theme">
              {["auto", "day", "night"].map((m) => <button key={m} type="button" aria-pressed={pref === m} onClick={() => setPref(m)}>{m}</button>)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
