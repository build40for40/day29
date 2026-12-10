# data

Raw inputs live here: WhatsApp chat exports, CSV dumps, generated evidence packs and pitches. Everything in this folder except this README is gitignored, because this repo is public and these files hold real names and messages.

Use the fake fixtures in `packages/evidence/fixtures/` for tests and demos.

What the code and the `pitch-brain` skill look for here:

- `pack.json`: the evidence pack the collectors build, in the shape of `packages/evidence`. `pnpm collect` writes it.
- `chat-pack.json`: the same pack plus everything said in the last `pnpm chat`, written after every answer. The pitch brain reads this first.
- `evidence/*.md`: notes in any shape (retros, customer emails, transcripts). The pitch brain reads them all, and `/file` reads one into the chat.
- `built.md`: optional. One line per thing the team has shipped: what it was, who it was for, what happened.
- `chats/<idea>.json`: one saved conversation per idea, written by `pnpm chat --idea <name>`.
- `founders/<first-name>.md`: one profile per founder, in the shape of `.claude/skills/pitch-brain/references/founder-profile.md`.
- `north-stars.md`: optional. A private North Star briefs dataset, in the shape of `.claude/skills/pitch-brain/references/north-stars.md`.
- `ideas/<YYYY-MM-DD-HHMM>.md`: the pitch brain's ranked idea cards.

None of these are shared through git. Pass them between the team some other way (the private `kit` repo or a shared drive).

## Collecting your own evidence

This is the method behind `pnpm collect`, written so any team can do the same with its own data.

1. **Start from the framework, not the data.** Each of the 14 dimensions in `packages/evidence/frameworks/startup-success.json` has an `ask`. Only collect what answers one.
2. **Use what's already public or already yours.** We read two things: the site's problems feed (who asked for something and who paid) and its list of build days (what shipped, and how fast). Yours might be a payments export, an analytics CSV or a repo history.
3. **Write one small collector per source.** A pure function from the raw input to evidence items, in `packages/internal`. Tag each item with the dimension it answers. Test it with made up input.
4. **Keep totals, drop people.** Count payers, never list them. Names and ids are used inside the collector to count and never reach the pack.
5. **Give every number a base and a date.** "£40 in week 6", not "up 60%". The chat will ask for the base anyway.
6. **Run `pnpm assess data/pack.json`.** It shows which dimensions the pack covers and what to go and get next. That list is your next collector.
7. **Talk it through with `pnpm chat data/pack.json`.** The gaps it asks about are the things no export can tell you.
