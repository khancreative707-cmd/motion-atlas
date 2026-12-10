// <RatchetVolume onChange={({ volume }) => (audio.volume = volume)} />
// Same markup + class names as demo.html so style.css works unchanged. The ratchet, pawl, clock spring, governor and
// opt-in click synth are the vanilla mount() from script.js — copy it next to this file as ./ratchet-volume.js.
// It fires `rv:change` (detail.volume 0–1, detail.clicks) and returns its cleanup (closes any AudioContext).
import { useEffect, useRef } from "react";
import mountRatchetVolume from "./ratchet-volume.js";

export function RatchetVolume({ song = "Night Shift", artist = "the low tides · 3:41", onChange }) {
  const ref = useRef(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const el = ref.current;
    const cleanup = mountRatchetVolume(el);
    const host = el.querySelector(".ma-ratchet-volume");
    const h = (e) => cb.current?.(e.detail);
    host.addEventListener("rv:change", h);
    return () => { host.removeEventListener("rv:change", h); cleanup(); };
  }, []);
  return (
    <div ref={ref}>
      <div className="ma-ratchet-volume ma-scene">
        <div className="ma-scene-meta tl"><span className="ma-label">Fig. 322<span className="rv-long"> — Ratchet volume</span></span></div>
        <div className="ma-scene-meta tr"><span className="ma-index" data-rv-meta>pawl · engaged</span></div>
        <div className="rv-card">
          <div className="rv-head">
            <p className="rv-eyebrow">Now playing · side b</p>
            <h3 className="rv-title">Clicks up, <em>lets go down.</em></h3>
          </div>
          <div className="rv-player">
            <div className="rv-art" data-rv-art />
            <div className="rv-track"><p className="rv-song">{song}</p><p className="rv-artist ma-label">{artist}</p></div>
          </div>
          <div className="rv-read">
            <p className="rv-num"><span data-rv-num>06</span><small>/ 16</small></p>
            <div className="rv-bars" data-rv-bars aria-hidden="true" />
          </div>
          <div className="rv-actions">
            <button type="button" className="rv-sound" role="switch" aria-checked="false" data-rv-sound><span className="rv-sound-dot" aria-hidden="true" /><span data-rv-sound-label>Sound off</span></button>
            <button type="button" className="rv-release" data-rv-release aria-label="Release lever: hold to let the volume run down, tap to drop one click">hold · release</button>
          </div>
          <div className="rv-stage">
            <svg className="rv-svg" viewBox="0 0 300 300" aria-hidden="true">
              <rect className="rv-plate" x="6" y="6" width="288" height="288" rx="24" />
              <g data-rv-layer />
            </svg>
            <span className="rv-hit" data-rv-hit role="slider" tabIndex={0} aria-label="Volume ratchet: turn clockwise to click up" aria-valuemin={0} aria-valuemax={16} aria-valuenow={6} aria-valuetext="6 of 16" />
            <span className="rv-lever-hit" data-rv-lever aria-hidden="true" />
          </div>
          <div className="rv-caption">
            <span className="rv-cap"><b>Ratchet &amp; pawl</b> · <i>it only remembers going up</i></span>
            <span className="ma-label rv-keys">turn · ↑ ↓</span>
          </div>
          <p className="rv-sr" aria-live="polite" data-rv-live />
        </div>
      </div>
    </div>
  );
}
