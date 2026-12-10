# Motion Atlas v3 — "Ember Glow" (docs SITE SHELL only)

Scope: `index.html`, `css/site.css`, `js/site.js`. Components keep their own look (DESIGN-V2.md + CONTRACT.md still govern
`components/<id>/`). The shell defines its own `--e-*` variables so nothing in `css/atlas.css` (which demos depend on) changes.

Reference: a molten-orange "Velocity" landing page — near-black warm canvas, horizon glow bloom, rim-lit glass cards,
pill eyebrows over centred light-weight titles, orange pill CTAs, orange gradient footer slab. Goal: premium feel.

## 1. Tokens (shell)
| token | dark (default) | light (warm cream) | use |
|---|---|---|---|
| `--e-bg` | `#0b0806` | `#f8f0e5` | page canvas |
| `--e-bg-2` | `#120c08` | `#f2e6d6` | hero / sunken panels |
| `--e-card` | `#140d09` → `#0e0906` gradient | `#fffaf3` → `#fbf1e4` | glass cards |
| `--e-fg` | `#f7efe7` | `#22150c` | headings, primary text |
| `--e-muted` | `#b9a797` | `#6a5444` | body text (≥ 7:1 dark, ≥ 6:1 light) |
| `--e-subtle` | `#8d7a6b` | `#86705f` | meta, labels |
| `--e-line` | `rgb(255 170 110 / .11)` | `rgb(140 70 20 / .14)` | hairlines |
| `--e-line-2` | `rgb(255 170 110 / .22)` | `rgb(140 70 20 / .26)` | strong hairlines, ghost pills |
| `--e-orange` | `#ff6a1a` | `#e85a10` | the signal |
| `--e-amber` | `#ffb066` | `#ff9a4a` | highlights, rim hot-spots |
| `--e-deep` | `#3a1406` | `#ffd9b8` | bloom falloff |
| `--e-text-accent` | `#ff9a52` | `#b8460a` | orange used as TEXT (contrast-safe) |

Dim / high-contrast theme buttons still exist; dim maps to the dark ember shell, contrast drops glows and lifts text to white.

## 2. Type
- Sans: self-hosted **Inter Variable** (`fonts/inter-var.woff2`). Headings weight **300**, tracking **-0.035em → -0.045em**
  on big sizes, line-height 1.02–1.08. Body 15–16px / 1.6, muted. UI 13–14px weight 450–550.
- Mono: **Geist Mono** for counts, file names, code, kbd. Never uppercase-tracked "magazine" labels any more.
- Eyebrow = small pill: 1px rim, 11.5px, glowing orange dot or tiny "New" chip, centred above section titles.
- Section title pattern: eyebrow pill → 300-weight title (clamp 30–52px) → one muted sentence, all centred.

## 3. Glow recipes
- **Horizon bloom** (hero, CTA): stacked radial ellipses at the bottom edge: amber core `#ffb066` → `#ff6a1a` → `#3a1406` → transparent,
  plus a 1px hot horizon line. Breathes (scale/opacity, 7s) and drifts with the pointer (translate, max 14px).
- **Rim-lit glass card** `.gc`: dark vertical gradient fill, 1px `--e-line` border, a masked border layer (`::before`)
  painted with a top-light/bottom-orange gradient, and a pointer-tracked hot spot `radial-gradient(at var(--mx) var(--my))`
  that fades in on hover. Inner top highlight `inset 0 1px 0 rgb(255 210 170 / .06)`. Bottom ember bloom (`::after`) for featured cards.
- **Featured edge**: same masked border at full strength (`#ffb066` → `#ff6a1a`) + outer glow `0 0 40px -8px rgb(255 106 26 / .55)`.
- **Glow orb** (icons): 56px circle, radial `#ffb066` core → `#ff6a1a` → `#3a1406`, 1px amber ring, outer bloom, white glyph.
- **Primary pill**: `#ff8240 → #e0500c` gradient, white text, inset top highlight, orange outer glow; sheen sweeps on hover.
- **Ghost pill**: transparent, 1px `--e-line-2`, hover → orange rim + faint inner glow.
- **Dotted grid**: `radial-gradient(rgb(255 190 140 / .16) 1px, transparent 1.4px)` 22px, masked to an ellipse.
- **Footer slab**: rounded-top slab, `linear-gradient(180deg, #ff7a2a, #c2410a 55%, #5a1c06)` + top radial highlight, dark ink text.

## 4. Motion list (all transform/opacity/filter on small layers; all off under reduced motion)
1. Hero horizon glow breathing (CSS, 7s alternate) + pointer parallax on the glow & grid (rAF-throttled, fine pointers only).
2. Headline word-by-word blur-up reveal (blur 10px + 18px rise → 0, 70ms stagger).
3. Animated component counter (eyebrow + stats) easing to `registry.length`.
4. Staggered scroll reveals via IntersectionObserver (`[data-rv]`, 60ms stagger, blur 6px + 16px rise).
5. Pointer-following rim glow on every `.gc` / `.c-card` (CSS vars `--mx/--my`, one delegated listener).
6. Pill buttons: sheen sweep on hover, glow swell, subtle magnetic pull (max 5px via `translate`), press scale .965.
7. Originals rail: scroll-snap, centre card gets featured glow + scale 1 (others .93, dimmed), arrow buttons + dots.
8. Section ticker: infinite marquee of section names; paused when offscreen or tab hidden.
9. FAQ: grid-rows 0fr→1fr height animation, active item gets a glowing orange rim; one open at a time.
10. Route transitions: View Transitions API (fade + 6px blur), fallback = plain swap.
11. Footer slab rises in (translateY 40px → 0, opacity) when it enters the viewport.
12. Demo frame: glowing rim brightens on hover; code tab indicator is an orange pill that springs between tabs.

Performance rules (Samsung A20): no WebGL in the shell, no backdrop-filter on scrolling cards (only topbar/palette),
blur filters only on one-shot reveals, loops paused via IO + `visibilitychange`, `content-visibility` not needed.

## 5. Light theme
Warm cream canvas, white-cream cards with orange rim, the bloom becomes a soft peach-to-orange sunrise, primary pill stays orange,
orange text uses `--e-text-accent` (#b8460a) for contrast. Footer slab stays orange (it reads as the brand moment in both themes).
