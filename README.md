# Motion Atlas

A cinematic, code-first design & motion library. OKLCH design tokens, real spring physics, scroll-driven choreography, kinetic type, WebGL shaders and 80+ accessible components — every one a live demo with copy-paste HTML/CSS/JS and a React port. Zero dependencies.

**Live:** https://motion-atlas-jade.vercel.app

## What's inside

| Layer | Where | What |
|---|---|---|
| Tokens & themes | `css/atlas.css` | `--ma-*` colour (OKLCH), fluid type, 4px spacing, radii, layered shadows, easing curves, CSS `linear()` springs, durations, z-layers. Themes: `dark` (default), `light`, `dim`, `contrast`; re-tint everything with `--ma-hue`. Utilities (`.ma-glass`, `.ma-bento`, `.ma-stagger`, `.ma-press`…) and reduced-motion fallbacks. |
| Motion engine | `js/core.js` | ~3kb: `spring()` + presets (snappy, bouncy, gentle, heavy, wobbly), `springToLinear()`, `loopWhileVisible()`, `reduced()`, `relPointer()`, `finePointer()`, `lerp/clamp/mapRange`. |
| Components | `components/<id>/` | `demo.html` · `style.css` (scoped to `.ma-<id>`) · `script.js` (`export default mount(root) → cleanup`) · `react.jsx` · `meta.json` |
| Token data | `tokens/tokens.json` | Every token as JSON, per theme — for Figma, Style Dictionary or AI agents. |
| CLI | `cli/bin/atlas.js` | Copies components into your project. |
| Docs site | `index.html`, `css/site.css`, `js/site.js` | Hash-routed, lazy demo mounting, code tabs with copy, ⌘K search, filters, themes. |

Categories: Foundations · Physics & Easing · Gestures · Scroll-Driven · Kinetic Type · Layout & Page transitions · Shaders & Generative · Light & Glass · Design Languages · SVG & Icons · Backgrounds · Cursors · Inputs · Navigation · Data & Surfaces · Overlays · Feedback · 3D & Spatial · UI Sound.

## Use it

```html
<link rel="stylesheet" href="css/atlas.css">
<body class="ma-root" data-theme="dark">
```

Add components with the CLI (no npm publish needed — runs straight from GitHub):

```bash
npx github:khancreative707-cmd/motion-atlas add magnetic-button spotlight-border
npx github:khancreative707-cmd/motion-atlas list
```

This writes `./motion-atlas/atlas.css`, `core.js` and one folder per component. Then:

```js
import mount from "./motion-atlas/spotlight-border/script.js";
const stop = mount(document.querySelector(".ma-spotlight-border"));
// stop() on unmount / route change
```

Or open any component on the site and copy the HTML / CSS / JS / React tabs.

## Principles

- Springs for anything the hand touches; release velocity carries into the spring.
- Ease-out to enter, quicker ease-in to leave. UI feedback < 300ms.
- `prefers-reduced-motion` turns movement into opacity and stops loops.
- Only pay for what's visible: loops pause offscreen, WebGL caps DPR at 1.5, heavy demos wait for a tap on phones.
- Accessible by default: real buttons and inputs, WAI-ARIA roles, keyboard paths, focus traps in overlays.

## Develop

```bash
npm i                      # playwright, only for tests
node tools/build.mjs       # regenerate registry.json + tokens/tokens.json
node tools/thumbs.mjs      # render card thumbnails
node tools/test.mjs [ids]  # per-component test: desktop, mobile, reduced motion, no console errors
node tools/site-test.mjs   # whole-site test: every route + component page, copy buttons, palette
```

Adding a component: read `docs/CONTRACT.md`, create `components/<id>/`, run the tests, then `node tools/build.mjs`.

MIT © Mohamed Furkhan
