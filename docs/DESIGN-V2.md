# >>> PIVOT (23:55): KHAN'S OWN TASTE OVERRIDES THE EMBER PALETTE BELOW <<<
Source: his portfolio (mohammedfurkhan.vercel.app) and its reference killermy.ch. Tokens in css/atlas.css are ALREADY switched — re-read it.
- Palette = ink + paper + ONE lime signal. Dark: canvas #131311, surface #1c1c19, fg paper #f2f1ea, muted #b3b0a4/#8a877b, hairlines ~#2a2a26.
  Light: paper #f6f4ef, panel #fdfcf9, ink #171714, muted #6f6d64, line #e4e1d6. Signal lime #d0ff41 (`--ma-signal`) is a FILL
  (highlight bar, active pill, a dot, the one CTA) and text on it is ALWAYS ink #171714. In light theme never use lime as text;
  use `--ma-brand` (olive, text-safe). `.ma-hl` = lime marker highlight on words. Green #35c26e/#3dd97c only for "live" status dots.
  ZERO ember/orange/purple UI accents now (photos may stay warm — that's fine).
- Type: Fraunces (display serif, opsz 144, 500–640, italic for moods/asides) for big headlines; Inter for UI/body; Geist Mono (`--ma-font-mono`)
  for labels/data, uppercase, tracking .06–.14em, 11–13px. Big hero words 56–112px.
- Shapes: cards 24px radius, 1px hairline border, panel bg, generous padding clamp(26px,4vw,56px); pills 999px; rows 12px. Calm, flat-ish,
  paper-like; depth from hairlines + soft shadow, not glow. Hover lifts -3px; press scale(.965) .14s; ease cubic-bezier(.23,1,.32,1).
- Captions pattern: under/atop a card → left "**Title** · *a dry aside*", right mono meta ("4 live · 1 soon", "updated 02.12.26").
  Mono eyebrows like "INDEX · 5 BUILDS". Rows with dotted leaders + mono tags. Numbers as "001 / 018".
- Copy voice: lowercase-ish, wry, confident ("it does nothing, beautifully", "every dot equally unqualified"). Dates dd.mm.yy.
- Motion: blur-in reveals (blur 9px + 14px up → .46s), view-transition blur, circular clip-path wipes, magnetic round buttons,
  drag-to-spin rings with damping, letter-by-letter typing. Restraint > spectacle.
- Still use the real photos in /assets/img where pictures belong, and the .ma-scene kit, but tone the scene down (calm paper/ink).
The rest of this file still applies except where it says ember.

# Motion Atlas v2 — art direction (the client said v1 "looks too generic")

## What was wrong in v1 (do not repeat)
- Everything was the same default AI-violet on near-black. Purple gradient blobs everywhere = generic.
- Small UI floating in a huge empty dark stage. Compositions didn't fill or design the frame.
- Flat purple pill buttons, Bootstrap-ish cards, timid type (14px titles), no scale contrast.
- Fake "images" = blurry gradient squares. No texture, no material, no real light.

## The v2 look: "Atlas Noir" — editorial, cinematic, tactile
Think: Linear's precision + an Apple product page + a printed photography magazine + Teenage Engineering hardware.
1. **Palette.** Warm graphite neutrals and bone-white type (tokens already changed in css/atlas.css — re-read it).
   ONE signal colour: ember (`--ma-brand`, hue 42). Ice (`--ma-accent`) only as a rare cool counterpoint.
   Use colour sparingly: ~90% neutral, ember for the one thing that matters (active state, a dot, a hairline, a number).
   NEVER introduce purple/violet/pink gradient blobs. Status colours only for status.
2. **Typography with contrast.** Mix big tight sans (Inter, 560–640 weight, tracking -0.04em) with editorial serif italic
   (`--ma-font-serif`, Fraunces variable — use opsz 144, weight 500–640, use `<em>` inside `.ma-display-mix` or `.ma-serif-i`) for one or two words.
   Mono micro-labels (`.ma-label`, `.ma-index`): uppercase, tracked, 10–11px, e.g. "01 — MAGNETIC", "FIG. 3", "48.2K".
   Strong size jumps: a 40–72px headline next to 11px labels. Use `clamp()`/container units so phones still work.
3. **Compose the frame.** Every demo root should be a designed scene that fills the stage edge to edge:
   add class `ma-scene` to your root (hairline grid, vignette, grain), put corner meta with `.ma-scene-meta.tl/.tr/.bl/.br`
   (index number, component name, a live value, a hint like "MOVE CURSOR"), and optional `.ma-crosshair` marks.
   Use asymmetric editorial layouts: headline left / object right, or a centred hero object with captions around it.
   The interactive thing must be big and confident (hero scale), not a tiny widget in the middle.
4. **Real imagery.** Premium photos live in `/assets/img/` (absolute paths; always use the `-sm.webp` variant for anything
   rendered < 500px wide, the full `.webp` only for big hero areas, add `loading="lazy" decoding="async"` and width/height):
   chrome (liquid chrome + ember swirl, black bg) · concrete (brutalist building, blue hour, ember window) · dunes (black dunes, amber light)
   forest (misty pines, dawn) · glass (frosted glass panels, ember light) · night (rainy neon street, teal/ember) · ocean (aerial waves at dusk)
   sculpture (portrait: vase on plinth, spotlight) · hall (portrait: figure in vast concrete hall, light shaft) · silk (ember silk on black)
   stars (milky way over ridge). Use them for cards, galleries, carousels, lightbox, holo cards, distortion, glass backgrounds,
   before/after (e.g. same image graded vs raw via CSS filter), etc. Prefer real photos over gradient "art" wherever a picture belongs.
   In CSS use `url("/assets/img/…")` (absolute).
5. **Material & light.** Layered surfaces: `.ma-material`, `.ma-bezel` (device-like double border), 1px inner top highlights,
   soft long shadows, specular edges, subtle grain. Buttons: `.ma-btn-ember`, `.ma-btn-bone`, `.ma-btn-quiet` (in atlas.css) or
   your own equally refined ones. Glass should look like real frosted glass over a real photo.
6. **Motion feel.** Keep all existing behaviour and physics; refine timing to feel expensive: slower, longer settles on big things
   (600–1000ms with --ma-ease-out / springs), crisp 120–200ms on small feedback. Add one delightful detail per demo if missing.
7. **Light theme** must look like a printed magazine page (paper canvas, ink type, ember accent) — tokens handle most of it;
   don't hard-code dark backgrounds except deliberate pieces (CRT, code window, shader canvases).

## Rules that still apply
Everything in docs/CONTRACT.md (scoping `.ma-<id>`, keyframe prefixes, cleanup, reduced motion, no network except /assets/img,
mobile perf on a Samsung A20). Keep each component's id, files, a11y and behaviour; update meta.json description/usage if the
demo content changed, and keep react.jsx in sync with class names/markup. Run ./tools/test.sh <ids> until all pass and LOOK at
tools/shots/*.png for every component (desktop AND mobile) — judge them against this document, iterate until each one would
look at home on an Awwwards site-of-the-day. Also check `?theme=light` once per component via the harness if you can.
