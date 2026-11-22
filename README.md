# kodi

Fashion platform where AI matches outfits to your style.

Prototype: https://bonniebklee.github.io/kodi/

## Stack

React 19 + TanStack Start (SSR, server functions), Tailwind v4, Vite, Vitest.

## Development

```sh
bun install        # or npm install
bun run dev        # app with server functions
bun run test       # vitest
```

## Builds

- `bun run build` — full app (SSR + server functions). Vercel builds and deploys it from `proto` (https://kodi-mocha.vercel.app); set `OPENAI_API_KEY` and `FIRECRAWL_API_KEY` in Vercel → Settings → Environment Variables.
- `bun run build:pages` — static prototype (`vite.pages.config.ts`). AI and shopping server functions are replaced by `pages/stubs.ts`, so only cached/demo results work. The `proto-pages` GitHub Action builds this from the `proto` branch and deploys it to GitHub Pages.

## Branches

- `proto` — active development; every push redeploys the prototype.
- `main` — merged into `proto` by the Pages workflow before each build.

## Layout

- `src/screens`, `src/components/pairly` — app screens and components
- `src/data` — mock data; `src/lib` — pure logic with tests beside it
- `src/design-system` — vendored KODI design system (do not edit)
- `src/assets` — images, imported directly
