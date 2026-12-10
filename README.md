# Day 29

A 40 for 40 app: measuring ad success, beyond graphs and charts. Day 29 of [40 for 40](https://build40for40.com), built live on Twitch from London.

## Develop

```sh
pnpm install
pnpm dev        # the landing page, at http://localhost:8787/day29/
pnpm test       # every package
pnpm story packages/evidence/fixtures/fake-pack.json --fake   # a pitch from fake evidence
```

## Deploy

Live at https://build40for40.com/day29/. Merging to `main` deploys it, and every pull request gets a preview link in a comment.

## Licence

[MIT](LICENSE). Use it, fork it, ship it.
