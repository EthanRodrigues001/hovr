# HOVR website: style guide (v2)

Every section of the new `/` page MUST follow this. Read it, then read the files listed under "Read first".

## Read first
1. `src/app/old/page.tsx` and the components it uses (`NotchNav`, `ContourBg`, `Reveal`, `Features`, `FeatureViews`, `Mocks`, `ShotCards`): this is the established look. The new page must feel like the same product.
2. `src/hovr/src/components/Notch.tsx`, `UsageView.tsx`, `analytics/*`, `DictationPill.tsx`, `DictationNotch.tsx`, `src/hovr/src/styles/*.css`: the real app UI. Use these components for any product visual. Never draw an imitation of app UI.
3. `src/components/HeroStage.tsx` and `src/app/page.tsx`: the approved v2 hero.

## Look
- Black page (#000), white text, hairline borders (`border-white/10`), no thick borders, no green except the existing live-dot, no pixel or dither logos.
- Rounded corners: cards 24-28px, pills full. Cards are `bg-white/[0.03]` with `border-white/10`.
- Typography: Inter only (no serif, no handwriting). Headline `text-[clamp(2.25rem,5.6vw,4rem)] font-semibold leading-[1.06] tracking-[-0.035em]`. Section eyebrow and title use the existing `Section` pattern from `old/page.tsx`. Body `text-white/60`, small meta `text-[13px] text-white/38`.
- Buttons: primary is the white pill (`h-12 rounded-full bg-white px-7 text-[15px] font-semibold text-black`); secondary is the underlined "View on GitHub" link style. Copy them from the hero.
- Backgrounds: `ContourBg` at low opacity for hero and the closing CTA only. Sections otherwise plain black.
- Motion: use `Reveal` and `motion/react`. Respect `prefers-reduced-motion`. No autoplaying sound.
- Copy: short. One headline, at most one short sentence under it. No walls of text. No invented numbers; every claim must be true in the app today.
- Voice typing is off by default and local. Say "Ctrl + Space". Do not mention winget (not published).
- No hand-drawn doodles for now.

## Code rules
- Product visuals: reuse the real components through `src/hovr` (synced by `scripts/sync-ui.cjs`; never edit `src/hovr` except `src/hovr/src/lib/edge.ts`, the site's mock bridge).
- New section = one file in `src/components/sections/<Name>.tsx`, exported as a named component, no props needed. The page imports it. Do not edit `src/app/page.tsx` except to add your one import and tag at the place named in your brief.
- `npx tsc --noEmit -p .` must be clean. Screenshot your section (see `/tmp`-free recipe: an Electron offscreen script loading http://localhost:3000, scroll to reveal) and look at it before you report.
- Do not commit, push or open PRs. Do not touch the app code outside `website/`.
