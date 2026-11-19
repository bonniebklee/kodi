## Setup

- Repo: bonniebklee/kodi. Active branch `proto`; every push redeploys the static prototype to https://bonniebklee.github.io/kodi/ via `.github/workflows/proto-pages.yml`. Keep `proto` building. Do not force-push shared branches.
- No Lovable: this project no longer uses Lovable (editor, AI gateway, connectors, Cloud). Do not add `@lovable.dev/*` usage or Lovable-hosted URLs; the one exception is the existing `@lovable.dev/vite-tanstack-config` build preset in `vite.config.ts` (public npm package). Product docs and design-system rules are in `docs/`.
- Secrets (API keys) live in the host's environment, never in the repo or in browser code. `.env` holds only public Supabase values.
- Do not edit files whose header says they are automatically generated (e.g. `routeTree.gen.ts`).

## Project rules
- Import the attached KODI theme last among theme imports and consume its local components without editing vendor files; why: library updates stay safe and its tokens remain authoritative.
- Each screen has its own URL (`/onboarding-1..4`, `/menu1-style[-1]`, `/menu2-saved`, `/menu2-saved-1[/$id]`, `/menu3-feed`, `/menu4-me`); ScreenSync keeps URL and PairlyContext screen/tab in step via `src/lib/screenPaths.ts`, provider at the root; why: screens stay linkable while existing state actions keep driving navigation.
- Track Feed hint dismissal in shared React state; "Explore Outfits" hides it for the session, "Don't show again" also persists it in localStorage (cleared by Reset demo); why: it appears once per session across tab and detail navigation unless the user opts out.
- Style generation uses server-only AI Gateway planning and reference-image edits; per-look results live in shared React state, never fall back to demos; the exact Jason chinos sample reserves its first slot for an owned photo and renders only the other two, while the Saved detail retains OutfitResultView.
- Reuse Style generation only for identical garment/category/occasion/mood/preference/Style Type/axis-score inputs; select Safe by default or One step up for high exploration and preserve explicit selections; why: the personalized ladder must never reuse another style profile or change as renders complete.
- Style result reuse uses original-byte SHA-256 or built-in sample IDs plus all generation inputs including sent body stats; check an externally authored, empty-by-default preset registry before IndexedDB (20 newest entries, successes only), and bypass both on Regenerate/nocache; why: repeat results need no inference while failed slots remain explicitly retryable.
- Keep selected Style concept in shared React state and expand only Style results on desktop; why: look selection survives tab navigation without widening other screens.
- Saved collections and uploads remain in React state with literal mock seeds; why: this demo intentionally resets on refresh without a backend.
- Feed posts/comments and saved-look feedback image mappings remain in shared React state; closet feedback resolves to seeded real-photo posts instead of duplicating them, and only the user's newly created post receives a short simulated burst of votes and feedback; why: the Looks → Feed demo stays deterministic.
- Mock data lives in `src/data/*`, pure logic in `src/lib/*` with vitest tests beside it; why: keeps rules testable without UI.
- Share swipe gestures through SwipePhotoCard across quiz and Social; why: keeps drag, tilt, stamps, and cancellation consistent.
- Store quiz axis scores, skip status, and exploration separately from the internal style code; why: Reveal needs continuous markers and Results can later consume exploration without changing types.
- Matching returns three tiered looks with two catalog picks each, enforcing the missing garment per look; why: outfit completeness must hold independently of rendering.
- Feedback composes the selected outfit board into a browser-generated image and retains its two pick images; why: Social can show full-look posts without altering its flow.
- Keep attributed vote cohorts and feedback on mock posts, and retain saved look snapshots plus posted boards in the shared store; why: Social filters and Me history must stay consistent after switching pieces.
- Persist the Menswear/Womenswear clothing preference in localStorage (read in an effect) and include it in the Style request key; why: returning visitors skip the choice and a change invalidates stale moodboards.
- Keep shopping RPCs server-side and on-demand, restrict discovery to configured retailer product paths, and key shared per-role results by outfit, preference, market and budget; why: browsing never regenerates moodboards or exposes unrestricted URL fetching.

- Keep legacy SAMPLES order for unchanged DEV defaults; use UPLOAD_SAMPLES for the Jason-first chooser, and keep uploaded Jason and preset media as committed files in `src/assets` imported directly; why: the app must not depend on Lovable-hosted asset URLs.
- Pass garment first and the fixed avatar reference second to image edits; isolate presentation-version caches so old human-model renders cannot restore into new runs.
- Keep unknown budget explicit in shared state; apply ranges only to shopping, not outfit rendering or static demo sets, so budget changes never replace fixed outfits.
- DEV Set results and exact original-byte hash matches use static uploaded image pointers and literal descriptive piece data, never inference; Regenerate/nocache still bypass upload matches; why: demo photos load fixed outfits without filename-based false matches.
- Every screen renders inside one fixed iPhone 17 Pro Safari-viewport PhoneFrame (402×718, 20px `--spacing-screen`, zoomed down to fit short windows) with no breakpoint layouts; the tab bar and sheets anchor to the frame; why: the prototype is reviewed as a phone at any window size.
- Primary CTA button labels: Title Case (each word capitalized), at most 3 words, no punctuation (no periods or exclamation marks); why: consistent CTA voice across screens.
