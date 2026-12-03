# JungleFun Product Design System

This document is the source of truth for the JungleFun theme in this repository. It reconciles the
official MonkeDAO brand kit with the product-specific `MonkeDAO x MagicBlock` presentation and the
production artwork supplied in `/Users/dhruvjain/Downloads/magicblock`.

Last reviewed: 2026-07-31

## Design authority

When references disagree, use this order:

1. Product behavior and accessibility requirements in the application.
2. Official [MonkeDAO brand kit](https://monkedao.io/brand-kit) for the base palette, logo contrast,
   and type-family intent.
3. `MonkeDAO x MagicBlock.pptx` for the JungleFun product identity and campaign art direction.
4. Homepage and gacha reference screenshots for composition.
5. Standalone layered assets for the final implementation.

Reference screenshots are visual targets, not assets to ship. Text remains live HTML, pack art remains
separate from its background, and controls remain real interactive elements.

## Product identity

- Product name: **JungleFun**
- Accessible brand label: **JungleFun**
- Compact visual wordmark: supplied `森` mark followed by `FUN`
- Campaign: **Five Years of Monkes**
- Product proposition: on-chain NFT pack opening with verifiable randomness
- Voice: adventurous, direct, playful, and credible; avoid casino language and unsupported claims
- Primary CTA copy: **Open packs**

`Monkepond` is a legacy working name and must not appear in customer-facing navigation, metadata, or
marketing copy. Internal storage keys and on-chain program labels may retain the old name when
renaming would create a migration or compatibility risk.

## Visual direction

The experience is a dark, cinematic jungle interface with restrained surfaces and bright, deliberate
gold emphasis. The pack artwork is the hero. UI decoration must not compete with it.

Use:

- near-black, subtly green page and panel surfaces;
- deep jungle green for secondary emphasis;
- MonkeDAO yellow for selection, focus, and primary actions;
- ivory for readable text and quiet light surfaces;
- light green for success and positive state;
- thin, low-contrast borders and modest radii;
- uppercase labels with measured tracking;
- atmospheric art only in campaign and gacha-stage regions.

Avoid:

- the previous blue-gray/cyan application palette;
- generic neon gradients;
- glowing every panel or text label;
- using red as the gacha/navigation accent;
- baking headings, body copy, or buttons into background images;
- presenting two visual wrappers as distinct on-chain products unless their inventory or configuration
  is actually distinct.

## Color system

Official MonkeDAO brand colors:

| Role | Hex | Usage |
| --- | --- | --- |
| Dark green | `#184623` | Secondary brand surface and deep green emphasis |
| Green | `#4A8F5D` | Supporting accents and data visualization |
| Light green | `#86C994` | Success, connected state, positive value |
| Yellow | `#FFC919` | Primary CTA, selection, active navigation, focus |
| Ivory | `#F3EFCD` | Primary text and warm light surface |
| White | `#FFFFFF` | High-contrast utility use only |
| Dark blue | `#0033A1` | Reserved MonkeDAO brand color; not part of the jungle campaign UI |
| Blue | `#2F8DCC` | Reserved MonkeDAO brand color; not part of the jungle campaign UI |
| Light blue | `#90C6EA` | Reserved MonkeDAO brand color; not part of the jungle campaign UI |

Application semantic tokens:

| Token | Dark theme | Light theme | Intent |
| --- | --- | --- | --- |
| Background | `#0B100D` | `#F3EFCD` | Page canvas |
| Foreground | `#F3EFCD` | `#101711` | Primary text |
| Card | `#111713` | `#FFFDF0` | Raised surface |
| Panel | `#0E1511` | `#F8F4D9` | Subtle grouped surface |
| Muted | `#1A241D` | `#E7E1BE` | Quiet fill |
| Muted foreground | `#A9B2A8` | `#526056` | Secondary text |
| Primary | `#FFC919` | `#184623` | Action and selection |
| Primary foreground | `#10140E` | `#F3EFCD` | Text on primary |
| Accent | `#86C994` | `#4A8F5D` | Supporting highlight |
| Border | `#2B342E` | `#C9C3A5` | Structural separation |
| Destructive/down | `#D96C65` | `#A33C38` | Error and negative market state only |

Yellow is not body text on ivory and ivory is not small text on yellow. Interactive combinations must
meet WCAG AA contrast; use the dark foreground on yellow and ivory buttons.

## Typography

The official MonkeDAO kit specifies Roc Grotesk and Space Grotesk. The supplied product presentation
also references ITC Franklin Gothic LT and Poppins for campaign layouts. Roc Grotesk and ITC Franklin
Gothic LT are not supplied as licensed webfont files.

Production decision:

- Use **Space Grotesk** for body, UI, labels, and headings.
- Use weight, width, casing, and tracking to create the condensed campaign hierarchy.
- Keep numeric values tabular.
- Do not fetch an unlicensed font from a third-party CDN.
- If licensed Roc Grotesk or ITC Franklin Gothic webfont files are supplied later, self-host them and
  change the heading token only after checking layout and bundle impact.

Type hierarchy:

| Role | Treatment |
| --- | --- |
| Campaign heading | 700, uppercase, tight line-height, slightly negative tracking |
| Page heading | 700, sentence or title case, tight tracking |
| Section label | 600–700, uppercase, `0.08em`–`0.14em` tracking |
| Body | 400–500, normal casing, comfortable line-height |
| Numeric/data | 500–600, tabular numerals |

Monospace is reserved for public keys, signatures, hashes, and code-like technical values. It is not
the default brand font.

## Logo usage

The supplied `LOGO_BLACK`, `LOGO_GOLD`, and `LOGO_WHITE` files are the JungleFun `森` mark.

- Use the gold SVG on dark backgrounds.
- Use the black SVG on ivory/light backgrounds.
- Use the white SVG only when gold has insufficient contrast or when a monochrome lockup is required.
- Prefer SVG over the 1042 × 1042 PNG exports.
- Preserve the SVG view box and proportions; do not stretch, rotate, outline, or add a container shape.
- Pair the mark with `FUN` in navigation when the available width permits.
- Accessible text is always `JungleFun`, not the literal character name.

The SVG gold is the authored logo asset and may retain its supplied fill. UI yellow still uses the
official `#FFC919` token.

## Supplied asset review

Thirty non-Excel files were reviewed. `Gacha NFT Collections.xlsx` was intentionally excluded.

### Pack masters

| File | Size | Decision |
| --- | --- | --- |
| `Monke Pack/PACK_1.png` | 1200 × 1800 RGBA | Default JungleFun gacha pack |
| `Monke Pack/PACK_2.png` | 1200 × 1800 RGBA | Five Years of Monkes homepage campaign pack |

`Home page banner/PACK_2.png` is byte-for-byte identical to `Monke Pack/PACK_2.png`; keep only one
production copy.

### Homepage

| File | Size | Decision |
| --- | --- | --- |
| `Home page banner/Home page banner.png` | 1230 × 445 | Composition check only; contains the pack |
| `Home page banner/Home page banner_ BACKGROUND.png` | 1230 × 445 | Production hero background |
| `Home page banner/PACK_2.png` | 1200 × 1800 RGBA | Duplicate of the pack master; reserved campaign asset |
| `Home page banner/Reference.png` | 1598 × 590 | Layout and copy reference only |

The root campaign page uses the background-only image with live heading, body, and CTA. The separate
pack master remains available to collection cards and future Five Years campaign placements. Keeping
the root hero free of a foreground pack makes its message and direct gacha entry point dominant while
preserving responsive cropping, accessibility, and future copy changes.

### Gacha page

The 590 × 384 exports match the original website slot but are too small for high-density desktop
displays. Their 1179 × 768 counterparts are the default source.

| File family | Decision |
| --- | --- |
| `Box ONLY` | Use the high-resolution version as the stage background |
| `JUNGLEFUN` | Composition check; build the same layer from the stage plus pack master |
| `FIVE YEARS OF MONKES` | Alternate composition check |
| `JUNGLEFUN PACK_` | Alignment reference; the full pack master is more flexible |
| `FIVE YEARS OF MONKES - PACK_` | Alignment reference; the full pack master is more flexible |
| `Reference.png` | Desktop layout reference only |

The current on-chain configuration exposes one actual pack. The UI therefore presents the default
JungleFun wrapper as one product. The Five Years wrapper may be used in campaign artwork, but it must
not be presented as a second pack with independent odds or inventory until the product model supports
that distinction.

### Presentation

`MonkeDAO x MagicBlock.pptx` contains eight full-slide visual references:

1. JungleFun identity exploration, font callouts, palette, and navigation.
2. The two pack masters together.
3. Green-accent gacha composition.
4. Yellow-accent gacha composition.
5. Homepage banner and font annotations.
6. Ivory-accent gacha composition.
7. Expanded pack and palette exploration.
8. Mood board and official color references.

The gacha screenshots are direction, not pixel specifications. Current application data, states,
wallet behavior, accessibility, and responsive behavior remain authoritative.

### Animation candidates

All seven files are approximately five seconds:

| File | Encoding | Size | Review |
| --- | --- | --- | --- |
| `Animations/0731(2).mp4` | 1920 × 1080 HEVC | 5.17 MB | JungleFun pack swarm; opening frames include an unsuitable captured/glitch-like region |
| `Animations/0731(4).mp4` | 1920 × 1080 HEVC | 4.95 MB | Clean Five Years pack convergence; strongest candidate |
| `drafts/...2588_0.mov` | 3840 × 2160 H.264 | 25.87 MB | High-resolution source of the Five Years convergence |
| `drafts/...2621_0 (1).mp4` | 3840 × 2160 H.264 | 23.52 MB | Mixed JungleFun/Five Years convergence |
| `drafts/...2627_0.mov` | 3840 × 2160 H.264 | 17.33 MB | JungleFun pack convergence |
| `drafts/...2665_0.mov` | 3840 × 2160 H.264 | 24.22 MB | Loose JungleFun pack swarm |
| `drafts/...2697_0.mov` | 3840 × 2160 H.264 | 13.49 MB | Five Years pack emerging from a clinical machine; off-direction for the jungle stage |

No supplied video is production-ready:

- the two smaller exports use HEVC, which is not a universal web playback baseline;
- the H.264 drafts are 4K and 13–26 MB;
- none includes the complete responsive `<video>` delivery set, optimized poster, or reduced-motion
  behavior.

If animation is added, start from the `2588` source or `0731(4)` composition and export:

- H.264 MP4 and VP9/AV1 WebM fallbacks;
- 1080p maximum for desktop and a smaller mobile variant;
- an optimized poster matching the final frame;
- no audio;
- a conservative payload target measured against the production performance budget;
- no autoplay when `prefers-reduced-motion: reduce`.

Until those exports exist, use lightweight CSS motion on the supplied transparent pack.

## Homepage composition

- Use the background-only mountain/jungle panorama as a full-bleed hero layer.
- Center the live campaign hierarchy and use **The Jungle Awaits.** as the heading.
- Keep the approved collecting/nostalgia copy and disabled **The adventure awaits** pre-launch CTA as
  live HTML.
- Place **Brought to you by MonkeDAO × MagicBlock** in the quiet bottom signature area rather than
  above the headline; attribution should remain visible without competing with the campaign message.
- Use restrained full-frame overlays to preserve text contrast without baking copy into the artwork.
- Keep the current root page focused on campaign entry; do not place marketplace or collection-table
  data below it unless the product direction changes.
- The Five Years pack remains an approved campaign asset, but it is not required in the root hero and
  must not be presented as a second on-chain pack.
- On small screens, preserve the centered hierarchy and allow the page to scroll naturally rather
  than shrinking the headline or CTA below accessible sizes.

## Gacha composition

- Use the high-resolution empty jungle stage as the left-panel visual.
- Render the transparent JungleFun pack as a separate centered layer.
- Reuse the application’s existing opening state machine, but express phases through pack motion,
  ambient particles, light, and reveal timing—not a capsule-machine illustration.
- Keep live pack name, value, CTA, odds, and recent openings outside the art.
- Yellow indicates selected/default actions. Rarity colors remain semantic and must not overwrite the
  global brand primary.
- The stage maintains its native 1179:768 ratio and crops only at deliberately tested breakpoints.

## Component rules

- Navigation: near-black or ivory surface, thin border, gold/black logo by theme, active item in the
  primary token.
- Buttons: solid primary for the principal action, restrained green/outline treatments for secondary
  actions, minimum 44 × 44 px target.
- Cards: subtle separation, not floating glass. Use shadows only where depth is necessary.
- Tables and admin surfaces: preserve density and data legibility while inheriting the global palette
  and typography.
- Wallet addresses and transaction IDs: monospace, truncatable, and copyable.
- Focus: visible two-pixel primary ring with sufficient offset from the component edge.
- Motion: transform and opacity only where possible; all non-essential motion stops under reduced
  motion.

## Asset delivery and performance

- Store production assets under `public/brand`.
- Prefer optimized WebP for photographic and rendered art; retain SVG for logos.
- Preserve the original files outside the repository as source masters.
- Do not ship duplicate source exports or reference screenshots to the browser.
- Always declare image dimensions or use a ratio-constrained `fill` container.
- The homepage background may be prioritized as LCP; the pack is secondary.
- Do not add a campaign video until production encoding and payload gates are met.

## Acceptance checklist

- No customer-facing `Monkepond` identity remains.
- Global surfaces use the MonkeDAO/JungleFun semantic tokens in dark and light modes.
- Navigation uses the supplied mark with a readable accessible label.
- Homepage uses the supplied background-only art with separate live text and CTA layers.
- Gacha uses the high-resolution jungle stage and default JungleFun pack layers.
- Pack selection never implies product distinctions that the on-chain configuration does not support.
- Desktop and mobile layouts match the reference hierarchy without overflow.
- Text and focus contrast meet WCAG AA.
- Reduced-motion mode removes ambient pack motion.
- Typecheck, tests, production build, and browser smoke checks pass.
