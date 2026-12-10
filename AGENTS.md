# Day 29

Day 29 of 40 for 40, built live on Twitch on Thursday 10 December 2026. The problem is "Measuring ad success", submitted under the name "The" and written in character as an old Madison Avenue ad man. Work is tracked on the Superthread `day29` board.

- **Form factor:** TBC.
- **Live at:** https://build40for40.com/day29/.
- **Licence:** MIT (`LICENSE`).

Shared 40 for 40 context, services and rules live in `../AGENTS.md`.

## Layout

A pnpm workspace, so the day can add artifacts without restructuring.

- `apps/landing`: the landing page. Plain HTML in `public/day29/`, served as static assets by a Cloudflare Worker named `day29`. The folder is named after the URL path so the files match it. The page is the chat: `src/worker.ts` answers `/day29/api/*` (`start`, `chat`, `pitch`, `ideas`, `rank`, and the older `position`) by running the same loop as `pnpm chat`, and everything else is a plain file. The page ends on "Your pitch", one flow in three steps: where you stand (from the scores, no waiting), pick the idea (the pitch brain's suggestions and the founder's own ideas in one ranked list) and your application (`pitch` in `chat.ts`: a draft of Y Combinator's own form questions for the idea they picked, each with a note on what the founder still has to add, and the reasoning and sources folded away). The conversation lives in the visitor's browser and is sent with each answer, so nothing about a company is stored. A `Limiter` Durable Object counts answers, positionings, idea runs and link reads per visitor per day (by a hash, never the address) and for everyone together, so a stranger can't run up the Claude bill. Links: one per answer, public https pages only, 8,000 characters of each. The limits are constants at the top of the Worker.
- `apps/storyteller/src/ideas.ts`: the pitch brain without Claude Code. It hands Claude the skill's own Markdown as instructions and a finished chat as input, and returns ranked ideas. `rankIdeas` is the same method pointed at ideas the founder already has (the page's "Rank my idea" button): it scores theirs on the five criteria in `docs/criteria.md` and adds no new ones. The Worker imports `SKILL.md` as text, so the skill file is the one copy of the method for Claude Code and the website.
- `packages/evidence`: the contract. A zod schema for an evidence item (a fact, number, quote or benchmark with its source) and an evidence pack, plus `buildPack` to merge collectors. Fake fixtures live in `fixtures/`.
- `packages/evidence/src/framework.ts` and `frameworks/startup-success.json`: Samira's success framework (card 561), version 1, built from Paul Graham's essays and Lenny's archive. 14 dimensions in two groups, the bet and the proof, each with a question, a 0 to 3 scale, the stage it can be scored from, benchmarks with their dates, where the two sources disagree and the ids of the sources behind it. The file also holds a failure mode screen and the source index, which is the only thing the chat may cite. The index matches Superthread page 225, "Day 29 - Source index v1". `assess` scores a pack against it: coverage per dimension, overall readiness, a stage (explore, focus, commit) and the next asks.
- `packages/internal`: collectors for our own 40 for 40 data (apps shipped and pace, WhatsApp message counts per day). Pure functions from raw input to evidence items.
- `packages/external`: collectors for the outside world (benchmarks, S-1s, MCP data sources). Every benchmark needs a public `link`.
- `apps/storyteller`: reads an evidence pack and asks Claude for a Markdown pitch that cites each item's id. `src/index.ts` has no Node imports, so a Worker or WhatsApp agent can reuse it.
- `apps/storyteller/src/chat.ts`: the conversation. Each turn Claude turns what the founder said into evidence, scores it 0 to 3 against the framework and asks about the dimension that's least known or weakest for the company's stage. It cites Paul Graham and Lenny inline, checked against the source index, and ends on candidate positionings tied to the evidence and the gaps. No Node imports, so a Worker, WhatsApp or voice agent can run the same loop. The next question comes from the answer: the framework holds follow-up rules (what Paul Graham or Lenny would ask when an answer looks a certain way), and each turn records which rule fired and why. The chat takes a goal (getting into YC by default), cites the pitch brain's public startup cases as precedents and ends with a section for the application. `chat-cli.ts` is the terminal front.
- `data/`: raw inputs and outputs, gitignored apart from its README. Real WhatsApp exports and generated packs go here and never get committed.
- `docs/criteria.md`: the afternoon's bar for big ideas, and the ranking table.
- `.claude/skills/pitch-brain`: the pitch brain skill. It works for any company, with 40 for 40 as the worked example: the README's "Use it on your own company" is the five steps. It reads the richest evidence pack (`data/chat-pack.json`, which the chat writes after every answer, then `data/pack.json`), the notes in `data/evidence/`, founder profiles, what the team has built and, if there are any, the North Star briefs, and writes ranked idea cards (one-liner, North Star brief, tagline, why us, evidence, the path to $25B or more) to `data/ideas/`. Founder profiles and the North Star briefs are private and live only in `data/`.
- `workers/`: empty until the form factor is decided.

Everything is TypeScript, run straight from source by Node (no build step), with one root `tsconfig.base.json`.

`pnpm-workspace.yaml` lists the packages, the only lockfile is the root `pnpm-lock.yaml`, and the pnpm version is pinned in the root `package.json`. Run `pnpm install` from the root and `pnpm --filter <package> add <dep>` to add a dependency. Never npm or yarn, and never a `package-lock.json`. A new dependency with an install script needs an entry under `allowBuilds` in `pnpm-workspace.yaml`.

## Commands

- `pnpm dev`: the landing page at http://localhost:8787/day29/.
- `pnpm story <pack.json> [--out pitch.md]`: tell the story of an evidence pack. Add `--fake` to skip Claude. Needs `ANTHROPIC_API_KEY` in `.env` at the root (see `.env.example`), and `DAY29_MODEL` overrides the model.
- `pnpm chat [pack.json]`: talk a company through the framework to a positioning. `--fake` runs a short scripted chat with no key. `/score`, `/file <path>`, `/position` and `/save <path>` work mid-chat. Paste a link in an answer and it reads that page (`src/links.ts`: public pages only, up to three a message). `--idea <name>` talks about one idea from inside 40 for 40 (one of the apps), saves the chat in `data/chats/` and resumes it next time, and `--compare` lines the saved ideas up side by side.
- `pnpm collect [--days <path to the site's src/data/days.ts>]`: build the 40 for 40 evidence pack into `data/pack.json` from data that's already public: the site's problems feed (problems submitted and paid for, money, repeat payers, money per week) and its list of build days (shipped, shipwrecked, build time). Totals only, no names. Add `--repos` (with `GITHUB_TOKEN` set) to measure the public day repos on GitHub too: changes landed on a build day, the share that went through a pull request, parts per repo and code size, the first half of the build days against the second. Then `pnpm chat data/pack.json` starts the conversation from it.
- `pnpm assess <pack.json> [--json]`: score a pack against the success framework and print the next asks. `pnpm story` runs it too and hands the result to Claude.
- `pnpm typecheck` and `pnpm test`: every package. CI runs both.
- `pnpm run deploy`: deploy the landing page as the `40for40` wrangler profile. CI does this on every push to `main`.
- Run wrangler as `pnpm --filter landing wrangler <args>`, never `npx wrangler`.

## CI and CD

`.github/workflows/ci.yml` runs on every PR and every push to `main`. PRs get a preview link in a comment once the Worker exists, which is after the first deploy. Pushes to `main` deploy the landing page. Deploys use the `CLOUDFLARE_API_TOKEN` organisation secret. The deploy also passes the `ANTHROPIC_API_KEY` organisation secret to the Worker, which the chat needs. Without it the chat's routes answer 503 and the page says so. For `pnpm dev`, put the key in `apps/landing/.dev.vars` (gitignored).

## The problem

Back in my day, measuring advertising effectiveness was number of gins you could throw back before taking a lady home. Then this knucklehead Harry Crane, he comes in telling us about TV, and buying media. You could measure how many people watched my commercial. Yeah that’s right, my commercial!

Well, I won’t let some 2-bit know it all beat me to new media. You guys produce a lot, how do you measure success? And as you think about the new year in 2027, if you could get this “data” is any format, what would it look like? 

All Harry sends me are graphs and charts. Where’s the elegance in that? The experience still matters, matters more I’d argue.

## What we're building

We're the customer today. The team takes the ad man's question ("how do you measure success, and what format would you want the data in?") and turns it on itself: 29 days of building apps live is a pile of evidence, so build a tool that turns it into the case for the next great startup, aimed at an accelerator application like Y Combinator or the Anthology Fund (Menlo Ventures and Anthropic).

## From the brief and plan

From the Superthread page 221, "Day 29 - Measuring Startup Success Metrics", the team's planning chat on the morning of 10 December.

**The five Ws**

- **Who:** Team 40 for 40 first. Then any founder with scrappy data who wants to tell their story, and the very startup-y crowd that follows the stream.
- **What:** an evidence pack. Data goes in (the 40 for 40 data, including WhatsApp messages, plus outside benchmarks), a bot tells the company's story from it, and a pitch comes out, possibly as a playbook of steps. In the afternoon, a shortlist of big ideas that clear the bar, each with a one-line tagline.
- **Why:** after 40 apps the team knows things most founders learn the slow way, and "we built 40 apps in 40 days" makes people lean in. Many founders don't know which benchmarks to aim for. The YC class that came in yesterday showed simple ideas winning on founder-market fit, and that you have to stand out.
- **Where:** form factor TBC. Candidates are a data visualisation, an agent, or a WhatsApp agent (which may not get done).
- **When:** the morning builds the MVP, the afternoon sets criteria and storyboards. Applying is for the new year, 2027.

**Benchmarks and data**

- Candidate metrics: revenue per employee, profit margins, and *The Profit Pattern* as a reference, public companies included.
- Velocity data (from x to z, the k-factor from sharing in parents' groups) could back any application.
- Sources: build on a data source that already has an MCP, or something simpler like S-1s. A deal room API exists but only one person may have the key. Fundraising details are easy to find anyway.

**Plan for today**

1. **Morning, the MVP:** scrape the 40 for 40 data into an evidence pack or deck. One person takes external data, the other internal, and the middle ground becomes the product. The machine in the middle has three parts (two advisors plus BDH). It should take other people's scrappy data too.
2. **Afternoon, criteria and storyboard:** the idea fits in one sentence, the team is uniquely placed to build it, and it combines all three people's experience. Output is n prioritised big ideas with north star taglines. Possible exercises: the one-line plots of Oscar winners, and a dataset of great ad taglines one of the team already has.

**Ideas on the table**

- **Voice for kids:** labs focus on 13+ and kids' data is very hard to get, but a credible way to get it (an archive of kids' shows, maybe with a public-sector archive taking a small stake) might be enough. Early years could inform what the language of agents should be. Worry: is it unique enough, with ElevenLabs moving into WisprFlow-style products? Counter: the team has kids' backgrounds, early signal, and could build the brain in hours.
- **Identity for agents:** the same identity problem hit the team again and again across 40 apps ("punched in the face 10 times" versus knowing it intellectually). Others are working on it, so the question is what's unique, and whether they'd be bought.
- **Kit Cot:** an anti-TikTok brain-training game feed, maybe useful for dementia patients.
- **A pyramid scheme for agents:** a 30% cut of the deals of those underneath. Only works while identity isn't tied to agents.
- **Standing out:** a ridiculous video (dressing up as grannies), a storyboarded pitch, or a joke website for the application.

**Cautions**

- Some benchmarks come from historical data that wouldn't be fundable today. The culture of the time sets the benchmark, so tune the criteria.
- Potential to be a very large outcome is part of the judging.
- Check other accelerators' applications, one may fit better than YC. Applying more than once is fine, and good.

## Decided

- **All TypeScript.** Every part of the day is written in TypeScript, in this pnpm workspace. (The TypeScript and Python split in the planning chat was a joke.)

- **Evidence packs are the contract.** Collectors write evidence items, the storyteller reads a pack, and nothing else couples them.
- **It learns as data comes in.** Every data request maps to a framework dimension, and each new pack is scored to decide what to ask for next (card 561). The pitch brain and the storyteller both read the stage, so they go wide when data is thin and sharpen as it grows.
- **Fake before live.** Tests and `--fake` never call Claude, and fixtures are obviously fictional.

Don't record other architecture, design or tech choices here until the team has made them.
