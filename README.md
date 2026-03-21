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

## Convex note

This repo includes the standard `_generated` stubs so local TypeScript builds work before the
project is attached to a Convex deployment. Once you connect the repo to a real deployment,
run `pnpm convex:dev` to regenerate them normally.
