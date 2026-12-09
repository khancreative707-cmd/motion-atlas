# Atlas Originals — brief (Khan, 10.12.26 00:50: "legend level, not a generic library — invent your own designs and motions")

Section id: `originals` (already registered in js/site.js SECTIONS, listed first). meta.json: `"section": "originals"`, `"order": 1..18`,
tags include `original`. Each piece MUST be an interaction that does not exist as a stock component in Framer/Aceternity/Magic UI/shadcn/Motion.
If your idea starts drifting toward something common (spotlight cards, marquee, tilt, magnetic button, aurora), push it further until it isn't.

Every Original must have:
1. A concept name + one-line thesis in meta.json `description` ("why this is new").
2. A real physical/material metaphor simulated properly (verlet, 1D wave eq, fluid-ish, field lines, ink diffusion…), not just a CSS transition.
3. A composed editorial scene in the house style (docs/DESIGN-V2.md PIVOT section: ink/paper, lime #d0ff41 fill with ink text, Fraunces, Geist Mono, hairline 24px cards, wry captions, /assets/img photos).
4. A practical reason to exist in a product UI (navigation, feedback, loading, theming, onboarding…) — say it in `usage`.
5. Works with touch (A20 phone: 360px, low-end GPU → cap particles / DPR ≤ 1.5, pause offscreen with IntersectionObserver, pause on hidden tab).
6. prefers-reduced-motion: a calm, still-meaningful version.
7. Everything in docs/CONTRACT.md (scoped .ma-<id>, prefixed keyframes, mount(root) returns cleanup, no network except /assets/img, react.jsx wrapper).
8. Sound only if opt-in via the site's sound toggle pattern (see components/ui-sounds) — off by default.
Run `./tools/test.sh <ids>` until it passes; inspect desktop + mobile + light screenshots and fix what looks off. Only touch your own component folders.

## Ideas shipped
1–18. ink-bleed, thread-stitch, stamp-press, string-nav, tide-text, tension-slider, iron-filings, gravity-well, dust-settle, origami-menu, receipt-toast, blueprint-loupe, sundial-theme, shutter-scroll, light-leak, gesture-glyphs, breathing-layout, liquid-type-cursor (launch set).
19. zipper-reveal — Zipper Reveal: a pocket you unzip; slider on interlocking teeth, fabric edges as a tensioned 1D wave equation pinned at the stop and wedged by the slider, pendulum pull tab, friction holds position. Use: invite codes, API keys, spoilers.
20. abacus-counter — Abacus Counter: a 0–999 quantity input on a soroban; beads are 1D spring bodies with contact pushes and inelastic clacks, tap flicks / drag slides, friction picks the slot on release. Use: tickets, prints, seats, tips.
21. spirit-level — Spirit-level Straighten: photo straighten tool; buoyant bubble in a curved vial (viscous spring to R·tan θ, speed-stretch), flywheel degree ruler with friction coast and a magnetic level detent, cover-scaled rotation. Use: crop/upload editors.
