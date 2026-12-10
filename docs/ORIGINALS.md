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
22. tape-measure — Tape Measure Input: a length input as a spring-loaded steel tape; the blade lags the hand, the case lock bites on release, Retract lets the spring slap the hook home with two damped bounces. Use: shelf/curtain/frame configurators, size pickers.
23. rotary-dial — Rotary Dial PIN: finger-wheel with a finger stop; haul a hole clockwise to the stop, a constant-speed governor returns the plate and registers the digit. Use: vault/door/parental-lock codes.
24. combination-dial — Combination Dial: a PIN/unlock input on a safe dial; knurled flywheel with friction coast and a sinusoidal detent per number, digits register on direction reversals (right–left–right), bolts retract and the door swings on success, dull thunk + shake on a wrong combo. Use: private notes, key vaults, parental gates.
25. thermometer-progress — Thermometer Progress: a liquid-in-glass goal meter; value is heat, liquid follows through thermal lag (fast warm, slow cool) on an under-damped column so it runs a little hot then settles, meniscus flattens advancing / deepens receding, bulb glows while heating, glint at the goal. Use: fundraising, savings, upload progress.
26. typewriter-carriage — Typewriter Carriage: a message field that is the machine; fixed strike point, carriage on an escapement spring (stiff, underdamped step; heavy glide on return with a thunk), typebar swings from its slot in the basket, per-glyph baseline error / tilt / ink density, margin bell 7 chars early, Enter = lever throw + platen line feed, Backspace = back up + x-strike ghost. Real <textarea> stays the value (IME, paste, caret all work). Opt-in Web Audio clack/bell/ratchet. Use: contact form message, note composer, guestbook.
27. seismograph-activity — Seismograph Activity: heartbeat monitor drawn by a pen on a swinging arm (true arcs) over a rotating paper drum (cylindrical projection, cos φ shading); pen = damped 7 Hz mass-spring driven by OU-noise hum and P-wave + S-wave coda per event; speed-thinned ink with bleed, 10 s clock-relay timing marks, lime flags for spikes ≥ 0.3, hover/drag/arrow scrub with timestamps. Knock the table or call push(value). Use: server activity / uptime / queue heartbeat.
28. pendulum-scheduler — Pendulum Scheduler: a meeting-time picker on a regulator clock; drag the bob and let go, a damped pendulum (θ'' = −g/L·sin θ − γθ') swings and every pallet release of the escapement jumps the hands one 15-minute slot (taken slots skipped, energy lost per tooth), so the size of the swing is the amount of time; locks and announces when it can no longer escape. Use: booking/meeting times.
29. pulley-elevator — Pulley Elevator: a hand-hauled freight lift as section nav; pull the verlet hand rope to hoist the cage (counterweight opposite, slack sags, rope swings), underdamped ride that overshoots until the floor's brake pawl bites with a clunk and rope hum, then the scissor gate concertinas open on the section. Use: long-page / multi-step section navigation.
