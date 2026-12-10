---
name: pitch-brain
description: The pitch brain. Turns a company's evidence pack, founder profiles and what it has built into a ranked set of big startup ideas (aiming for $25B, $100B or $1T outcomes), each with a one-sentence idea, a North Star brief of ten words or fewer, a tagline, why this team, the evidence behind it and the first test. Built for a Y Combinator, Anthology Fund or other pre-seed application, and made on Day 29 of 40 for 40, which is its worked example. Works for any company that has run `pnpm chat` in this repo. Use when someone says "pitch brain", "find our big idea", "what should our startup be", "thought starters for the YC application", "write north stars", "taglines for these ideas", "founder-market fit" or "storyboard the pitch".
---

# Pitch brain

Somewhere in the pile of things a team has built and learned is the company. This skill finds it: it reads who the founders are and what they've done, sets it against the simplest great startup ideas and the North Star briefs behind iconic brands, and hands the team a short list of thought starters to fight about.

It works like an agency planning department, not a spreadsheet. Evidence goes in, a strategic truth comes out in ten words or fewer, and the tagline follows from that. Graphs and charts are the input, never the output.

It is one half of a loop. `pnpm chat` is the critic: it interviews a founder as Paul Graham and Lenny would and turns the answers into scored evidence. The pitch brain is the planner: it turns that evidence into ideas and lines. Each top idea then goes back through the chat (`pnpm chat --idea <name>`, then `pnpm chat --compare`) so the same framework scores every idea.

## Whose company is this?

Work it out before reading anything else, and say it in your first line.

- **Any company:** the subject is the `subject` of the evidence pack in `data/`. Everything below applies as written.
- **40 for 40** (the pack's subject is "40 for 40", or you're inside the 40 for 40 folder): the same, plus the extras marked "40 for 40 only".

## Ground rules

- **Think really big.** Every idea needs a believable path to at least $25B. Tier them: $25B, $100B, $1T. Cut anything that can't get to the first tier, however lovely.
- **Simple beats clever.** If the idea doesn't fit one sentence a ten year old gets, it isn't ready. The ideas that get into YC are simple; the teams are uniquely placed to build them.
- **Why this team, or bin it.** Every idea must cite something specific from a founder profile or from what the team has built. "Anyone could build this" is a fail.
- **Never invent evidence.** Every number or claim cites an evidence pack id (`[internal:apps-shipped]`, `[chat:12-three-named-fans]`), a page of the notes or a founder profile. If it isn't in the inputs, write it as an assumption to test.
- **Today's bar, not yesterday's.** Benchmarks from historical data may not be fundable now. Judge size by what investors fund today.
- **Private stays private.** Founder backgrounds, customer names and the North Star briefs are private. Read them from `data/`, write output that quotes them to `data/` too, and never commit either. This repo is public.

## Step 0: Gather the inputs

Read everything that exists before asking anyone anything. Say in one line what you found and what's missing. Only the evidence pack is required: with nothing else the skill still runs, and says what it had to assume.

1. **The evidence pack and how far it gets us.** Use the richest one there is, in this order: `data/chat-pack.json` (written by `pnpm chat` after every answer, so it holds the collected numbers plus what the founder said), then `data/pack.json` (built by collectors such as `pnpm collect`). Both follow `packages/evidence`. If there's neither, tell the person to run `pnpm chat` first, or use `packages/evidence/fixtures/fake-pack.json` and label every output `[fake evidence]`. Then run `pnpm assess <that pack> --json` to score it against the success framework (`packages/evidence/frameworks/startup-success.json`). Note the readiness, the stage, each dimension's coverage and the next asks: they set how this run behaves (see "It grows with the data").
2. **Notes:** every Markdown file in `data/evidence/`. Anything goes here: meeting notes, retros, customer emails, a transcript, a pasted Slack thread. Cite them by file name, and by page or heading where there is one.
3. **Founder profiles:** `data/founders/*.md`, one per founder, in the shape of `references/founder-profile.md`. If one is missing or thin, run the short interview in that file with that founder (one question at a time) and save the answers there. If the founders aren't in the room, draft each profile from the pack and the notes, mark it "DRAFT, founder to correct", write "not known" where the inputs are silent, and lower the confidence of every card.
4. **What the team has built:** `data/built.md` if it exists (one line per product, feature or experiment: what it was, who it was for, what happened), otherwise whatever the pack and the notes say was shipped. Note what shipped, who it was for and any signal (users, payments, shares). *40 for 40 only:* also read "The problem" and "What we're building" in each day repo's `AGENTS.md` (`../day*/AGENTS.md` and the named apps in `../repos.json`, if kit is beside this repo).
5. **The bar:** `docs/criteria.md`. A team can change the five criteria to its own. *40 for 40 only:* `AGENTS.md` ("What we're building" and "From the brief and plan") holds the brief and the ideas already on the table.
6. **Great lines, in public:** `references/one-liners.md` (what the research says, and six tests for a line) and `references/public-cases.json` (76 researched public cases: campaigns, startups before they were famous, analogies, picturable lines, each sourced and marked confirmed or retold).
7. **North Star briefs, if you have them:** `data/north-stars.md`, a private dataset of brand North Star briefs and the taglines they became, in the shape of `references/north-stars.md`. Optional. Without it, carry on with the method and the public cases. *40 for 40 only:* Lawrence has the dataset and a private case collection on his own drive; ask him for the path.

## It grows with the data

The pitch brain is a loop, not a one-off. The more a company gives it, the sharper it gets, and `pnpm assess` says where it stands:

| Stage | Readiness | How this run behaves |
| --- | --- | --- |
| **Explore** | under a third | Go wide: 8 to 10 idea cards, every tier a hypothesis, confidence low. Spend as much effort on the next asks as on the ideas. |
| **Focus** | a third to two thirds | Narrow to 5 to 7. Kill ideas the new evidence undercuts, and say which evidence killed them. |
| **Commit** | over two thirds | 3 to 5 sharp ideas, ready for the application, with every claim cited. |

Every run:

- **Says what changed.** If `data/ideas/` already holds an earlier run, open with what moved since: new evidence, ideas promoted, ideas killed, taglines sharpened.
- **Ends with the next asks.** Take the top asks from the assessment, rewrite them for this company in plain words, and put them at the end of the file. That's what the team goes and gets before the next run.
- **Turns profiles into evidence.** When a founder profile has a clear unfair advantage, add it to `data/pack.json` as an evidence item with `source: "founder-profile"` and `dimensions: ["founder-fit"]` (title only, no private detail beyond what the team is happy to pitch). That moves the founder-fit dimension.
- **Flags evidence that answers nothing.** The assessment's `unmatched` list is either noise or a sign the framework is missing a dimension. Mention it to whoever keeps the framework rather than ignoring it.

## Step 1: Founder-market fit map

From the profiles, list each founder's unfair advantages: what they know that most people don't, what they've won, who picks up the phone to them, data only they can get, and what they're obsessed with. Then list what only the team together has (their backgrounds combined, what they've shipped, an audience).

Keep it to a table: founder, advantage, proof. The proof column cites the profile.

## Step 2: Scars and signals

Go through what the team has built, the notes and the evidence pack and pull out:

- **Scars:** problems the team hit again and again ("punched in the face ten times" rather than knowing it intellectually). What did they rebuild or work around over and over? *40 for 40 only:* identity is the known one, so find the others.
- **Signals:** where people leaned in. Payments, repeat use, shares, guests who asked for more, problem owners who came back.
- **Unique data:** datasets or access the team has that a lab or a big company can't easily get.
- **Velocity:** how fast the team goes from problem to shipped, from the pack's speed items (`[internal:shipped-per-build-day]` and friends).

## Step 3: Diverge

Generate at least 20 candidate ideas at the intersections: founder advantage × scar or signal × a shift happening now (agents, voice, new data, new buyers). Include any idea the founders already have (from the chat, the notes or `docs/criteria.md`) and push each one bigger. *40 for 40 only:* that means voice for kids, identity for agents, Kit Cot and a pyramid scheme for agents. Quantity first, no judging yet. One line each.

## Step 4: Size it

For each candidate, write the chain from first customer to a very large outcome in three or four steps: who pays first, what that unlocks, what it becomes when it wins. Put it in a tier ($25B, $100B, $1T) and give the one assumption the whole chain rests on. Cut anything below $25B. Keep as many as the stage allows (see "It grows with the data").

## Step 5: North Star, then tagline

This is the BBH bit. Planning's job is short: **simplify the problem and inspire the solution.** The strategic line does that, and everything public is an expression of it. For each survivor:

1. **The North Star brief (the strategic line):** ten words or fewer, the strategic truth the whole company rallies around. Not a description of the product: the belief or the enemy or the change in the world. It doesn't need to be clever enough for a poster, and usually shouldn't be. It's the brand's version of founder-market fit: a line only this team can truly stand behind.
2. **The tagline:** one public expression of it. Short, ownable, sayable out loud. A great tagline can outlive everyone's memory of the line behind it, which is exactly when brands drift.

Learn from the cases: how each North Star compressed a big truth, and how the tagline turned it outward. Study the move, never copy a brand's line. Write three options for each, run them through the six tests at the end of `references/one-liners.md` (one read, picturable, ownable, something to quit, a mechanism inside, and for analogies what transfers), and pick one, saying why in a line.

Then write the North Star as a **filter question** the team can ask of any idea, such as "could the incumbent have done this?". If the question doesn't kill anything, the North Star isn't sharp enough.

Finally, the **expression check:** write three expressions of the North Star beyond the tagline (a headline, a poster line, a product moment) and test each against the North Star, not the tagline. A clever expression can be true to the slogan and false to the brand, like a brand built on welcoming everyone making fun of the people at the back. If an expression only works by bending the North Star, cut it.

## Step 6: Score and rank

Score each idea 1 to 5 against the five criteria in `docs/criteria.md` (one sentence, founder-market fit, big enough, evidence, stands out). Rank by total, size tier breaking ties. Then red-team the top three as a YC partner would: why now, why you, why hasn't someone done it, what's the riskiest assumption.

## Step 7: Write the thought starters

Write one idea card per idea, in the shape of `references/idea-card.md`, ranked, to `data/ideas/<YYYY-MM-DD-HHMM>.md` (gitignored, because the cards cite private profiles). Open the file with the stage and readiness, what changed since the last run, and a five-line summary: each idea's name, one-liner and tier. Close it with the next asks.

Then:

- Offer to copy the names and one-liners (never the private parts) into the "Ideas" table in `docs/criteria.md`, and only do it once the team says yes, since the repo and the stream are public.
- Offer to storyboard the top idea for the application video: six to eight frames, each with what we see, what we hear and the one feeling it should leave.
- Send the top three back through the critic: `pnpm chat --idea "<name>"` for each, answering as the founder, then `pnpm chat --compare` to line them up on the same 14 dimensions. An idea that reads well and scores badly is a line, not a company.
- Once an idea is picked, the storyteller (`pnpm story data/pack.json`) can write the evidence pitch for it.

## Style

Write like a great planner: short, concrete, a bit cheeky, no jargon, no corporate language, no dashes mid-sentence, British English. A bold claim with its evidence beats a hedged one without. When an idea is weak, say so and say why.
