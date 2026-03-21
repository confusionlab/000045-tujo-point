# TuJo Point

Monorepo for the TuJo Point PWA plus the two screen-time adapters:

- `apps/web`: Vite + React + Tailwind PWA
- `apps/geometry-dash`: macOS native Geometry Dash adapter
- `apps/youtube-extension`: Chrome extension adapter for YouTube
- `convex/`: shared backend schema, queries, mutations, and HTTP adapter endpoints

## Commands

```bash
pnpm install
pnpm build
pnpm --filter @tujo-point/web test
swift test --package-path apps/geometry-dash
```

`pnpm build` now creates a root `dist/` folder with:

- a prebuilt Geometry Dash installer folder + zip
- a preconfigured YouTube extension folder + zip

It reads the production Convex site URL from root `.env.local`.

## Web app

Create `apps/web/.env.local` from `apps/web/.env.example`:

```bash
VITE_CONVEX_URL=https://your-project.convex.cloud
```

## Adapter config

The adapters use the Convex HTTP site URL, not the React client URL.

- Chrome extension: edit `apps/youtube-extension/extension/config.js`
- Geometry Dash: set `TUJO_POINT_CONVEX_SITE_URL`, or create:
  `~/Library/Application Support/TuJoPoint/config.json`

Example native config:

```json
{
  "convexSiteUrl": "https://your-project.convex.site",
  "fallbackDailyMinutes": 60,
  "usageBucketSeconds": 15
}
```

## Packaging For Another Computer

Put your production site URL in root `.env.local`:

```bash
CONVEX_SITE_URL=https://your-project.convex.site
```

Then run:

```bash
pnpm build
```

This produces a root `dist/` folder you can AirDrop to another Mac.

## Convex note

This repo includes the standard `_generated` stubs so local TypeScript builds work before the
project is attached to a Convex deployment. Once you connect the repo to a real deployment,
run `pnpm convex:dev` to regenerate them normally.
