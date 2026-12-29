# Astrolabe

Space debris around Earth, positioned from live orbital elements.

- **Website**: a 3D globe with about 12,500 tracked objects. Hover for a summary, click for full details and the orbit.
- **iOS and Android app**: the same globe, plus **Sky**, which draws the debris passing overhead on your camera view.

Astrolabe began as an AR app built for the NASA Space Apps hackathon in 2021. See the [original solution guide](https://astro-labe-solution-guide.netlify.app). This version is based on [turborepo-starter-kit](https://github.com/john-data-chen/turborepo-starter-kit).

## Layout

| Path             | What it is                                                      |
| ---------------- | --------------------------------------------------------------- |
| `apps/web`       | Next.js site and the `/api/debris` endpoint                     |
| `apps/mobile`    | Expo app for iOS and Android                                    |
| `packages/orbit` | Catalog format, SGP4 propagation, coordinates and AR projection |
| `packages/globe` | The three.js scene, used by both apps                           |
| `packages/store` | Viewer state and watchlist                                      |
| `packages/ui`    | shadcn components and theme for the website                     |

## Run the website

Needs Node 24 or later and pnpm.

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000.

## Run the mobile app

The app needs native code that Expo Go does not include, so it runs as a development build. iOS needs Xcode; Android needs Android Studio.

1. Start the website, which serves the debris catalog.
2. Copy `apps/mobile/env.example` to `apps/mobile/.env`. On a real phone, set `EXPO_PUBLIC_API_URL` to your computer's network address.
3. Run `pnpm mobile:ios` or `pnpm mobile:android`.

Simulators have no camera or compass, so test **Sky** on a real phone. For store builds, run `pnpm --filter @repo/mobile build:eas --platform all` with an Expo account.

## Sign-in

Accounts are optional and use [Clerk](https://clerk.com). Without keys, both apps run with sign-in hidden.

1. Create a Clerk application and copy its API keys.
2. Copy `apps/web/env.example` to `apps/web/.env.local` and fill in both keys.
3. Put the same publishable key in `apps/mobile/.env`.
4. In the Clerk dashboard, turn on the Native API, add the iOS bundle ID and Android package `com.astrolabe`, and let users delete their accounts.

A user's tracked objects are saved in their Clerk metadata, so there is no database.

## Deploy to Render

`render.yaml` describes the service. Push the repository, then in Render choose **New > Blueprint** and select it. Render asks for the two Clerk keys. The publishable key is built into the site, so redeploy after changing it.

Once it is live, build the mobile app with `EXPO_PUBLIC_API_URL` set to the Render address.

## Data

Elements come from [CelesTrak](https://celestrak.org). CelesTrak refuses connections from Render, so the `Refresh debris data` GitHub workflow downloads the catalog every four hours and publishes it on the `data` branch, which the site reads. GitHub runs schedules only from the default branch, and pauses them in public repositories after 60 days without activity.

If that copy is over 12 hours old, the site tries CelesTrak directly. If that fails too, it uses the newest copy it has and shows its age. A fork should set `CATALOG_MIRROR_URL` to its own `data` branch. Update the copy bundled in `packages/orbit/data` with `pnpm data:refresh`.

Earth imagery is from NASA, by way of [three-globe](https://github.com/vasturiano/three-globe).

## Checks

```bash
pnpm lint
pnpm check-types
pnpm test
```
