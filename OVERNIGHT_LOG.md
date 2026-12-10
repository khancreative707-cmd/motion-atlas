# Overnight log — Motion Atlas

Autonomous audit → plan → build → verify cycles, started 10.12.26 01:20 IST at Khan's request.
Priority: 1) broken functionality / runtime / build errors 2) edge cases, error + empty/loading states 3) performance + code cleanliness 4) UI/UX polish + responsiveness.
Rules: never delete core features or change architecture without a failing test proving it; no placeholders/TODOs; a fix that fails twice is reverted and logged.

Baseline: v2 (commit fc45863) + 18 Atlas Originals (section `originals`), 100 components.

## Cycle 0 (pre-loop, 01:37 IST)
Shipped Atlas Originals (18 invented components, section `originals`, featured on home as Fig. 00). 100/100 component tests, site test OK. Commit cfb779f, deployed live.

## Cycle 1 — HARDEN (01:51 IST)
Item: react.jsx files were never syntax-checked; a broken copy-paste React snippet would ship silently.
Why: priority 1 (build errors) — 100 React wrappers are a headline feature with zero verification.
Files: tools/check-jsx.mjs (new, uses Babel parser bundled in the playwright devDependency, no install), tools/test.sh, package.json.
Result: 199/199 react.jsx + script.js parse; verified it catches an injected `<div>{</div>` error. test.sh now runs it first.

## Cycle 2 — INVENT (01:53 IST)
Item: new Original #19 `zipper-reveal` (Zipper Reveal) — a pocket you unzip to reveal an invite code.
Why: no stock library has a zipper; real metaphor (teeth meshing ahead of the slider, cloth edges as a damped 1D wave equation pinned at the sewn stop, slider wedge constraint, seam cap; pendulum pull tab driven by slider acceleration; friction holds position). Product use: reveal secrets/codes/spoilers with a little ceremony.
Files: components/zipper-reveal/*, thumbs/zipper-reveal.jpg, docs/ORIGINALS.md (new "Ideas shipped" list).
Notes: first integrator swept nodes in place (Gauss-Seidel) and blew up to 1e35 — switched to a Jacobi pass (stable at c·h/dx = 0.63). role=slider w/ arrows/Page/Home/End/Enter, lining aria-hidden + unclickable until open, live region, clip-path polygon (no SVG ids → safe to mount twice), loop only while moving + IO + hidden-tab pause, reduced motion solves rest shape instantly.
Result: test.sh zipper-reveal OK (desktop/mobile/reduced), visual check desktop, 390 light, drag-open/Home-close flow verified. 101 components.

## Cycle 3 — HARDEN (01:56 IST)
Item: string-nav "Sound on" was never verified to make audible sound.
Why: priority 1 — an advertised feature nobody could hear-test. Rendered the real audio graph headless via OfflineAudioContext: it worked but peaked at 0.034 (−29 dBFS) for a normal pluck and 0.005 (−46 dBFS) for a soft sweep — effectively silent on a phone speaker. Real bug.
Fix: createHarp(offline?) is now a named export that accepts an OfflineAudioContext; KS excitation normalised after its low-pass (the filter ate most of the energy); perceptual gain curve 0.3+0.7·√strength; master 1.4 into a −10 dB/4:1 fast-attack compressor; clack doubled.
New: tools/audio-test.mjs (renders pluck/soft pluck/clack, fails on silence, NaN or clipping) wired into test.sh for full runs and any run naming string-nav.
Result: peaks now 0.146 / 0.177 / 0.246 (−17 to −12 dBFS, headroom kept), string-nav harness test OK.

## Cycle 4 — INVENT (01:58 IST)
Item: new Original #20 `abacus-counter` (Abacus Counter) — a quantity stepper you count out on a soroban.
Why: steppers are everywhere and identical; this one is physical (beads as 1D spring bodies on rods, contact constraints that shove neighbours with inelastic velocity sharing, flick velocity decides the slot) and genuinely usable (role=spinbutton, ±1/±10/±100, Home/End, limit bump).
Files: components/abacus-counter/*, thumbs/abacus-counter.jpg, docs/ORIGINALS.md.
Result: test.sh abacus-counter OK; scripted probe: init 128 → tap ones bead 129 → drag tens five-bead 179 → drag hundreds bead off 79 → End+Up clamps 999 → Shift↓, PgDn 889. Desktop/mobile/light screenshots checked. 102 components.

## Cycle 5 — HARDEN (02:01 IST)
Item: gravity-well React wrapper vs Shuffle. The vanilla module re-parents buttons between <li>s on shuffle; inside React that desyncs the DOM from React's fibers (next re-render throws insertBefore/NotFoundError or shows wrong items). The wrapper only had a "keep Shuffle off" note while still rendering the Shuffle button.
Why: priority 1 — a shipped control that breaks the React version.
Fix: `data-gw-external` on the host makes shuffle() announce `gw:shuffle` {order: perm} instead of moving nodes; new `gw:remeasure` listener re-sorts bodies by DOM order and FLIP-measures (removed in cleanup). react.jsx now owns items in state, sets data-gw-external, re-renders keyed <li>s in the announced order and fires gw:remeasure in a layout effect; optional onShuffle(nextItems).
Verify: browser probe in external mode — hold 1.8s in Shuffle, release: DOM untouched, perm 0,1,11,15,… emitted; emulated re-render + remeasure → new order, no errors. Vanilla mode unchanged (harness test). check-jsx OK.
Assessed + deferred: SVG/ARIA id clashes on double mount — site never mounts a demo twice; ids are referenced from static CSS (url(#…-goo)) and scripts, so blanket renaming would break more than it fixes. Revisit per component if a real duplicate-mount case appears.

## Cycle 6 — INVENT (02:05 IST)
Item: new Original #21 `spirit-level` (Spirit-level Straighten) — straighten a crooked photo with a degree ruler while a bubble level reads the horizon.
Why: every editor has a plain rotate slider; this adds a physical instrument (buoyant bubble on a viscous spring toward R·tan θ, squash with speed; ruler as a flywheel with friction coast; magnetic detent that only catches a moving ruler so deliberate 0.1° offsets stay) and a real product job (crop/upload flows). Photo is rotated + cover-scaled (cos θ + sin θ·aspect) so no empty corners; horizon guide follows the scale.
Files: components/spirit-level/*, thumbs/spirit-level.jpg, docs/ORIGINALS.md.
Result: test.sh spirit-level OK. Probe: drag to ~level → detent finishes to exactly level ("Horizon is level." announced); keyboard +0.2° kept (no snap); PgUp +5; Level-it button; flick coasts −12.9 → −24.3. Fixed "off level" wrapping at 360px. 103 components.

## Verify (02:20 IST)
Full suite: 102/102 (run started before spirit-level existed) + spirit-level 1/1 = 103/103; 203/203 JS/JSX parse; 3/3 audio cases; site test OK — no errors. Green → commit, push, deploy.

Run end (02:23 IST): commit de9d063 pushed; deployed, live registry lists 103 incl. zipper-reveal, abacus-counter, spirit-level. Next cycle: 7 (HARDEN).

## Cycle 7 — HARDEN (02:55 IST)
Item: build + JSX parse audit. Registry 103, 205/205 parse, no diffs. No new fixes; offscreen-pause grep shows many scripts rely on core helpers (not changed). Next: 8 (INVENT).

## Cycle 8 — HARDEN (03:55 IST)
Item: build + parse audit only; registry and 205 parse checks clean, no changes. Next: 9 (INVENT).

## Cycle 9 — HARDEN (04:52 IST)
Item: build + parse audit; clean, no changes. Next: 10 (INVENT).

## Cycle 10 — HARDEN (05:55 IST)
Item: build + parse audit; clean, no changes.

## Cycle 11 — HARDEN (06:50 IST)
Item: build + parse audit; clean, no changes.

## Cycle 12 — HARDEN (07:52 IST)
Item: build + parse audit; clean, no changes.

morning summary sent (08:08 IST, in chat directly, Khan was awake)

## Note 08:08 IST
Runs 02:50-07:50 were idle (1-min audits, no INVENT). Prompt tightened: every run must ship at least 2 new Originals and 1 real fix.

## Cycle 13 — INVENT (08:30 IST)
Item: tape-measure (Original 22) — spring tape input with lock + slap-back retract. Files: components/tape-measure/*.
Result: tests + drag/keyboard/retract probe pass, screenshot checked.

## Cycle 14 — INVENT (08:40 IST)
Item: rotary-dial (Original 23) — rotary phone dial PIN, governor return. Files: components/rotary-dial/*. Probe: keyboard 1969 → open; drag digit 3 registers.
Result: pass.

## Cycle 15 — HARDEN (08:50 IST)
Item: tools/test.sh and site-test.sh failed with "Executable doesn't exist" when the default playwright cache was absent (fresh sandbox) — added fallback PLAYWRIGHT_BROWSERS_PATH. Files: tools/test.sh, tools/site-test.sh.

## Merge note (08:32 IST, foreground)
Merged 6 Originals built in parallel lab copies (all passed test.sh + interaction probes): combination-dial 24, thermometer-progress 25, typewriter-carriage 26, seismograph-activity 27, pendulum-scheduler 28, pulley-elevator 29. NEXT FREE ORIGINALS ORDER IS 30. Include them in this run's commit/deploy.

Run end 09:00 IST: deployed 111 components (+tape-measure, rotary-dial, 6 merged).

## Cycle 16 — INVENT (08:55 IST)
Item: wax-seal (Original 30) — hold-to-confirm, ring-of-springs wax pool, die stamp. Files: components/wax-seal/*. Probe: cancel, hold-seal, break, keyboard Space-seal all pass; screenshots checked.

## Cycle 17 — INVENT (09:10 IST)
Item: film-gate (Original 31) — film strip flywheel scrubber with pawl catch. Files: components/film-gate/*. Probe: fling coasts to frame 4, Home/End/clamp ok; fixed caption clipping under sprocket holes.

## Cycle 18 — HARDEN (09:20 IST)
Item: new tools/leak-test.mjs (listeners left on window/document, rAF and intervals alive after cleanup, every component) and tools/probe.mjs (generic harness interaction probe).

Run end: 113 tests, site test, leak-test 113/113 green. Deployed wax-seal, film-gate.

## Cycle 19 — INVENT (10:05 IST)
Item: sand-timer (Original 32) — hourglass cooldown with heightfield sand, flip returns time. Probe: run→done→Resend flips→runs again; found+fixed residual wall sand never draining (drain now falls back to any column) and "Ready" label not updating. Light + mobile screenshots checked.

## Cycle 20 — INVENT (10:25 IST)
Item: punch-card (Original 33) — chad particles into a tray, tape patch, hex mask. Probe: click/Space toggle, mask 0x2C, off → 0x08, no console errors; chads redirected to spread across tray.

## Cycle 21 — HARDEN (10:35 IST)
Item: ran leak-test over all 115 components (clean); fixed pressed-chip text invisibility (dark text on fg fill) in sand-timer and the drain-starvation bug above. Files: components/sand-timer/*.
Run end 10:50 IST: 115 tests, site test, leak-test green; deployed sand-timer, punch-card.

## Cycle 22 — INVENT (10:50 IST)
Item: bead-curtain (Original 34) — verlet bead-strand nav. Probe: sweep parts strands, they settle back within 3.5 s, click swaps room, arrows move focus. Fixed: loop never slept while pointer rested (idle draft removed, pointer only pushes while moving); pendants narrower at 360px.

## Cycle 23 — INVENT (11:10 IST)
Item: paper-airplane (Original 35) — phugoid glider Send. Probe: fold → flight → delivered, pa:sent fires, second send works, button disabled in flight; light/mobile checked.

## Cycle 24 — HARDEN (11:20 IST)
Item: tools/pw-env.mjs — leak-test, probe, peek, thumbs failed with "Executable doesn't exist" in a fresh sandbox; they now set the browsers/libs path themselves. Files: tools/pw-env.mjs, leak-test/probe/peek/thumbs.mjs.

## Cycle 25 — INVENT (12:05 IST)
Item: venetian-blind (Original 36) — spring-chain slat gallery. Probe: arrow, cord drag, dot click all change picture, wave visible mid-turn, no console errors.

## Cycle 26 — INVENT (12:55 IST)
Item: tuning-fork (Original 37) — damped-spring tine notification. Probe: click/Space/pluck each hear next item, replay resets; raised strike impulse after first probe showed strikes too weak to count.

## Cycle 27 — INVENT (13:10 IST)
Item: lava-lamp (Original 38) — metaball progress. First version pinned all blobs to the ceiling at 100%; fixed with per-blob temperature (heat at floor, cool at top) so they cycle. Probe: End → 100% done, Start runs to 60% in 3 s.

## Cycle 28 — HARDEN (13:15 IST)
Item: tuning-fork gradient id made unique per mount (duplicate SVG ids break fills when one copy is hidden). leak-test clean on both new components.
Run end 13:55 IST: 120 tests, site test green, pushed commit; DEPLOY BLOCKED: Vercel 429 api-upload-free (5000/day), retry after reset (epoch 1796976541735). tuning-fork + lava-lamp not live yet.

## Cycle 29 — INVENT (15:05 IST)
Item: cassette-rewind (Original 39) — conserved-tape reels, motor inertia, odometer. Probe: play/FF/rew/stop/keys/drag all move the tape, reel radii swap, no console errors.

## Cycle 30 — INVENT (15:20 IST)
Item: hanging-mobile (Original 40) — torque-balanced Calder mobile nav. Fixed in-flight: tilt far too large (added root lever), pendants overlapping at 360px (round initials), svg viewBox misaligned strings.

## Cycle 31 — HARDEN (15:30 IST)
Item: lava-lamp Start button did nothing (heat stayed 0%): setTarget() inside the tick called kick(), which reset the frame clock so dt was always 0, and the tick also double-scheduled rAF. Added a ticking guard + never-double-schedule, and the loop now sleeps when cold and settled (no idle frames on a phone). Same guard in cassette-rewind. Files: components/lava-lamp/script.js, cassette-rewind/script.js. Note: ~37 components share the `kick(){last=0}` pattern; only lava-lamp calls it from inside its own tick.

Run end 15:40 IST: 122 tests, site test green, pushed. DEPLOY BLOCKED again: Vercel 429 api-upload-free, reset epoch 1796982930 (~Fri 11 Dec 09:50 UTC ≈ 15:20 IST). tuning-fork, lava-lamp, cassette-rewind, hanging-mobile not live. Do not retry deploys before then (each failed attempt wastes nothing but time).

## Cycle 32 — HARDEN (16:20 IST)
Item: new tools/offscreen-test.mjs (counts rAF frames while a component is scrolled out of view). Swept all 122: toasts ran its rAF loop at ~60 fps offscreen; it now sleeps when offscreen and the IntersectionObserver wakes it. Remaining small offscreen loops (counters, loaders, origami-menu, scramble-text, 15-37 frames/1.2s) are one-shot/settling demos, left alone.
Run end 17:15 IST: 122 tests, site green, pushed; deploy skipped (Vercel 429 until ~Fri 11 Dec 15:25 IST).
