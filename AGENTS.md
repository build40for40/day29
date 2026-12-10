# Day 29

Day 29 of 40 for 40, built live on Twitch on Thursday 10 December 2026. The problem is "Measuring ad success", submitted under the name "The" and written in character as an old Madison Avenue ad man. Work is tracked on the Superthread `day29` board.

- **Form factor:** TBC.
- **Live at:** https://build40for40.com/day29/.
- **Licence:** MIT (`LICENSE`).

Shared 40 for 40 context, services and rules live in `../AGENTS.md`.

## Layout

A pnpm workspace, so the day can add artifacts without restructuring.

- `apps/landing`: the landing page. Plain HTML in `public/day29/`, served as static assets by a Cloudflare Worker named `day29`. The folder is named after the URL path so the files match it.
- `apps/`, `workers/` and `packages/`: where the day's other apps, Workers and shared code go.

`pnpm-workspace.yaml` lists the packages, the only lockfile is the root `pnpm-lock.yaml`, and the pnpm version is pinned in the root `package.json`. Run `pnpm install` from the root and `pnpm --filter <package> add <dep>` to add a dependency. Never npm or yarn, and never a `package-lock.json`. A new dependency with an install script needs an entry under `allowBuilds` in `pnpm-workspace.yaml`.

## Commands

- `pnpm dev`: the landing page at http://localhost:8787/day29/.
- `pnpm run deploy`: deploy the landing page as the `40for40` wrangler profile. CI does this on every push to `main`.
- Run wrangler as `pnpm --filter landing wrangler <args>`, never `npx wrangler`.

## CI and CD

`.github/workflows/ci.yml` runs on every PR and every push to `main`. PRs get a preview link in a comment once the Worker exists, which is after the first deploy. Pushes to `main` deploy the landing page. Deploys use the `CLOUDFLARE_API_TOKEN` organisation secret.

## The problem

Back in my day, measuring advertising effectiveness was number of gins you could throw back before taking a lady home. Then this knucklehead Harry Crane, he comes in telling us about TV, and buying media. You could measure how many people watched my commercial. Yeah that’s right, my commercial!

Well, I won’t let some 2-bit know it all beat me to new media. You guys produce a lot, how do you measure success? And as you think about the new year in 2027, if you could get this “data” is any format, what would it look like? 

All Harry sends me are graphs and charts. Where’s the elegance in that? The experience still matters, matters more I’d argue.

## What we're building

TBC, once the team has defined the 5 W's.

## Decided

Don't record architecture, design or tech choices here until the team has made them.
