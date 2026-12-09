import { reduced } from "../../js/core.js";

const CMDS = ["run motion --all", "spring --stiffness 420", "dir /w C:\\ATLAS", "glitch --controlled", "echo hello, phosphor"];

export default function mount(root) {
  const host = root.querySelector(".ma-crt-retro");
  if (!host) return () => {};
  const screen = host.querySelector(".mcr-screen");
  const typed = host.querySelector(".mcr-typed");
  const offs = [];
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  const on = (el, ev, fn) => { el.addEventListener(ev, fn); offs.push(() => el.removeEventListener(ev, fn)); };
  const still = reduced();

  // phosphor selector
  host.querySelectorAll(".mcr-phos button").forEach((b, _, all) => on(b, "click", () => {
    host.dataset.phosphor = b.dataset.p;
    all.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  }));

  if (still) { typed.textContent = CMDS[0]; return () => offs.forEach((f) => f()); }

  let visible = false, busy = false;
  const glitch = () => {
    if (busy || !visible) return; busy = true;
    screen.classList.add("is-glitch");
    later(() => { screen.classList.remove("is-glitch"); busy = false; }, 340);
  };
  // controlled glitch: on hover/focus, plus a rare idle hit only while on screen
  on(screen, "pointerenter", glitch); on(screen, "focus", glitch); on(screen, "click", glitch);
  const idle = () => { glitch(); schedule(); };
  const schedule = () => { if (visible) later(idle, 3500 + Math.random() * 3500); };

  // typewriter prompt loop
  let ci = 0, typing = false;
  const type = () => {
    if (!visible) { typing = false; return; }
    typing = true;
    const cmd = CMDS[ci % CMDS.length]; let i = 0;
    const step = () => {
      if (!visible) { typing = false; return; }
      typed.textContent = cmd.slice(0, ++i);
      if (i < cmd.length) later(step, 45 + Math.random() * 70);
      else later(() => { typed.textContent = ""; ci++; type(); }, 1800);
    };
    step();
  };

  const io = new IntersectionObserver(([e]) => {
    const was = visible; visible = e.isIntersecting;
    if (visible && !was) { schedule(); if (!typing) type(); }
    if (!visible) { timers.forEach(clearTimeout); timers.clear(); typing = false; busy = false; screen.classList.remove("is-glitch"); }
  });
  io.observe(host);
  offs.push(() => io.disconnect());

  return () => { offs.forEach((f) => f()); timers.forEach(clearTimeout); timers.clear(); screen.classList.remove("is-glitch"); typed.textContent = ""; };
}
