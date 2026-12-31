# HOVR website: every section, in page order

Source: `website/src/app/page.tsx` (home), sections in `website/src/components/sections/`. The page is the v2 site; the previous one lives at `/old`.

**Theme.** The nav and hero are dark. Everything after the laptop sits inside a `.light` wrapper: white page, flat grey cards (`.sc`, about 30px radius, no border or shadow), black and white only. All content sections share one width: `max-w-[1120px]` with `px-5` and `py-6 md:py-8`.

**Real app components.** The notch, analytics, settings and dictation pill shown on the page are the real HOVR components, synced from `src/` into `website/src/hovr` and fed by a mock bridge (`website/src/hovr/src/lib/edge.ts`). They all read one shared store, so only one live stage runs at a time (see Gate below).

## Nav (`NotchNav.tsx`)

- Fixed pill at the top: HOVR logo (links to `#top`), then Limits, Voice, Customize, Tools, Install, FAQ, then the GitHub icon and a white "Download" button.
- Shaped like the notch (black, flared corners). Links are anchors to the section ids below.

## 1. Hero (`page.tsx`, `HeroTitle.tsx`, `ContourBg.tsx`)

- Dark section with faint contour lines and a soft white glow from the top.
- Headline "One [HOVR mark] notch." The mark drops in with a spring, then floats, and tips on hover.
- Sub-line: "Free and local. Works with the AI tools you already use."
- Buttons: white "Download for Windows" (`PressLink`, springs on hover and tap) and "View on GitHub" (icon, underline, arrow).
- Meta line: "Windows x64 · no admin rights · size MB" (size is read from the latest release).
- Entrance: `Reveal` plus the title's own staggered rise.

## 2. Hero laptop (`HeroLaptop.tsx`)

- A scroll-pinned scene: a laptop whose screen is a dithered wallpaper, a taskbar and the real notch.
- Steps through: compact notch idle, notch opened (limits), then a Notepad window where voice typing streams text.
- Handwritten notes with arrows follow each step: "compact notch, always there", "every limit, at a glance", "all your AI tools, one panel", "hold Ctrl + Space and just talk", "your words stream right here", "typed right where you are".
- The first note's arrow stops above the laptop edge. Because the scene is pinned, full-page screenshots must be stitched from viewport shots.

## 3. Limits (`LimitsSection.tsx`, `id="limits"`)

- Card with heading "Not just what is left. When it runs out."
- A pill row: Usage, Forecast, Spend, Timeline, Monitor, plus a pause button. It auto-advances every 14 s, with a progress fill on the active pill.
- Below it, an 8:5 screen with the dithered wallpaper, the real opened notch (usage or analytics views), taskbar and handwritten notes per tab: "every limit, how much is left", "analytics lives here", "the moment a limit runs out", "cost per day, per model", "every reset, marked", "where the burn rate leads".
- The row and the notch stay in step: clicking a tab inside the notch moves the row, and clicking the row moves the notch. If the notch is closed or sent to Settings, the current tab is restored after 1.2 s.
- Hint under the screen (shown after the first tab): "this is the real app, click the filters and rows".
- The store is only driven while the screen is at least 35% visible.

## 4. Voice (`VoiceSection.tsx`, `id="voice"`)

- Heading "Talk instead of typing." Sub-line: "Hold Ctrl + Space, speak, let go. Your words are typed into any app."
- A black stage with the dithered wallpaper and no dark overlay.
- Contains: the real dictation status pill (centred) cycling listening, transcribing and typed, a text box where words stream in, and a raised keycap bar (Ctrl + Space) that lights white while listening and presses down.
- Note: "Pick a model. Teach it your words. Audio never leaves your PC." with handwritten "NVIDIA Parakeet, OpenAI Whisper, from Hugging Face".
- Respects reduced motion (static state).

## 5. Closed notch (`ClosedSection.tsx`, `id="closed"`)

- Heading "Keeps working when the notch is closed." Sub-line: "Rings turn amber then red, an alert pops up, and you see the moment a limit is back."
- A four-step row using the real UI, each with its own visual:
  1. **Rings stay calm.** One ring per tool, always on top of the screen, showing what is left.
  2. **A limit runs low.** The ring turns amber, then red, well before you hit the wall.
  3. **An alert pops up.** You hear about it with time to spare, with the pace and the reset time.
  4. **It resets. You see it.** The notch announces the moment a limit is back, then goes quiet again.

## 6. Customize (`CustomizeSection.tsx`, `id="customize"`)

- Heading "Your notch, your way." Sub-line: "Pick a style, a shape and a colour. Try them here."
- Two dithered tiles showing the live notch, with controls that change it:
  - **Style:** Percentages, Compact, Edge glow, Mini.
  - **Shape:** Notch, Dynamic Island.
  - **Animation:** Bolt, Arc, Silk, Strands, Dot scope.
  - **Background:** None, Contours, Fine, Ripples.
  - Plus colour choices.

## 7. Tools (`ToolsSection.tsx`, `id="tools"`)

- Open layout with no card. Heading "Plugs into the tools you already use." Sub-line: "Keep signing in as you always do. HOVR reads the limits from the tools."
- Six app-icon badges with live limits, slightly tilted and staggered, each with how it signs in: Claude Code (`claude`), Codex CLI (`codex login`), Cursor (`cursor-agent login`), Antigravity (Google sign-in), Grok Build (`grok`), OpenCode (Go plan).
- "Also detected:" small pills for tools with no usage source yet: Gemini CLI, Copilot, Devin, Droid, Muse, Pi, Fx.
- Fades in once on scroll (`Presence`), no fade out.

## 8. Install (`CloseSection.tsx` + `InstallHero.tsx`, `id="install"`, `id="privacy"`)

- Grey card with a thin real notch hanging from its top edge showing 62%, 69%, 88%, and a handwritten "limits and voice live here" with an arrow (hidden below md).
- Heading "Install it. Then glance up." Sub-line: "Download, run the installer, and your limits sit up top. Voice typing and local text-to-speech (coming soon) run on your PC." (Text-to-speech is not built yet.)
- Black "Download for Windows" button and a "View on GitHub" link.
- Meta line: version, Windows 10/11 x64, no admin rights, size, no telemetry.
- Handwritten SmartScreen note: "Windows warns you? Click 'More info', then 'Run anyway'. It only asks once."
- Fades in once on scroll.

## 9. FAQ (`CloseSection.tsx` + `Faq.tsx`, `id="faq"`)

- Heading "Quick answers." Sub-line: "Cost, privacy, voice models and supported tools."
- Accordion, one open at a time: `+` rotates to a cross, the answer opens with a height and opacity transition, closed answers are `inert`, and buttons use `aria-expanded`.
- Seven questions: Is HOVR free? Does it change my tools' files? Does voice typing work offline? Which voice models are there? Which tools show live limits? Is Windows 10 supported? Where does my data go?
- The same questions are emitted as FAQPage JSON-LD in `page.tsx` for search engines.

## 10. Footer (`CloseSection.tsx`)

- Black block with a flat top edge and a white tab (rounded bottom corners, flared joins) cut into it.
- Four columns:
  - **Brand:** logo, "Know your limits. Speak your prompts.", a one-line description and a download button.
  - **Menu:** Limits, Voice, FAQ, Install.
  - **Project:** GitHub, Changelog (releases), llms.txt.
  - **Works with:** the six live tools.
- A giant faint "HOVR" wordmark along the bottom.

## Shared building blocks

| Piece | File | Role |
|---|---|---|
| `Gate` | `Gate.tsx` | Mounts Limits, Voice, Closed and Customize only while they cover mid-screen, since they share one store. While away it shows a card-shaped shell of the same height. Content fades in over it. |
| `Reveal` | `Reveal.tsx` | One-shot rise and fade for items. One shared scroll listener reveals anything above 94% of the viewport, so fast scrolling never leaves content hidden. |
| `Presence` | `Presence.tsx` | Fade-in once for Tools, Install and FAQ. Nothing unmounts and there is no fade out. |
| `PressLink` | `PressLink.tsx` | Download link with spring hover and tap. |
| `SectionHeading` | `SectionHeading.tsx` | Title plus optional sub-line, wrapped in `Reveal`. |
| `MotionProvider` | `MotionProvider.tsx` | `MotionConfig reducedMotion="user"` for the whole page. |
| `DitherWallpaper` | `DitherWallpaper.tsx` | Greyscale WebGL silk-ribbon wallpaper (24 fps, still frame for reduced motion). Used by the hero laptop, Limits, Voice and Customize. Backed by `lib/dither/shader.tsx` (shared context budget, prewarm 900px ahead). |
| `ShowcaseParts` | `sections/ShowcaseParts.tsx` | `PillRow`, `Notes` (handwritten annotations and arrows). |

## Other routes and files

- `/old`: the previous site. `/og`, `opengraph-image.png`, `twitter-image.png`: social cards.
- `sitemap.ts`, `robots.ts`, `manifest.ts`, `public/llms.txt`: SEO and crawler files.
- `STYLEGUIDE.md`: design rules for the site.
- Unused or older components still in `components/` (`Features`, `FeatureViews`, `Stage`, `NotchStage`, `ShotCards`, `VoiceDemo`, `Mocks`, `NotepadWindow`) belong to the old layout.
