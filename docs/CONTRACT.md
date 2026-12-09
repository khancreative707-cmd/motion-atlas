# Motion Atlas — component contract (read fully before writing anything)

Repo root: /workspace/projects/d1775674-263b-4d62-8a94-872612d1dc1e/work/motion-atlas
Reference implementation to copy the shape of: components/magnetic-button/

## Taste bar
Premium, cinematic, dark-first; calm and precise like Linear, Vercel, Rauno Freiberg, Emil Kowalski, Framer.
Not generic Bootstrap/Dribbble. Considered easing (use --ma-ease-out, the --ma-spring-* linear() curves, or the JS spring in js/core.js),
hairline borders, layered soft shadows, subtle highlights, restraint. Every demo must look finished and beautiful in a 100%-wide
stage (~360px phone up to ~1000px desktop) and min-height ~360–480px. It must also read well in the light theme
(use the semantic tokens, never hard-coded #fff/#000 backgrounds, except deliberate stylistic ones like neo-brutalism/CRT).

## Files per component: components/<id>/
- meta.json (required):
  { "id": "<id>", "title": "Human Title", "section": "<one of the sections below>",
    "description": "1–2 sentences, what it is and why it feels good.",
    "tags": ["..."], "heavy": false, "stageHeight": 420,
    "props": [{"name":"data-x","default":"..","desc":".."}],   // optional, what can be tuned
    "a11y": "one line: keyboard/ARIA/reduced-motion behaviour",
    "usage": "2–4 sentences of docs: how to drop it in and customise." }
  heavy=true for WebGL/canvas/large demos (site lazy-mounts only when scrolled into view anyway; heavy ones also get a tap-to-start poster on mobile).
- demo.html (required): an HTML fragment (no <html>/<head>/<script>), single root element `<div class="ma-<id>">…</div>`.
  No external images or fonts or CDNs. Use inline SVG, CSS gradients, canvas. If you want "photos", make gradient/SVG art.
- style.css (required): EVERY selector must be scoped under `.ma-<id>` (e.g. `.ma-<id> .btn`). Keyframes must be prefixed `ma-<id>-`.
  Use tokens from css/atlas.css (--ma-canvas, --ma-surface, --ma-elevated, --ma-fg, --ma-fg-muted, --ma-fg-subtle, --ma-border,
  --ma-border-strong, --ma-brand, --ma-brand-soft, --ma-accent, --ma-success/warning/danger/info, --ma-radius-*, --ma-shadow-*,
  --ma-highlight, --ma-ease-*, --ma-spring-*, --ma-dur-*, --ma-space-*, --ma-text-*, --ma-font-sans/mono, --ma-gradient-*, --ma-noise).
  Include `@media (prefers-reduced-motion: reduce)` fallbacks for anything looping or large. Also honour `html[data-motion="reduced"]`.
- script.js (optional, omit for pure-CSS components): ES module.
    import { spring, springs, lerp, clamp, reduced, loopWhileVisible, relPointer, finePointer, springToLinear, mapRange } from "../../js/core.js";
    export default function mount(root, ctx) { /* root = stage element containing demo.html */ ...; return () => { /* cleanup */ }; }
  Rules: query ONLY inside root (root.querySelector). Global listeners (window/document) must be removed in cleanup.
  All rAF loops must stop in cleanup and should pause when offscreen (use loopWhileVisible). No setInterval leaks.
  Cursor-only effects no-op gracefully on touch (finePointer()) but should still show a nice static/auto-animated state.
  Respect reduced(): skip or simplify motion. Never throw: guard WebGL context creation (fallback to CSS gradient if null).
  Do not touch document.body styles or html attributes. If you need a fixed overlay (cursor, modal, toast), append it inside root
  or to document.body and REMOVE it in cleanup; scope fixed cursors to only act while pointer is over root.
  Scroll-driven demos: the stage is a scroll container you create inside the demo (e.g. `.ma-<id> .viewport{height:420px;overflow:auto}`),
  so scroll effects are tied to that inner scroller, NOT the window (the docs page has many demos).
  Mobile perf target: Samsung A20 (slow). Keep DPR capped at 1.5 for canvas/WebGL, particle counts modest, no layout thrash in loops.
- react.jsx (strongly encouraged): a copy-paste React version (function component, hooks, same class names so style.css works,
  or Tailwind classes with arbitrary values). Import helpers from "./core" when needed. Keep it honest and runnable.

## Sections (use exactly these ids)
foundations, physics, gestures, scroll, text, transitions, effects, lighting, styles, svg, backgrounds, cursors, inputs, navigation, data, overlays, feedback, spatial, sound

## Testing (mandatory, until all pass)
  ./tools/test.sh <id> [<id> ...]
It loads tools/harness.html?c=<id> at desktop, mobile (touch) and reduced motion, moves/clicks/scrolls, unmounts, and fails on any
console error, page error or failed request. Screenshots go to tools/shots/<id>-desktop.png and -mobile.png: LOOK at them
(read_file) and fix anything ugly, clipped, overlapping, or unreadable. Iterate until every component passes and looks premium.

## Do not
- Edit css/atlas.css, js/core.js, tools/*, or other agents' components. (If you truly need a core helper, implement it locally in your script.js.)
- Use any network resources or npm packages in components.
- Write a site/index page — the docs shell is built separately and renders your files.
