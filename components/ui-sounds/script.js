import { finePointer } from "../../js/core.js";

// Zero-dependency synthesized UI sounds. Strictly opt-in: no AudioContext exists until the user turns sound on.
function createSynth() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  let ctx;
  try { ctx = new AC(); } catch { return null; }
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.ratio.value = 6;
  const master = ctx.createGain(); master.gain.value = 0.55;
  master.connect(comp); comp.connect(ctx.destination);
  let noiseBuf = null;
  const noise = () => {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  };
  const env = (g, t, peak, attack, decay) => {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  };
  const tone = (type, f0, f1, t, peak, attack, decay, dest = master) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + attack + decay * 0.7);
    env(g, t, peak, attack, decay); o.connect(g); g.connect(dest); o.start(t); o.stop(t + attack + decay + 0.02);
  };
  const sounds = {
    click(t) { tone("triangle", 1900, 700, t, 0.32, 0.002, 0.04); },
    tick(t) { tone("sine", 2600, 2600, t, 0.07, 0.001, 0.018); },
    pop(t) { tone("sine", 380, 920, t, 0.32, 0.004, 0.09); tone("triangle", 760, 1840, t, 0.06, 0.004, 0.06); },
    success(t) { [1046.5, 1318.5, 1568].forEach((f, i) => { tone("sine", f, f, t + i * 0.075, 0.2, 0.005, 0.32); tone("triangle", f * 2, f * 2, t + i * 0.075, 0.03, 0.005, 0.18); }); },
    error(t) {
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900; lp.connect(master);
      [0, 0.12].forEach((d) => { tone("sawtooth", 150, 132, t + d, 0.22, 0.005, 0.09, lp); tone("square", 151.5, 134, t + d, 0.08, 0.005, 0.09, lp); });
    },
    whoosh(t) {
      const src = ctx.createBufferSource(); src.buffer = noise();
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(350, t); bp.frequency.exponentialRampToValueAtTime(3200, t + 0.18); bp.frequency.exponentialRampToValueAtTime(900, t + 0.36);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      src.connect(bp); bp.connect(g); g.connect(master); src.start(t); src.stop(t + 0.4);
    },
  };
  return {
    play(name) { if (ctx.state !== "running") return; const f = sounds[name]; if (f) f(ctx.currentTime + 0.005); },
    resume() { return ctx.resume ? ctx.resume() : Promise.resolve(); },
    suspend() { return ctx.suspend ? ctx.suspend() : Promise.resolve(); },
    close() { try { return ctx.close(); } catch { return Promise.resolve(); } },
  };
}

export default function mount(root) {
  const host = root.querySelector(".ma-ui-sounds");
  if (!host) return () => {};
  const master = host.querySelector(".mus-master");
  const label = host.querySelector(".mus-master-label");
  const state = host.querySelector(".mus-state");
  const pads = [...host.querySelectorAll(".mus-pad")];
  const offs = [];
  const timers = new Set();
  const on = (el, ev, fn) => { el.addEventListener(ev, fn); offs.push(() => el.removeEventListener(ev, fn)); };
  let synth = null, enabled = false;

  const render = () => {
    master.setAttribute("aria-checked", String(enabled));
    label.textContent = enabled ? "Sound on" : "Sound off";
    state.textContent = enabled ? "Sound is on. Hover and press the pads." : "Sound is off. Turn it on to hear each one.";
    host.classList.toggle("is-off", !enabled);
  };
  render();

  on(master, "click", () => {
    enabled = !enabled;
    if (enabled) {
      if (!synth) synth = createSynth(); // created inside the click: a user gesture
      if (!synth) { enabled = false; state.textContent = "Web Audio isn't available in this browser."; host.classList.add("is-off"); return; }
      synth.resume().then(() => { if (enabled) synth.play("pop"); }).catch(() => {});
    } else if (synth) {
      synth.suspend().catch(() => {});
    }
    render();
  });

  const flash = (pad, cls, ms) => {
    pad.classList.remove(cls); void pad.offsetWidth; pad.classList.add(cls);
    const id = setTimeout(() => { pad.classList.remove(cls); timers.delete(id); }, ms); timers.add(id);
  };
  const fine = finePointer();
  pads.forEach((pad) => {
    const name = pad.dataset.sound;
    on(pad, "click", () => {
      if (!enabled || !synth) { flash(pad, "is-muted", 280); return; }
      synth.play(name); flash(pad, "is-playing", 360);
    });
    if (fine) on(pad, "pointerenter", () => { if (enabled && synth) synth.play("tick"); });
  });

  return () => {
    offs.forEach((f) => f()); timers.forEach(clearTimeout); timers.clear();
    if (synth) { synth.close(); synth = null; }
    enabled = false;
  };
}
